import { NextResponse } from 'next/server';
import { createServerAdminClients, requireOperatorRequest } from '@/lib/server/appwrite-admin';
import { operatorRouteErrorResponse } from '@/lib/server/operator-route-errors';
import { sanitizeStaffPaymentUpdate } from '@/lib/operator-edit-policy';
import type { PaymentRow } from '@/lib/types';

interface RouteContext {
  params: Promise<{ id: string }>;
}

const VALID_ROW_ID = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,35}$/;

/**
 * Settlement edit for kos-admin / kos-staff: records `paidDate`, `method`,
 * `note`, and an attached transfer proof with the server API key. kos-staff
 * has no table-level update on `payments`, so billed `amount`, `tenant`,
 * `period`, and `dueDate` cannot be changed, and bills cannot be created or
 * deleted, from a staff session.
 */
export async function PATCH(request: Request, { params }: RouteContext) {
  const auth = await requireOperatorRequest(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const { config } = auth;

  const { id } = await params;
  const rowId = typeof id === 'string' ? id.trim() : '';
  if (!VALID_ROW_ID.test(rowId)) {
    return NextResponse.json({ error: 'A valid bill id is required.' }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const { tablesDB } = createServerAdminClients(config);

  let current: PaymentRow;
  try {
    current = await tablesDB.getRow<PaymentRow>({
      databaseId: config.databaseId,
      tableId: config.paymentsTableId,
      rowId,
    });
  } catch (error) {
    return operatorRouteErrorResponse(error, 'Bill not found.', 'Failed to load bill.');
  }

  const policy = sanitizeStaffPaymentUpdate(body, { proofFileId: current.proofFileId ?? null });
  if (!policy.ok) {
    return NextResponse.json(
      { error: policy.error, field: policy.field },
      { status: policy.status }
    );
  }

  if (Object.keys(policy.data).length === 0) {
    return NextResponse.json({ row: current });
  }

  try {
    const row = await tablesDB.updateRow<PaymentRow>({
      databaseId: config.databaseId,
      tableId: config.paymentsTableId,
      rowId,
      data: policy.data,
    });
    return NextResponse.json({ row });
  } catch (error) {
    return operatorRouteErrorResponse(error, 'Bill not found.', 'Failed to update bill.');
  }
}
