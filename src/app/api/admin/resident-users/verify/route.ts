import { NextResponse } from 'next/server';
import { AppwriteException, Query, type Models } from 'node-appwrite';
import {
  buildVerifiedResidentUser,
  createServerAdminClients,
  requireAdminRequest,
} from '@/lib/server/appwrite-admin';
import { validateResidentLookupQuery } from '@/lib/resident-user-validation';

function isScopeError(error: unknown): boolean {
  return (
    error instanceof AppwriteException &&
    (error.code === 401 || error.code === 403 || error.type === 'general_unauthorized_scope')
  );
}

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

  const rawQuery =
    typeof body === 'object' && body !== null && 'query' in body
      ? (body as { query?: unknown }).query
      : undefined;
  const lookup = validateResidentLookupQuery(typeof rawQuery === 'string' ? rawQuery : '');
  if (!lookup.ok) {
    return NextResponse.json({ error: lookup.error }, { status: 400 });
  }

  const clients = createServerAdminClients(auth.config);

  const NOT_FOUND: Record<typeof lookup.kind, string> = {
    email: 'No resident login uses that email. Use "Create login" to make one.',
    loginId: 'No resident login uses that sign-in handle.',
    userId:
      'No login account has that ID. Copy it from Appwrite Auth → Users (not from the tenants table), or search by email instead.',
  };

  try {
    let authUserId: string | null = null;
    let found: Models.User<Models.Preferences> | null = null;
    if (lookup.kind === 'email') {
      const list = await clients.users.list({
        queries: [Query.equal('email', lookup.value), Query.limit(1)],
      });
      found = list.users[0] ?? null;
    } else if (lookup.kind === 'loginId') {
      const handles = await clients.tablesDB.listRows<Models.Row & { authUserId?: string }>({
        databaseId: auth.config.databaseId,
        tableId: auth.config.userHandlesTableId,
        queries: [Query.equal('loginId', lookup.value), Query.limit(1)],
      });
      authUserId = handles.rows[0]?.authUserId ?? null;
    } else {
      authUserId = lookup.value;
    }

    if (!found && authUserId) {
      try {
        found = await clients.users.get({ userId: authUserId });
      } catch (error) {
        if (!(error instanceof AppwriteException && error.code === 404)) {
          throw error;
        }
      }
    }

    if (!found) {
      return NextResponse.json({ error: NOT_FOUND[lookup.kind] }, { status: 404 });
    }

    const user = await buildVerifiedResidentUser(auth.config, clients, found);
    return NextResponse.json({ user });
  } catch (error) {
    if (isScopeError(error)) {
      return NextResponse.json(
        { error: 'Server API key is missing required scopes (users.read, rows.read).' },
        { status: 503 }
      );
    }
    return NextResponse.json({ error: 'Unable to verify that account.' }, { status: 500 });
  }
}
