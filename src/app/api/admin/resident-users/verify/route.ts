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

  try {
    let found: Models.User<Models.Preferences> | null = null;
    if (lookup.kind === 'email') {
      const list = await clients.users.list({
        queries: [Query.equal('email', lookup.value), Query.limit(1)],
      });
      found = list.users[0] ?? null;
    } else {
      try {
        found = await clients.users.get({ userId: lookup.value });
      } catch (error) {
        if (!(error instanceof AppwriteException && error.code === 404)) {
          throw error;
        }
      }
    }

    if (!found) {
      return NextResponse.json(
        { error: 'No Appwrite Auth user found for that User ID or email.' },
        { status: 404 }
      );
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
