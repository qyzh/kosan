import { ID, Permission, Query, Role } from 'appwrite';
import { APPWRITE_CONFIG, tablesDB } from '@/lib/appwrite';
import type { TenantMutationInput, TenantRow } from '@/lib/types';

const { adminTeamId, staffTeamId, databaseId, tables } = APPWRITE_CONFIG;

function buildTenantRowPermissions(userId: string | null): string[] {
  const permissions = [
    Permission.read(Role.team(adminTeamId)),
    Permission.update(Role.team(adminTeamId)),
    Permission.delete(Role.team(adminTeamId)),
    Permission.read(Role.team(staffTeamId)),
  ];

  if (userId) {
    permissions.push(Permission.read(Role.user(userId)));
  }

  return permissions;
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
  return tablesDB.createRow<TenantRow>({
    databaseId,
    tableId: tables.tenants,
    rowId: ID.unique(),
    permissions: buildTenantRowPermissions(input.userId),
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
}

export async function updateTenant(rowId: string, input: TenantMutationInput): Promise<TenantRow> {
  return tablesDB.updateRow<TenantRow>({
    databaseId,
    tableId: tables.tenants,
    rowId,
    permissions: buildTenantRowPermissions(input.userId),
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
}

export async function deleteTenant(rowId: string): Promise<void> {
  await tablesDB.deleteRow({
    databaseId,
    tableId: tables.tenants,
    rowId,
  });
}
