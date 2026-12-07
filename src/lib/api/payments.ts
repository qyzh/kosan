import { AppwriteException, ID, Query } from 'appwrite';
import { APPWRITE_CONFIG, tablesDB } from '@/lib/appwrite';
import { ApiRequestError, getWithAppwriteJwt, patchWithAppwriteJwt } from '@/lib/api/jwt-fetch';
import {
  extractTenantId,
  type BillSummary,
  type PaymentCreateInput,
  type PaymentRow,
  type PaymentUpdateInput,
} from '@/lib/types';

const { databaseId, tables } = APPWRITE_CONFIG;

async function listPaymentsForPeriod(period: string): Promise<PaymentRow[]> {
  const rows: PaymentRow[] = [];
  let offset = 0;
  const pageSize = 100;

  while (true) {
    const response = await tablesDB.listRows<PaymentRow>({
      databaseId,
      tableId: tables.payments,
      queries: [
        Query.equal('period', period),
        Query.limit(pageSize),
        Query.offset(offset),
      ],
    });
    rows.push(...response.rows);
    if (response.rows.length < pageSize || rows.length >= response.total) {
      break;
    }
    offset += response.rows.length;
  }

  return rows;
}

export async function listPayments(): Promise<PaymentRow[]> {
  const allRows: PaymentRow[] = [];
  let offset = 0;
  const pageSize = 100;

  while (true) {
    const response = await tablesDB.listRows<PaymentRow>({
      databaseId,
      tableId: tables.payments,
      queries: [
        Query.orderDesc('period'),
        Query.orderDesc('dueDate'),
        Query.limit(pageSize),
        Query.offset(offset),
      ],
    });
    allRows.push(...response.rows);
    if (response.rows.length < pageSize || allRows.length >= response.total) {
      break;
    }
    offset += response.rows.length;
  }

  return allRows;
}

/** Operators: one bill by ID, or `null` when it was deleted. */
export async function getPaymentById(rowId: string): Promise<PaymentRow | null> {
  try {
    return await tablesDB.getRow<PaymentRow>({
      databaseId,
      tableId: tables.payments,
      rowId,
    });
  } catch (error) {
    if (error instanceof AppwriteException && error.code === 404) {
      return null;
    }
    throw error;
  }
}

/** Residents: their own bills, as summaries, through the portal route. */
export async function listMyBills(): Promise<BillSummary[]> {
  const { bills } = await getWithAppwriteJwt<{ bills: BillSummary[] }>('/api/portal/payments');
  return bills;
}

/** Residents: one of their own bills, or `null` when it is gone (or not theirs). */
export async function getMyBill(rowId: string): Promise<BillSummary | null> {
  try {
    const { bill } = await getWithAppwriteJwt<{ bill: BillSummary }>(
      `/api/portal/payments/${encodeURIComponent(rowId)}`
    );
    return bill;
  } catch (error) {
    if (error instanceof ApiRequestError && error.status === 404) {
      return null;
    }
    throw error;
  }
}

export async function createPayment(input: PaymentCreateInput): Promise<PaymentRow> {
  const existingForPeriod = await listPaymentsForPeriod(input.period);
  const duplicate = existingForPeriod.find(
    (row) => extractTenantId(row.tenant) === input.tenant
  );
  if (duplicate) {
    throw new Error(`A bill already exists for this tenant in period ${input.period}.`);
  }

  return tablesDB.createRow<PaymentRow>({
    databaseId,
    tableId: tables.payments,
    rowId: ID.unique(),
    data: {
      tenant: input.tenant,
      period: input.period,
      amount: input.amount,
      dueDate: input.dueDate,
      paidDate: input.paidDate ?? null,
      method: input.method ?? null,
      proofFileId: input.proofFileId ?? null,
      note: input.note ?? null,
    },
  });
}

export interface BatchGenerateResult {
  period: string;
  created: PaymentRow[];
  skippedTenantIds: string[];
}

export async function generateMonthlyBills(
  period: string,
  inputs: PaymentCreateInput[]
): Promise<BatchGenerateResult> {
  const existingForPeriod = await listPaymentsForPeriod(period);
  const billedTenantIds = new Set(
    existingForPeriod
      .map((row) => extractTenantId(row.tenant))
      .filter((id): id is string => Boolean(id))
  );

  const created: PaymentRow[] = [];
  const skippedTenantIds: string[] = [];

  for (const input of inputs) {
    if (billedTenantIds.has(input.tenant)) {
      skippedTenantIds.push(input.tenant);
      continue;
    }

    const row = await tablesDB.createRow<PaymentRow>({
      databaseId,
      tableId: tables.payments,
      rowId: ID.unique(),
      data: {
        tenant: input.tenant,
        period: input.period,
        amount: input.amount,
        dueDate: input.dueDate,
        paidDate: input.paidDate ?? null,
        method: input.method ?? null,
        proofFileId: input.proofFileId ?? null,
        note: input.note ?? null,
      },
    });
    created.push(row);
    billedTenantIds.add(input.tenant);
  }

  return { period, created, skippedTenantIds };
}

/**
 * Updates settlement metadata only (`paidDate`, `method`, `proofFileId`, `note`).
 * Never overwrites `amount`, `tenant`, or `period`.
 */
export async function updatePayment(
  rowId: string,
  input: PaymentUpdateInput
): Promise<PaymentRow> {
  return tablesDB.updateRow<PaymentRow>({
    databaseId,
    tableId: tables.payments,
    rowId,
    data: {
      paidDate: input.paidDate,
      method: input.method,
      proofFileId: input.proofFileId,
      note: input.note,
    },
  });
}

/**
 * Settlement edit for kos-staff through the server route. Staff have no
 * table-level update on `payments`; `/api/operator/payments/[id]` writes only
 * `paidDate`, `method`, `note`, and an attached `proofFileId`.
 */
export async function updatePaymentAsOperator(
  rowId: string,
  input: PaymentUpdateInput
): Promise<PaymentRow> {
  const { row } = await patchWithAppwriteJwt<{ row: PaymentRow }>(
    `/api/operator/payments/${encodeURIComponent(rowId)}`,
    {
      paidDate: input.paidDate,
      method: input.method,
      proofFileId: input.proofFileId,
      note: input.note,
    }
  );
  return row;
}

export async function deletePayment(rowId: string): Promise<void> {
  await tablesDB.deleteRow({
    databaseId,
    tableId: tables.payments,
    rowId,
  });
}
