import { AppwriteException, ID, Permission, Query, Role } from 'appwrite';
import { APPWRITE_CONFIG, tablesDB } from '@/lib/appwrite';
import type { UserHandleRow } from '@/lib/types';
import {
  buildLoginId,
  deriveDefaultHandleBase,
  generateRandomTag,
  isValidHandleBase,
  parseLoginId,
} from '@/lib/user-handles';

const { adminTeamId, databaseId, tables } = APPWRITE_CONFIG;

const MAX_ENSURE_ATTEMPTS = 10;

function buildUserHandleRowPermissions(authUserId: string): string[] {
  return [
    Permission.read(Role.team(adminTeamId)),
    Permission.update(Role.team(adminTeamId)),
    Permission.delete(Role.team(adminTeamId)),
    Permission.read(Role.user(authUserId)),
    Permission.update(Role.user(authUserId)),
  ];
}

function isConflictError(error: unknown): boolean {
  return error instanceof AppwriteException && error.code === 409;
}

export async function getUserHandleByAuthUserId(
  authUserId: string
): Promise<UserHandleRow | null> {
  const response = await tablesDB.listRows<UserHandleRow>({
    databaseId,
    tableId: tables.userHandles,
    queries: [Query.equal('authUserId', authUserId), Query.limit(1)],
  });
  return response.rows[0] ?? null;
}

export async function listUserHandles(): Promise<UserHandleRow[]> {
  const response = await tablesDB.listRows<UserHandleRow>({
    databaseId,
    tableId: tables.userHandles,
    queries: [Query.orderAsc('loginId'), Query.limit(100)],
  });
  return response.rows;
}

export async function ensureUserHandle(
  authUserId: string,
  email: string
): Promise<UserHandleRow> {
  const existing = await getUserHandleByAuthUserId(authUserId);
  if (existing) {
    return existing;
  }

  const handleBase = deriveDefaultHandleBase(email);
  const permissions = buildUserHandleRowPermissions(authUserId);

  for (let attempt = 0; attempt < MAX_ENSURE_ATTEMPTS; attempt += 1) {
    const loginId = buildLoginId(handleBase, generateRandomTag());
    try {
      return await tablesDB.createRow<UserHandleRow>({
        databaseId,
        tableId: tables.userHandles,
        rowId: ID.unique(),
        permissions,
        data: {
          authUserId,
          loginId,
          customByAdmin: false,
        },
      });
    } catch (error) {
      if (!isConflictError(error)) {
        throw error;
      }
      // If a concurrent request just created the row for this user, return it.
      const raceExisting = await getUserHandleByAuthUserId(authUserId);
      if (raceExisting) {
        return raceExisting;
      }
    }
  }

  throw new Error('Could not allocate a unique default User ID after multiple attempts.');
}

export async function updateOwnUserHandle(
  authUserId: string,
  input: { handleBase: string; keepTag?: boolean }
): Promise<UserHandleRow> {
  if (!isValidHandleBase(input.handleBase)) {
    throw new Error(
      'Handle must be 2–24 characters using a–z, 0–9, dots, underscores, or hyphens, starting with a letter or number.'
    );
  }

  const existing = await getUserHandleByAuthUserId(authUserId);
  const existingTag = existing ? parseLoginId(existing.loginId)?.tag : undefined;
  const tag = input.keepTag !== false && existingTag ? existingTag : generateRandomTag();
  const loginId = buildLoginId(input.handleBase, tag);

  if (existing && existing.loginId === loginId && !existing.customByAdmin) {
    return existing;
  }

  try {
    if (existing) {
      return await tablesDB.updateRow<UserHandleRow>({
        databaseId,
        tableId: tables.userHandles,
        rowId: existing.$id,
        data: {
          loginId,
          customByAdmin: false,
        },
      });
    }

    return await tablesDB.createRow<UserHandleRow>({
      databaseId,
      tableId: tables.userHandles,
      rowId: ID.unique(),
      permissions: buildUserHandleRowPermissions(authUserId),
      data: {
        authUserId,
        loginId,
        customByAdmin: false,
      },
    });
  } catch (error) {
    if (isConflictError(error)) {
      throw new Error(
        `User ID "${loginId}" is already taken. Try another handle or generate a new 3-digit tag.`
      );
    }
    throw error;
  }
}

export async function adminSetUserHandle(
  authUserId: string,
  input: { loginId: string }
): Promise<UserHandleRow> {
  const parsed = parseLoginId(input.loginId);
  if (!parsed) {
    throw new Error('User ID must follow <handle>#<3-digits> (e.g. budi#482).');
  }

  const conflicting = await tablesDB.listRows<UserHandleRow>({
    databaseId,
    tableId: tables.userHandles,
    queries: [Query.equal('loginId', parsed.loginId), Query.limit(1)],
  });

  const conflictRow = conflicting.rows[0];
  if (conflictRow && conflictRow.authUserId !== authUserId) {
    throw new Error(`User ID "${parsed.loginId}" is already assigned to another user.`);
  }

  const existing = await getUserHandleByAuthUserId(authUserId);

  try {
    if (existing) {
      return await tablesDB.updateRow<UserHandleRow>({
        databaseId,
        tableId: tables.userHandles,
        rowId: existing.$id,
        data: {
          loginId: parsed.loginId,
          customByAdmin: true,
        },
      });
    }

    return await tablesDB.createRow<UserHandleRow>({
      databaseId,
      tableId: tables.userHandles,
      rowId: ID.unique(),
      permissions: buildUserHandleRowPermissions(authUserId),
      data: {
        authUserId,
        loginId: parsed.loginId,
        customByAdmin: true,
      },
    });
  } catch (error) {
    if (isConflictError(error)) {
      throw new Error(`User ID "${parsed.loginId}" is already assigned to another user.`);
    }
    throw error;
  }
}
