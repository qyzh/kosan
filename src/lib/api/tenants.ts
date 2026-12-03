import { ID, Query } from 'appwrite';
import { APPWRITE_CONFIG, tablesDB } from '@/lib/appwrite';
import { postWithAppwriteJwt } from '@/lib/api/jwt-fetch';
import type { TenantMutationInput, TenantRow } from '@/lib/types';

const { databaseId, tables } = APPWRITE_CONFIG;

async function syncTenantRowPermissions(rowId: string, userId: string | null): Promise<TenantRow> {
  const { row } = await postWithAppwriteJwt<{ row: TenantRow }>(
    '/api/admin/tenants/permissions',
    { rowId, userId }
  );
  return row;
}

export async function listTenants(): Promise<TenantRow[]> {
  const response = await tablesDB.listRows<TenantRow>({
    databaseId,
    tableId: tables.tenants,
    queries: [Query.orderDesc('moveInDate'), Query.limit(100)],
  });
  return response.rows;
}

export async function getTenantByUserId(userId: string): Promise<TenantRow | null> {
  const response = await tablesDB.listRows<TenantRow>({
    databaseId,
    tableId: tables.tenants,
    queries: [Query.equal('userId', userId), Query.orderDesc('moveInDate'), Query.limit(10)],
  });
  const activeTenant = response.rows.find((row) => row.status === 'active');
  return activeTenant ?? response.rows[0] ?? null;
}

export async function createTenant(input: TenantMutationInput): Promise<TenantRow> {
  const created = await tablesDB.createRow<TenantRow>({
    databaseId,
    tableId: tables.tenants,
    rowId: ID.unique(),
    permissions: [],
    data: {
      name: input.name,
      phone: input.phone,
      idNumber: input.idNumber,
      origin: input.origin,
      moveInDate: input.moveInDate,
      moveOutDate: input.moveOutDate,
      dueDay: input.dueDay,
      idScanFileId: input.idScanFileId,
      status: input.status,
      room: input.room,
      userId: input.userId,
      roomNumberSnapshot: input.roomNumberSnapshot,
    },
  });

  if (input.userId) {
    return syncTenantRowPermissions(created.$id, input.userId);
  }
  return created;
}

export async function updateTenant(rowId: string, input: TenantMutationInput): Promise<TenantRow> {
  const updated = await tablesDB.updateRow<TenantRow>({
    databaseId,
    tableId: tables.tenants,
    rowId,
    permissions: input.userId ? undefined : [],
    data: {
      name: input.name,
      phone: input.phone,
      idNumber: input.idNumber,
      origin: input.origin,
      moveInDate: input.moveInDate,
      moveOutDate: input.moveOutDate,
      dueDay: input.dueDay,
      idScanFileId: input.idScanFileId,
      status: input.status,
      room: input.room,
      userId: input.userId,
      roomNumberSnapshot: input.roomNumberSnapshot,
    },
  });

  if (input.userId) {
    return syncTenantRowPermissions(rowId, input.userId);
  }
  return updated;
}

export async function deleteTenant(rowId: string): Promise<void> {
  await tablesDB.deleteRow({
    databaseId,
    tableId: tables.tenants,
    rowId,
  });
}
