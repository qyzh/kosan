import { NextResponse } from 'next/server';
import { AppwriteException, Query } from 'node-appwrite';
import {
  createServerAdminClients,
  createServerAnonAccount,
  getServerAppwriteConfig,
} from '@/lib/server/appwrite-admin';
import type { UserHandleRow } from '@/lib/types';
import { createRateLimiter, getClientIp } from '@/lib/server/rate-limit';
import { parseLoginId } from '@/lib/user-handles';

// In-memory limits are per server instance (not shared across replicas/restarts).
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const failedByLoginId = createRateLimiter({ limit: 5, windowMs: LOGIN_WINDOW_MS });
const attemptsByIp = createRateLimiter({ limit: 20, windowMs: LOGIN_WINDOW_MS });

function tooManyAttempts(retryAfterSeconds: number) {
  return NextResponse.json(
    { error: 'Too many attempts. Try again later.' },
    { status: 429, headers: { 'Retry-After': String(retryAfterSeconds) } }
  );
}

const INVALID_CREDENTIALS_RESPONSE = { error: 'Invalid credentials.' } as const;

export async function POST(request: Request) {
  const config = getServerAppwriteConfig();
  if (!config) {
    return NextResponse.json(
      {
        error:
          'Server authentication is not configured. Set APPWRITE_ENDPOINT, APPWRITE_PROJECT_ID, and APPWRITE_API_KEY on the server.',
      },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const rawIdentifier =
    typeof body === 'object' && body !== null && 'identifier' in body
      ? (body as { identifier?: unknown }).identifier
      : undefined;
  const rawPassword =
    typeof body === 'object' && body !== null && 'password' in body
      ? (body as { password?: unknown }).password
      : undefined;

  if (typeof rawIdentifier !== 'string' || typeof rawPassword !== 'string' || !rawPassword) {
    return NextResponse.json(
      { error: 'Enter a valid User ID (e.g. budi#482) and password.' },
      { status: 400 }
    );
  }

  const parsed = parseLoginId(rawIdentifier);
  if (!parsed) {
    return NextResponse.json(
      { error: 'User ID must follow <handle>#<3-digits> (e.g. budi#482).' },
      { status: 400 }
    );
  }

  const ipKey = getClientIp(request.headers);
  const ipCheck = attemptsByIp.check(ipKey);
  const idCheck = failedByLoginId.check(parsed.loginId);
  if (ipCheck.limited || idCheck.limited) {
    return tooManyAttempts(Math.max(ipCheck.retryAfterSeconds, idCheck.retryAfterSeconds));
  }
  attemptsByIp.hit(ipKey);

  // Count every uniform "Invalid credentials." outcome against this loginId.
  const invalidCredentials = () => {
    failedByLoginId.hit(parsed.loginId);
    return NextResponse.json(INVALID_CREDENTIALS_RESPONSE, { status: 401 });
  };

  const { tablesDB, users } = createServerAdminClients(config);

  let handleRow: UserHandleRow | undefined;
  try {
    const result = await tablesDB.listRows<UserHandleRow>({
      databaseId: config.databaseId,
      tableId: config.userHandlesTableId,
      queries: [Query.equal('loginId', parsed.loginId), Query.limit(1)],
    });
    handleRow = result.rows[0];
  } catch (error) {
    if (error instanceof AppwriteException && error.code === 404) {
      return NextResponse.json(
        {
          error:
            'User ID login table is not provisioned yet. Run npm run setup on the server.',
        },
        { status: 503 }
      );
    }
    if (
      error instanceof AppwriteException &&
      (error.code === 401 || error.code === 403 || error.type === 'general_unauthorized_scope')
    ) {
      return NextResponse.json(
        {
          error:
            'Server API key is missing required permissions (rows.read, users.read, users.write).',
        },
        { status: 503 }
      );
    }
    return NextResponse.json({ error: 'Unable to process User ID login.' }, { status: 500 });
  }

  if (!handleRow?.authUserId) {
    return invalidCredentials();
  }

  let email = '';
  let userActive = true;
  try {
    const user = await users.get({ userId: handleRow.authUserId });
    email = user.email;
    userActive = user.status !== false;
  } catch (error) {
    if (error instanceof AppwriteException && error.code === 404) {
      return invalidCredentials();
    }
    if (
      error instanceof AppwriteException &&
      (error.code === 401 || error.code === 403 || error.type === 'general_unauthorized_scope')
    ) {
      return NextResponse.json(
        {
          error: 'Server API key is missing required users.read / users.write scopes.',
        },
        { status: 503 }
      );
    }
    return invalidCredentials();
  }

  if (!email || !userActive) {
    return invalidCredentials();
  }

  const anonAccount = createServerAnonAccount(config);
  let tempSessionId: string | null = null;
  try {
    const session = await anonAccount.createEmailPasswordSession({
      email,
      password: rawPassword,
    });
    tempSessionId = session.$id;
  } catch {
    return invalidCredentials();
  } finally {
    if (tempSessionId) {
      await users
        .deleteSession({ userId: handleRow.authUserId, sessionId: tempSessionId })
        .catch(() => undefined);
    }
  }

  try {
    const token = await users.createToken({ userId: handleRow.authUserId });
    failedByLoginId.reset(parsed.loginId);
    return NextResponse.json({
      userId: token.userId,
      secret: token.secret,
    });
  } catch (error) {
    if (
      error instanceof AppwriteException &&
      (error.code === 401 || error.code === 403 || error.type === 'general_unauthorized_scope')
    ) {
      return NextResponse.json(
        {
          error: 'Server API key is missing required users.write scope.',
        },
        { status: 503 }
      );
    }
    return NextResponse.json({ error: 'Failed to create login session token.' }, { status: 500 });
  }
}
