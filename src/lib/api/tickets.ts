import { AppwriteException, ID, Permission, Query, Role } from 'appwrite';
import { APPWRITE_CONFIG, tablesDB } from '@/lib/appwrite';
import type { TicketCreateInput, TicketRow, TicketUpdateInput } from '@/lib/types';

const { adminTeamId, staffTeamId, databaseId, tables } = APPWRITE_CONFIG;

function buildTicketRowPermissions(reporterUserId: string): string[] {
  return [
    Permission.read(Role.user(reporterUserId)),
    Permission.read(Role.team(adminTeamId)),
    Permission.update(Role.team(adminTeamId)),
    Permission.delete(Role.team(adminTeamId)),
    Permission.read(Role.team(staffTeamId)),
    Permission.update(Role.team(staffTeamId)),
  ];
}

export async function listTickets(): Promise<TicketRow[]> {
  const response = await tablesDB.listRows<TicketRow>({
    databaseId,
    tableId: tables.tickets,
    queries: [Query.orderDesc('$createdAt'), Query.limit(100)],
  });
  return response.rows;
}

export async function listMyTickets(reporterUserId: string): Promise<TicketRow[]> {
  const response = await tablesDB.listRows<TicketRow>({
    databaseId,
    tableId: tables.tickets,
    queries: [
      Query.equal('reporterUserId', reporterUserId),
      Query.orderDesc('$createdAt'),
      Query.limit(100),
    ],
  });
  return response.rows;
}

export async function createTicket(input: TicketCreateInput): Promise<TicketRow> {
  const permissions = buildTicketRowPermissions(input.reporterUserId);
  const baseData = {
    tenant: input.tenant,
    reporterUserId: input.reporterUserId,
    roomNumberSnapshot: input.roomNumberSnapshot,
    category: input.category,
    title: input.title,
    description: input.description,
    priority: input.priority,
    status: input.status ?? 'open',
    attachmentFileId: input.attachmentFileId ?? null,
    adminNotes: input.adminNotes ?? null,
    resolvedAt: null,
  };

  try {
    return await tablesDB.createRow<TicketRow>({
      databaseId,
      tableId: tables.tickets,
      rowId: ID.unique(),
      permissions,
      data: {
        ...baseData,
        room: input.room,
      },
    });
  } catch (error) {
    // Non-admin tenant sessions cannot read the rooms table; if linking rooms fails
    // with 401/403, fall back to tenant relationship + roomNumberSnapshot.
    if (
      input.room &&
      input.tenant &&
      error instanceof AppwriteException &&
      (error.code === 401 || error.code === 403)
    ) {
      return tablesDB.createRow<TicketRow>({
        databaseId,
        tableId: tables.tickets,
        rowId: ID.unique(),
        permissions,
        data: {
          ...baseData,
          room: null,
        },
      });
    }
    throw error;
  }
}

export async function updateTicket(rowId: string, input: TicketUpdateInput): Promise<TicketRow> {
  return tablesDB.updateRow<TicketRow>({
    databaseId,
    tableId: tables.tickets,
    rowId,
    data: {
      priority: input.priority,
      status: input.status,
      adminNotes: input.adminNotes,
      resolvedAt: input.resolvedAt,
    },
  });
}

export async function deleteTicket(rowId: string): Promise<void> {
  await tablesDB.deleteRow({
    databaseId,
    tableId: tables.tickets,
    rowId,
  });
}
