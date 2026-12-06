import {
  Account,
  AppwriteException,
  Client,
  Query,
  TablesDB,
  Teams,
  Users,
  type Models,
} from 'node-appwrite';
import type { VerifiedResidentUser } from '@/lib/resident-user-validation';

export interface ServerAppwriteConfig {
  endpoint: string;
  projectId: string;
  apiKey: string;
  databaseId: string;
  userHandlesTableId: string;
  tenantsTableId: string;
  roomsTableId: string;
  paymentsTableId: string;
  ticketsTableId: string;
  ticketMessagesTableId: string;
  announcementsTableId: string;
  adminTeamId: string;
  staffTeamId: string;
}

export function getServerAppwriteConfig(): ServerAppwriteConfig | null {
  const endpoint =
    process.env.APPWRITE_ENDPOINT || process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT || '';
  const projectId =
    process.env.APPWRITE_PROJECT_ID || process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID || '';
  const apiKey = process.env.APPWRITE_API_KEY || '';
  const databaseId = process.env.NEXT_PUBLIC_APPWRITE_DATABASE_ID || 'kosan';

  if (!endpoint || !projectId || !apiKey) {
    return null;
  }

  return {
    endpoint,
    projectId,
    apiKey,
    databaseId,
    userHandlesTableId: 'user_handles',
    tenantsTableId: 'tenants',
    roomsTableId: 'rooms',
    paymentsTableId: 'payments',
    ticketsTableId: 'tickets',
    ticketMessagesTableId: 'ticket_messages',
    announcementsTableId: 'announcements',
    adminTeamId: process.env.NEXT_PUBLIC_APPWRITE_ADMIN_TEAM_ID || 'kos-admin',
    staffTeamId: process.env.NEXT_PUBLIC_APPWRITE_STAFF_TEAM_ID || 'kos-staff',
  };
}

export function createServerAdminClients(config: ServerAppwriteConfig): {
  tablesDB: TablesDB;
  users: Users;
} {
  const client = new Client()
    .setEndpoint(config.endpoint)
    .setProject(config.projectId)
    .setKey(config.apiKey);

  return {
    tablesDB: new TablesDB(client),
    users: new Users(client),
  };
}

/**
 * Unauthenticated server-side Client (no API key) used solely to verify
 * email + password credentials via `account.createEmailPasswordSession`.
 */
export function createServerAnonAccount(config: ServerAppwriteConfig): Account {
  const client = new Client().setEndpoint(config.endpoint).setProject(config.projectId);
  return new Account(client);
}

export type RequireAdminResult =
  | { ok: true; config: ServerAppwriteConfig; adminUserId: string; callerName?: string }
  | { ok: false; status: number; error: string };

async function verifyCallerTeamMembership(
  request: Request,
  selectTeamIds: (config: ServerAppwriteConfig) => string[],
  forbiddenMessage: string
): Promise<RequireAdminResult> {
  const config = getServerAppwriteConfig();
  if (!config) {
    return {
      ok: false,
      status: 503,
      error:
        'Server authentication is not configured. Set APPWRITE_ENDPOINT, APPWRITE_PROJECT_ID, and APPWRITE_API_KEY on the server.',
    };
  }

  const header = request.headers.get('authorization') ?? '';
  const jwt = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : '';
  if (!jwt) {
    return { ok: false, status: 401, error: 'Session expired. Please sign in again.' };
  }

  const jwtClient = new Client()
    .setEndpoint(config.endpoint)
    .setProject(config.projectId)
    .setJWT(jwt);

  try {
    const me = await new Account(jwtClient).get();
    const teamsClient = new Teams(jwtClient);

    for (const teamId of selectTeamIds(config)) {
      try {
        await teamsClient.get({ teamId });
        const callerName =
          me.name?.trim() || (me.email ? me.email.split('@')[0] : '') || 'Management';
        return { ok: true, config, adminUserId: me.$id, callerName };
      } catch (teamError) {
        if (
          teamError instanceof AppwriteException &&
          (teamError.code === 403 || teamError.code === 404)
        ) {
          continue;
        }
        throw teamError;
      }
    }

    return { ok: false, status: 403, error: forbiddenMessage };
  } catch (error) {
    if (error instanceof AppwriteException) {
      if (error.code === 401) {
        return { ok: false, status: 401, error: 'Session expired. Please sign in again.' };
      }
      if (error.code === 403 || error.code === 404) {
        return { ok: false, status: 403, error: forbiddenMessage };
      }
    }
    return { ok: false, status: 500, error: 'Unable to verify dashboard access.' };
  }
}

/**
 * Verifies the caller's Appwrite JWT (`Authorization: Bearer <jwt>`) and that
 * they belong to the kos-admin team before any API-key powered admin action runs.
 */
