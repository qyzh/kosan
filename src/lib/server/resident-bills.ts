import { NextResponse } from 'next/server';
import { AppwriteException, Query, type TablesDB } from 'node-appwrite';
import { isBillOwnedByTenant, sortBillsNewestFirst, toBillSummary } from '@/lib/bills';
import type { ServerAppwriteConfig } from '@/lib/server/appwrite-admin';
import type { BillSummary, PaymentRow } from '@/lib/types';

const PAGE_SIZE = 100;
const MAX_PAGES = 20;

async function listPages(
  tablesDB: TablesDB,
  config: ServerAppwriteConfig,
  filters: string[]
): Promise<PaymentRow[]> {
  const rows: PaymentRow[] = [];
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const response = await tablesDB.listRows<PaymentRow>({
      databaseId: config.databaseId,
      tableId: config.paymentsTableId,
      queries: [
        ...filters,
        Query.orderDesc('period'),
        Query.limit(PAGE_SIZE),
        Query.offset(page * PAGE_SIZE),
      ],
    });
    rows.push(...response.rows);
    if (response.rows.length < PAGE_SIZE || rows.length >= response.total) break;
  }
  return rows;
}

/**
 * Lists one tenant's bills with the server key, as resident-safe summaries.
 * Filters by the `tenant` relationship; if the live project rejects that query,
 * scans all bills instead. Either way every row is checked for ownership again.
 */
export async function listResidentBills(
  tablesDB: TablesDB,
  config: ServerAppwriteConfig,
  tenantId: string
): Promise<BillSummary[]> {
  let rows: PaymentRow[];
  try {
    rows = await listPages(tablesDB, config, [Query.equal('tenant.$id', [tenantId])]);
  } catch (error) {
    if (!(error instanceof AppwriteException && error.code === 400)) throw error;
    rows = await listPages(tablesDB, config, []);
  }
  return sortBillsNewestFirst(
    rows.filter((row) => isBillOwnedByTenant(row, tenantId)).map(toBillSummary)
  );
}

/**
 * Reads one bill with the server key and returns its summary only when it
 * belongs to `tenantId`. A missing bill and another tenant's bill both give
 * `null`, so callers cannot tell them apart.
 */
export async function getResidentBill(
  tablesDB: TablesDB,
  config: ServerAppwriteConfig,
  tenantId: string,
  paymentId: string
): Promise<BillSummary | null> {
  try {
    const row = await tablesDB.getRow<PaymentRow>({
      databaseId: config.databaseId,
      tableId: config.paymentsTableId,
      rowId: paymentId,
    });
    return isBillOwnedByTenant(row, tenantId) ? toBillSummary(row) : null;
  } catch (error) {
    if (error instanceof AppwriteException && error.code === 404) return null;
    throw error;
  }
}

export function residentBillErrorResponse(error: unknown, fallbackMessage: string): NextResponse {
  if (
    error instanceof AppwriteException &&
    (error.code === 401 || error.code === 403 || error.type === 'general_unauthorized_scope')
  ) {
    return NextResponse.json(
      { error: 'Server API key is missing required scope (rows.read).' },
      { status: 503 }
    );
  }
  return NextResponse.json({ error: fallbackMessage }, { status: 500 });
}
