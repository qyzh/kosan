import { NextResponse } from 'next/server';
import { AppwriteException, Permission, Role } from 'node-appwrite';
import { createServerAdminClients, requireAdminRequest } from '@/lib/server/appwrite-admin';

const VALID_USER_ID = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/;

export async function POST(request: Request) {
  const auth = await requireAdminRequest(request);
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
  const userId = typeof raw.userId === 'string' ? raw.userId.trim() : '';

  if (!rowId) {
    return NextResponse.json({ error: 'Tenant row ID is required.' }, { status: 400 });
  }
  if (userId && !VALID_USER_ID.test(userId)) {
    return NextResponse.json(
      { error: 'Appwrite User ID format is invalid.' },
      { status: 400 }
    );
  }

  const { tablesDB } = createServerAdminClients(auth.config);
  const permissions = userId ? [Permission.read(Role.user(userId))] : [];

  try {
    const row = await tablesDB.updateRow({
      databaseId: auth.config.databaseId,
      tableId: auth.config.tenantsTableId,
      rowId,
      permissions,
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
    if (error instanceof AppwriteException && error.code === 404) {
      return NextResponse.json({ error: 'Tenant record could not be found.' }, { status: 404 });
    }
    return NextResponse.json(
      { error: 'Failed to update portal access permissions for this tenant.' },
      { status: 500 }
    );
  }
}