export function requireAdminRequest(request: Request): Promise<RequireAdminResult> {
  return verifyCallerTeamMembership(
    request,
    (config) => [config.adminTeamId],
    'Only kos-admin members can perform this action.'
  );
}

/**
 * Verifies the caller's Appwrite JWT and that they belong to either kos-admin
 * or kos-staff before granting resident read access to staff-created records.
 */
export function requireOperatorRequest(request: Request): Promise<RequireAdminResult> {
  return verifyCallerTeamMembership(
    request,
    (config) => [config.adminTeamId, config.staffTeamId],
    'Only kos-admin or kos-staff members can perform this action.'
  );
}

export type RequireAuthenticatedResult =
  | { ok: true; config: ServerAppwriteConfig; userId: string }
  | { ok: false; status: number; error: string };

/**
 * Verifies a signed-in Appwrite user via JWT without inspecting team
 * membership, so admin, staff, and residents can all manage their own avatar.
 */
export async function getAuthenticatedRequestUser(
  request: Request
): Promise<RequireAuthenticatedResult> {
  const config = getServerAppwriteConfig();
  if (!config) {
    return {
      ok: false,
      status: 503,
      error:
        'Server authentication is not configured. Set APPWRITE_ENDPOINT, APPWRITE_PROJECT_ID, and APPWRITE_API_KEY on the server.',
    };
  }

  const header = request.headers.get('authorization') ?? '';
  const jwt = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : '';
  if (!jwt) {
    return { ok: false, status: 401, error: 'Session expired. Please sign in again.' };
  }

  const jwtClient = new Client()
    .setEndpoint(config.endpoint)
    .setProject(config.projectId)
    .setJWT(jwt);

  try {
    const me = await new Account(jwtClient).get();
    return { ok: true, config, userId: me.$id };
  } catch (error) {
    if (error instanceof AppwriteException && error.code === 401) {
      return { ok: false, status: 401, error: 'Session expired. Please sign in again.' };
    }
    return { ok: false, status: 500, error: 'Unable to verify your session.' };
  }
}

export type OperatorRole = 'admin' | 'staff';

/**
 * Resolves which operator team a verified caller belongs to. Uses
 * `users.listMemberships` (per-user) because the server key cannot list team
 * memberships.
 */
export async function getOperatorRole(
  config: ServerAppwriteConfig,
  clients: { users: Users },
  userId: string
): Promise<OperatorRole> {
  try {
    const memberships = await clients.users.listMemberships({ userId });
    if (memberships.memberships.some((membership) => membership.teamId === config.adminTeamId)) {
      return 'admin';
    }
  } catch {
    // Fall through to the staff label; team access was already verified by JWT.
  }
  return 'staff';
}

export interface LinkedResidentTenant {
  $id: string;
  name: string;
  status: string;
  room?: string | { $id?: string; number?: string } | null;
  roomNumberSnapshot?: string | null;
}

export type RequireResidentResult =
  | {
      ok: true;
      config: ServerAppwriteConfig;
      userId: string;
      tenant: LinkedResidentTenant;
    }
  | { ok: false; status: number; error: string };

/**
 * Verifies the caller's Appwrite JWT and resolves their linked resident row
 * in `tenants` so portal endpoints never trust client-supplied tenant/room IDs.
 */
export async function requireResidentRequest(request: Request): Promise<RequireResidentResult> {
  const config = getServerAppwriteConfig();
  if (!config) {
    return {
      ok: false,
      status: 503,
      error:
        'Server authentication is not configured. Set APPWRITE_ENDPOINT, APPWRITE_PROJECT_ID, and APPWRITE_API_KEY on the server.',
    };
  }

  const header = request.headers.get('authorization') ?? '';
  const jwt = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : '';
  if (!jwt) {
    return { ok: false, status: 401, error: 'Session expired. Please sign in again.' };
  }

  const jwtClient = new Client()
    .setEndpoint(config.endpoint)
    .setProject(config.projectId)
    .setJWT(jwt);

  let userId = '';
  try {
    const me = await new Account(jwtClient).get();
    userId = me.$id;
  } catch (error) {
    if (error instanceof AppwriteException && error.code === 401) {
      return { ok: false, status: 401, error: 'Session expired. Please sign in again.' };
    }
    return { ok: false, status: 500, error: 'Unable to verify resident session.' };
  }

  try {
    const { tablesDB } = createServerAdminClients(config);
    const list = await tablesDB.listRows<Models.Row & LinkedResidentTenant>({
      databaseId: config.databaseId,
      tableId: config.tenantsTableId,
      queries: [
        Query.equal('userId', userId),
        Query.orderDesc('moveInDate'),
        Query.limit(10),
      ],
    });
    const active = list.rows.find((row) => row.status === 'active');
    const tenant = active ?? list.rows[0];
    if (!tenant) {
      return {
        ok: false,
        status: 403,
        error: 'Your account is not linked to a tenant room yet.',
      };
    }
    return { ok: true, config, userId, tenant };
  } catch (error) {
    if (
      error instanceof AppwriteException &&
      (error.code === 401 || error.code === 403 || error.type === 'general_unauthorized_scope')
    ) {
      return {
        ok: false,
        status: 503,
        error: 'Server API key is missing required scope (rows.read).',
      };
    }
    return { ok: false, status: 500, error: 'Unable to resolve linked tenant profile.' };
  }
}

