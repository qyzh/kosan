import { AppwriteException, ID, Permission, Query, Role } from 'appwrite';
import { account, APPWRITE_CONFIG, tablesDB } from '@/lib/appwrite';
import { postWithAppwriteJwt } from '@/lib/api/jwt-fetch';
import { deleteKosFile } from '@/lib/api/storage';
import { isTicketChatUnavailableError } from '@/lib/errors';
import type {
  TicketCategory,
  TicketCreateInput,
  TicketMessageRow,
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
  /** One of the resident's own bills; the server checks ownership. */
  paymentId?: string | null;
}

export async function createPortalTicket(input: PortalTicketCreateInput): Promise<TicketRow> {
  const { ticket } = await postWithAppwriteJwt<{ ticket: TicketRow }>(
    '/api/portal/tickets',
    input
  );
  return ticket;
}

export interface TicketMessageInput {
  body?: string;
  attachmentFileId?: string | null;
  isInternal?: boolean;
}

export async function sendPortalTicketMessage(
  ticketId: string,
  input: TicketMessageInput
): Promise<TicketMessageRow> {
  const { message } = await postWithAppwriteJwt<{ message: TicketMessageRow }>(
    `/api/portal/tickets/${encodeURIComponent(ticketId)}/messages`,
    input
  );
  return message;
}

export async function sendOperatorTicketMessage(
  ticketId: string,
  input: TicketMessageInput
): Promise<TicketMessageRow> {
  const { message } = await postWithAppwriteJwt<{ message: TicketMessageRow }>(
    `/api/operator/tickets/${encodeURIComponent(ticketId)}/messages`,
    input
  );
  return message;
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

export async function getTicketById(rowId: string): Promise<TicketRow> {
  return tablesDB.getRow<TicketRow>({
    databaseId,
    tableId: tables.tickets,
    rowId,
  });
}

export async function listTicketMessages(ticketId: string): Promise<TicketMessageRow[]> {
  try {
    const response = await tablesDB.listRows<TicketMessageRow>({
      databaseId,
      tableId: tables.ticketMessages,
      queries: [
        Query.equal('ticketId', ticketId),
        Query.orderAsc('$createdAt'),
        Query.limit(200),
      ],
    });
    return response.rows;
  } catch (error) {
    // The table is added by `npm run setup`. A resident whose role cannot read
    // ticket_messages rows gets 401 user_unauthorized here; treat that like a
    // missing chat instead of triggering the global "Permission denied" toast.
    // Real session failures are still rethrown.
    if (isTicketChatUnavailableError(error)) {
      return [];
    }
    throw error;
  }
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
    // Only sent with a bill, so tickets still save before setup adds the columns.
    ...(input.paymentId
      ? {
          paymentId: input.paymentId,
          paymentPeriodSnapshot: input.paymentPeriodSnapshot ?? null,
        }
      : {}),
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
      // `undefined` keeps the current link; `null` clears it.
      ...(input.bill !== undefined
        ? {
            paymentId: input.bill?.paymentId ?? null,
            paymentPeriodSnapshot: input.bill?.paymentPeriodSnapshot ?? null,
          }
        : {}),
    },
  });
}

/**
 * Tickets that point at one bill. Before `npm run setup` adds `paymentId`
 * the query fails with 400; treat that as "no linked tickets".
 */
export async function listTicketsForPayment(paymentId: string): Promise<TicketRow[]> {
  try {
    const response = await tablesDB.listRows<TicketRow>({
      databaseId,
      tableId: tables.tickets,
      queries: [
        Query.equal('paymentId', paymentId),
        Query.orderDesc('$createdAt'),
        Query.limit(50),
      ],
    });
    return response.rows;
  } catch (error) {
    if (error instanceof AppwriteException && error.code === 400) {
      return [];
    }
    throw error;
  }
}

async function listAllTicketMessagesForCleanup(ticketId: string): Promise<TicketMessageRow[]> {
  const collected: TicketMessageRow[] = [];
  let cursorAfter: string | null = null;

  while (true) {
    const queries = [
      Query.equal('ticketId', ticketId),
      Query.orderAsc('$id'),
      Query.limit(100),
    ];
    if (cursorAfter) {
      queries.push(Query.cursorAfter(cursorAfter));
    }

    try {
      const response = await tablesDB.listRows<TicketMessageRow>({
        databaseId,
        tableId: tables.ticketMessages,
        queries,
      });
      collected.push(...response.rows);
      if (response.rows.length < 100) {
        break;
      }
      cursorAfter = response.rows[response.rows.length - 1]?.$id ?? null;
      if (!cursorAfter) break;
    } catch (error) {
      if (isTicketChatUnavailableError(error)) {
        break;
      }
      throw error;
    }
  }

  return collected;
}

export async function deleteTicket(rowId: string): Promise<void> {
  const fileIds = new Set<string>();
  let messages: TicketMessageRow[] = [];

  try {
    const ticket = await getTicketById(rowId);
    if (ticket.attachmentFileId) {
      fileIds.add(ticket.attachmentFileId);
    }
  } catch {
    // Ignore pre-read errors so ticket deletion is never blocked.
  }

  try {
    messages = await listAllTicketMessagesForCleanup(rowId);
    for (const message of messages) {
      if (message.attachmentFileId) {
        fileIds.add(message.attachmentFileId);
      }
    }
  } catch {
    // Ignore message lookup errors so ticket deletion is never blocked.
  }

  await tablesDB.deleteRow({
    databaseId,
    tableId: tables.tickets,
    rowId,
  });

  // Best-effort cleanup of child chat rows and all attached kos-files objects.
  // Permission or already-deleted errors are swallowed cleanly.
  await Promise.allSettled([
    ...messages.map((message) =>
      tablesDB
        .deleteRow({
          databaseId,
          tableId: tables.ticketMessages,
          rowId: message.$id,
        })
        .catch(() => undefined)
    ),
    ...Array.from(fileIds).map((fileId) => deleteKosFile(fileId).catch(() => undefined)),
  ]);
}
