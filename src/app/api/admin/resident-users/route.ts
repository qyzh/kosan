import { NextResponse } from 'next/server';
import { AppwriteException, ID, Permission, Query, Role } from 'node-appwrite';
import {
  createServerAdminClients,
  requireAdminRequest,
  type ServerAppwriteConfig,
} from '@/lib/server/appwrite-admin';
import { validateCreateResidentAccountInput } from '@/lib/resident-user-validation';
import { buildLoginId, deriveDefaultHandleBase, generateRandomTag } from '@/lib/user-handles';

const MAX_HANDLE_ATTEMPTS = 10;

function isScopeError(error: unknown): boolean {
  return (
    error instanceof AppwriteException &&
    (error.code === 401 || error.code === 403 || error.type === 'general_unauthorized_scope')
  );
}

function handlePermissions(config: ServerAppwriteConfig, authUserId: string): string[] {
  return [
    Permission.read(Role.team(config.adminTeamId)),
    Permission.update(Role.team(config.adminTeamId)),
    Permission.delete(Role.team(config.adminTeamId)),
    Permission.read(Role.user(authUserId)),
    Permission.update(Role.user(authUserId)),
  ];
}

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
  const validated = validateCreateResidentAccountInput({
    name: typeof raw.name === 'string' ? raw.name : undefined,
    email: typeof raw.email === 'string' ? raw.email : undefined,
    password: typeof raw.password === 'string' ? raw.password : undefined,
    loginId: typeof raw.loginId === 'string' ? raw.loginId : undefined,
  });
  if (!validated.ok) {
    return NextResponse.json(
      { error: validated.error, field: validated.field },
      { status: 400 }
    );
  }
  const { data } = validated;

  const { tablesDB, users } = createServerAdminClients(config);

  // Pre-check custom handle availability before creating the Auth user.
  if (data.loginId) {
    try {
      const taken = await tablesDB.listRows({
        databaseId: config.databaseId,
        tableId: config.userHandlesTableId,
        queries: [Query.equal('loginId', data.loginId), Query.limit(1)],
      });
      if (taken.rows.length > 0) {
        return NextResponse.json(
          { error: 'This sign-in handle is already taken. Try a different name or number.', field: 'loginId' },
          { status: 409 }
        );
      }
    } catch (error) {
      if (isScopeError(error)) {
        return NextResponse.json(
          { error: 'Server API key is missing required scopes (rows.read, users.write).' },
          { status: 503 }
        );
      }
      if (!(error instanceof AppwriteException && error.code === 404)) {
        return NextResponse.json({ error: 'Unable to check Login User ID.' }, { status: 500 });
      }
    }
  }

  let created;
  try {
    created = await users.create({
      userId: ID.unique(),
      email: data.email,
      password: data.password,
      name: data.name,
    });
  } catch (error) {
    if (error instanceof AppwriteException && error.code === 409) {
      return NextResponse.json(
        {
          error:
            'An Auth account with this email already exists. Use Verify instead to link it.',
          field: 'email',
        },
        { status: 409 }
      );
    }
    if (isScopeError(error)) {
      return NextResponse.json(
        { error: 'Server API key is missing required scope (users.write).' },
        { status: 503 }
      );
    }
    if (error instanceof AppwriteException && error.code === 400) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ error: 'Failed to create the login account.' }, { status: 500 });
  }

  let loginId: string | null = null;
  const permissions = handlePermissions(config, created.$id);

  try {
    if (data.loginId) {
      await tablesDB.createRow({
        databaseId: config.databaseId,
        tableId: config.userHandlesTableId,
        rowId: ID.unique(),
        permissions,
        data: { authUserId: created.$id, loginId: data.loginId, customByAdmin: true },
      });
      loginId = data.loginId;
    } else {
      const base = deriveDefaultHandleBase(data.email);
      for (let attempt = 0; attempt < MAX_HANDLE_ATTEMPTS && !loginId; attempt += 1) {
        const candidate = buildLoginId(base, generateRandomTag());
        try {
          await tablesDB.createRow({
            databaseId: config.databaseId,
            tableId: config.userHandlesTableId,
            rowId: ID.unique(),
            permissions,
            data: { authUserId: created.$id, loginId: candidate, customByAdmin: false },
          });
          loginId = candidate;
        } catch (error) {
          if (!(error instanceof AppwriteException && error.code === 409)) {
            throw error;
          }
        }
      }
    }
  } catch (error) {
    // Tolerate a missing user_handles table; the handle is auto-provisioned at first login.
    if (!(error instanceof AppwriteException && error.code === 404)) {
      loginId = null;
    }
  }

  return NextResponse.json(
    {
      user: {
        $id: created.$id,
        name: created.name,
        email: created.email,
        status: created.status !== false,
        loginId,
        isAdmin: false,
        isStaff: false,
        linkedTenant: null,
      },
    },
    { status: 201 }
  );
}
