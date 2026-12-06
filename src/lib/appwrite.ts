import { Account, Client, Storage, TablesDB, Teams } from 'appwrite';

const endpoint = process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT ?? '';
const projectId = process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID ?? '';

export const APPWRITE_CONFIG = {
  endpoint,
  projectId,
  databaseId: process.env.NEXT_PUBLIC_APPWRITE_DATABASE_ID || 'kosan',
  adminTeamId: process.env.NEXT_PUBLIC_APPWRITE_ADMIN_TEAM_ID || 'kos-admin',
  staffTeamId: process.env.NEXT_PUBLIC_APPWRITE_STAFF_TEAM_ID || 'kos-staff',
  bucketId: process.env.NEXT_PUBLIC_APPWRITE_BUCKET_ID || 'kos-files',
  tables: {
    rooms: 'rooms',
    tenants: 'tenants',
    payments: 'payments',
    addons: 'addons',
    roomAddons: 'room_addons',
    tickets: 'tickets',
    ticketMessages: 'ticket_messages',
    userHandles: 'user_handles',
    announcements: 'announcements',
  },
} as const;

export function isAppwriteConfigured(): boolean {
  return Boolean(APPWRITE_CONFIG.endpoint && APPWRITE_CONFIG.projectId);
}

// Browser-only Appwrite Web SDK client.
// Never pass an API key here; authorization relies strictly on user sessions
// and kos-admin team membership configured on Appwrite tables.
const client = new Client();

if (APPWRITE_CONFIG.endpoint) {
  client.setEndpoint(APPWRITE_CONFIG.endpoint);
}

if (APPWRITE_CONFIG.projectId) {
  client.setProject(APPWRITE_CONFIG.projectId);
}

export const appwriteClient = client;
export const account = new Account(client);
export const teams = new Teams(client);
export const tablesDB = new TablesDB(client);
export const storage = new Storage(client);