interface HandleRowLike {
  loginId?: string;
}

interface TenantRowLike {
  $id: string;
  name: string;
}

/**
 * Builds the verification summary for an Auth user: team roles, login handle,
 * and whether a tenant row is already linked to it.
 */
export async function buildVerifiedResidentUser(
  config: ServerAppwriteConfig,
  clients: { tablesDB: TablesDB; users: Users },
  user: Models.User<Models.Preferences>
): Promise<VerifiedResidentUser> {
  const { tablesDB, users } = clients;

  let isAdmin = false;
  let isStaff = false;
  const memberships = await users.listMemberships({ userId: user.$id });
  for (const membership of memberships.memberships) {
    if (membership.teamId === config.adminTeamId) isAdmin = true;
    if (membership.teamId === config.staffTeamId) isStaff = true;
  }

  let loginId: string | null = null;
  try {
    const handles = await tablesDB.listRows<Models.Row & HandleRowLike>({
      databaseId: config.databaseId,
      tableId: config.userHandlesTableId,
      queries: [Query.equal('authUserId', user.$id), Query.limit(1)],
    });
    loginId = handles.rows[0]?.loginId ?? null;
  } catch (error) {
    if (!(error instanceof AppwriteException && error.code === 404)) {
      throw error;
    }
  }

  const tenants = await tablesDB.listRows<Models.Row & TenantRowLike>({
    databaseId: config.databaseId,
    tableId: config.tenantsTableId,
    queries: [Query.equal('userId', user.$id), Query.limit(1)],
  });
  const tenantRow = tenants.rows[0];

  return {
    $id: user.$id,
    name: user.name,
    email: user.email,
    status: user.status !== false,
    loginId,
    isAdmin,
    isStaff,
    linkedTenant: tenantRow ? { id: tenantRow.$id, name: tenantRow.name } : null,
  };
}

export interface AvatarSyncResult {
  synced: boolean;
  warning?: string;
}

function isMissingAvatarAttributeError(error: unknown): boolean {
  if (!(error instanceof AppwriteException)) return false;
  if (error.code !== 400 && error.code !== 404) return false;
  const message = `${error.message ?? ''} ${error.type ?? ''}`.toLowerCase();
  return message.includes('avatar') || message.includes('attribute') || message.includes('column');
}

export const AVATAR_SETUP_WARNING =
  'Avatar saved to your account, but the user_handles.avatarFileId column is not available yet. Run npm run setup to enable cross-device sync.';

/**
 * Writes the canonical avatar pointer to the caller's `user_handles` row.
 * When the new column has not been provisioned yet, this degrades gracefully
 * so the client can keep the avatar in `account.prefs` until setup is re-run.
 */
export async function syncUserHandleAvatar(
  config: ServerAppwriteConfig,
  userId: string,
  avatarFileId: string | null
): Promise<AvatarSyncResult> {
  const { tablesDB } = createServerAdminClients(config);

  let handleRowId = '';
  try {
    const handles = await tablesDB.listRows<Models.Row>({
      databaseId: config.databaseId,
      tableId: config.userHandlesTableId,
      queries: [Query.equal('authUserId', userId), Query.limit(1)],
    });
    handleRowId = handles.rows[0]?.$id ?? '';
  } catch (error) {
    if (
      error instanceof AppwriteException &&
      (error.code === 401 || error.code === 403 || error.type === 'general_unauthorized_scope')
    ) {
      throw error;
    }
    return { synced: false, warning: AVATAR_SETUP_WARNING };
  }

  if (!handleRowId) {
    return {
      synced: false,
      warning: 'No user_handles row exists for this account yet; avatar saved to account preferences.',
    };
  }

  try {
    await tablesDB.updateRow({
      databaseId: config.databaseId,
      tableId: config.userHandlesTableId,
      rowId: handleRowId,
      data: { avatarFileId },
    });
    return { synced: true };
  } catch (error) {
    if (isMissingAvatarAttributeError(error)) {
      return { synced: false, warning: AVATAR_SETUP_WARNING };
    }
    throw error;
  }
}
