import { NextResponse } from 'next/server';
import { AppwriteException, Permission, Role } from 'node-appwrite';
import { createServerAdminClients, requireOperatorRequest } from '@/lib/server/appwrite-admin';

const VALID_USER_ID = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/;

export async function POST(request: Request) {
  const auth = await requireOperatorRequest(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const raw = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
  const rowId = typeof raw.rowId === 'string' ? raw.rowId.trim() : '';
  const reporterUserId = typeof raw.reporterUserId === 'string' ? raw.reporterUserId.trim() : '';

  if (!rowId || !VALID_USER_ID.test(reporterUserId)) {
    return NextResponse.json(
      { error: 'Ticket rowId and valid reporterUserId are required.' },
      { status: 400 }
    );
  }

  const { tablesDB } = createServerAdminClients(auth.config);

  try {
    const row = await tablesDB.updateRow({
      databaseId: auth.config.databaseId,
      tableId: auth.config.ticketsTableId,
      rowId,
      permissions: [Permission.read(Role.user(reporterUserId))],
    });
    return NextResponse.json({ row });
  } catch (error) {
    if (
      error instanceof AppwriteException &&
      (error.code === 401 || error.code === 403 || error.type === 'general_unauthorized_scope')
    ) {
      return NextResponse.json(
        { error: 'Server API key is missing required scope (rows.write).' },
        { status: 503 }
      );
    }
    return NextResponse.json({ error: 'Failed to update ticket permissions.' }, { status: 500 });
  }
}
