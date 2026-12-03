import { AppwriteException, ID, Permission, Query, Role } from 'appwrite';
import { account, APPWRITE_CONFIG, tablesDB } from '@/lib/appwrite';
import { postWithAppwriteJwt } from '@/lib/api/jwt-fetch';
import type {
  TicketCategory,
  TicketCreateInput,
  TicketPriority,
  TicketRow,
  TicketUpdateInput,
} from '@/lib/types';

export interface PortalTicketCreateInput {
  category: TicketCategory;
  title: string;
  description: string;
  priority: TicketPriority;
  attachmentFileId?: string | null;
}

export async function createPortalTicket(input: PortalTicketCreateInput): Promise<TicketRow> {
  const { ticket } = await postWithAppwriteJwt<{ ticket: TicketRow }>(
    '/api/portal/tickets',
    input
  );
  return ticket;
}

const { databaseId, tables } = APPWRITE_CONFIG;

async function syncTicketResidentPermission(rowId: string, reporterUserId: string): Promise<void> {
  await postWithAppwriteJwt('/api/operator/tickets/permissions', { rowId, reporterUserId });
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
  let isSelfReporter = false;
  try {
    const me = await account.get();
    isSelfReporter = me.$id === input.reporterUserId;
  } catch {
    isSelfReporter = false;
  }

  const permissions = isSelfReporter ? [Permission.read(Role.user(input.reporterUserId))] : [];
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

  let created: TicketRow;
  try {
    created = await tablesDB.createRow<TicketRow>({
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
      created = await tablesDB.createRow<TicketRow>({
        databaseId,
        tableId: tables.tickets,
        rowId: ID.unique(),
        permissions,
        data: {
          ...baseData,
          room: null,
        },
      });
    } else {
      throw error;
    }
  }

  if (!isSelfReporter && input.reporterUserId) {
    await syncTicketResidentPermission(created.$id, input.reporterUserId).catch(() => undefined);
  }

  return created;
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
