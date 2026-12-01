import { Account, Client, TablesDB, Users } from 'node-appwrite';

export interface ServerAppwriteConfig {
  endpoint: string;
  projectId: string;
  apiKey: string;
  databaseId: string;
  userHandlesTableId: string;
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
