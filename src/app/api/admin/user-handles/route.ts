import { NextResponse } from 'next/server';
import { AppwriteException, ID, Permission, Query, Role } from 'node-appwrite';
import { createServerAdminClients, requireAdminRequest } from '@/lib/server/appwrite-admin';
import { parseLoginId } from '@/lib/user-handles';

export async function POST(request: Request) {
  const auth = await requireAdminRequest(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const { config } = auth;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const raw = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
  const authUserId = typeof raw.authUserId === 'string' ? raw.authUserId.trim() : '';
  const loginIdRaw = typeof raw.loginId === 'string' ? raw.loginId : '';

  if (!authUserId) {
    return NextResponse.json({ error: 'Auth User ID is required.' }, { status: 400 });
  }

  const parsed = parseLoginId(loginIdRaw);
  if (!parsed) {
    return NextResponse.json(
      { error: 'User ID must follow <handle>#<3-digits> (e.g. budi#482).', field: 'loginId' },
      { status: 400 }
    );
  }

  const { tablesDB } = createServerAdminClients(config);

  try {
    const conflicting = await tablesDB.listRows({
      databaseId: config.databaseId,
      tableId: config.userHandlesTableId,
      queries: [Query.equal('loginId', parsed.loginId), Query.limit(1)],
    });
    const conflictRow = conflicting.rows[0] as { authUserId?: string } | undefined;
    if (conflictRow && conflictRow.authUserId !== authUserId) {
      return NextResponse.json(
        {
          error: `User ID "${parsed.loginId}" is already assigned to another user.`,
          field: 'loginId',
        },
        { status: 409 }
      );
    }

    const existingList = await tablesDB.listRows({
      databaseId: config.databaseId,
      tableId: config.userHandlesTableId,
      queries: [Query.equal('authUserId', authUserId), Query.limit(1)],
    });
    const existing = existingList.rows[0];

    if (existing) {
      const handle = await tablesDB.updateRow({
        databaseId: config.databaseId,
        tableId: config.userHandlesTableId,
        rowId: existing.$id,
        data: { loginId: parsed.loginId, customByAdmin: true },
      });
      return NextResponse.json({ handle });
    }

    const handle = await tablesDB.createRow({
      databaseId: config.databaseId,
      tableId: config.userHandlesTableId,
      rowId: ID.unique(),
      permissions: [
        Permission.read(Role.user(authUserId)),
        Permission.update(Role.user(authUserId)),
      ],
      data: { authUserId, loginId: parsed.loginId, customByAdmin: true },
    });
    return NextResponse.json({ handle });
  } catch (error) {
    if (error instanceof AppwriteException && error.code === 409) {
      return NextResponse.json(
        {
          error: `User ID "${parsed.loginId}" is already assigned to another user.`,
          field: 'loginId',
        },
        { status: 409 }
      );
    }
    if (
      error instanceof AppwriteException &&
      (error.code === 401 || error.code === 403 || error.type === 'general_unauthorized_scope')
    ) {
      return NextResponse.json(
        { error: 'Server API key is missing required scopes (rows.read, rows.write).' },
        { status: 503 }
      );
    }
    if (error instanceof AppwriteException && error.code === 404) {
      return NextResponse.json(
        { error: 'The user_handles table has not been provisioned yet. Run npm run setup.' },
        { status: 404 }
      );
    }
    return NextResponse.json({ error: 'Failed to update Login User ID.' }, { status: 500 });
  }
}
