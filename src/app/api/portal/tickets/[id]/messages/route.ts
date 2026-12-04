import { NextResponse } from 'next/server';
import { AppwriteException, ID, Permission, Role, type Models } from 'node-appwrite';
import { createServerAdminClients, requireResidentRequest } from '@/lib/server/appwrite-admin';
import { ticketMessageCreateSchema } from '@/lib/schemas';
import type { TicketMessageRow, TicketRow } from '@/lib/types';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(request: Request, { params }: RouteContext) {
  const auth = await requireResidentRequest(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const { config, userId, tenant } = auth;
  const { id } = await params;
  const rowId = typeof id === 'string' ? id.trim() : '';

  if (!rowId) {
    return NextResponse.json({ error: 'Ticket id is required.' }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const raw = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
  const parsed = ticketMessageCreateSchema.safeParse({
    body: raw.body ?? '',
    attachmentFileId: raw.attachmentFileId ?? null,
    isInternal: false,
  });
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid reply.' },
      { status: 400 }
    );
  }

  const { tablesDB } = createServerAdminClients(config);

  let ticket: TicketRow & Models.Row;
  try {
    ticket = await tablesDB.getRow<TicketRow & Models.Row>({
      databaseId: config.databaseId,
      tableId: config.ticketsTableId,
      rowId,
    });
  } catch (error) {
    if (error instanceof AppwriteException && error.code === 404) {
      return NextResponse.json({ error: 'Ticket not found.' }, { status: 404 });
    }
    return NextResponse.json({ error: 'Unable to load this ticket.' }, { status: 500 });
  }

  if (ticket.reporterUserId !== userId) {
    return NextResponse.json(
      { error: 'You can only reply to tickets you reported.' },
      { status: 403 }
    );
  }
  if (ticket.status === 'closed') {
    return NextResponse.json(
      { error: 'This ticket is closed. Replies are no longer accepted.' },
      { status: 409 }
    );
  }

  const senderName = (tenant.name || 'Resident').trim().slice(0, 120) || 'Resident';
  const sentAt = new Date().toISOString();

  try {
    const message = await tablesDB.createRow<TicketMessageRow>({
      databaseId: config.databaseId,
      tableId: config.ticketMessagesTableId,
      rowId: ID.unique(),
      permissions: [
        Permission.read(Role.user(userId)),
        Permission.read(Role.team(config.adminTeamId)),
        Permission.read(Role.team(config.staffTeamId)),
      ],
      data: {
        ticketId: rowId,
        senderUserId: userId,
        senderRole: 'tenant',
        senderName,
        body: parsed.data.body,
        attachmentFileId: parsed.data.attachmentFileId,
        isInternal: false,
      },
    });

    // Summary columns may not exist until `npm run setup` is re-run; the chat
    // itself must keep working in the meantime.
    try {
      await tablesDB.updateRow({
        databaseId: config.databaseId,
        tableId: config.ticketsTableId,
        rowId,
        data: { lastMessageAt: sentAt, lastResponderRole: 'tenant' },
      });
    } catch {
      // Ignore schema drift and per-row permission errors on the summary only.
    }

    return NextResponse.json({ message }, { status: 201 });
  } catch (error) {
    if (
      error instanceof AppwriteException &&
      (error.code === 404 ||
        error.code === 400 ||
        error.type === 'general_unauthorized_scope')
    ) {
      return NextResponse.json(
        {
          error:
            'Ticket chat is not provisioned yet. Ask an admin to run npm run setup in Appwrite.',
        },
        { status: 503 }
      );
    }
    return NextResponse.json({ error: 'Failed to send your reply.' }, { status: 500 });
  }
}
