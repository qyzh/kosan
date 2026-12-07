import { NextResponse } from 'next/server';
import { AppwriteException, ID, Permission, Role, type Models } from 'node-appwrite';
import { parseOptionalBillId } from '@/lib/bills';
import { createServerAdminClients, requireResidentRequest } from '@/lib/server/appwrite-admin';
import { getResidentBill, residentBillErrorResponse } from '@/lib/server/resident-bills';
import { ticketCreateSchema } from '@/lib/schemas';

export async function POST(request: Request) {
  const auth = await requireResidentRequest(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const { config, userId, tenant } = auth;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const raw = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
  const parsed = ticketCreateSchema.safeParse({
    category: raw.category,
    title: raw.title,
    description: raw.description,
    priority: raw.priority ?? 'medium',
    room: '',
    tenant: tenant.$id,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid ticket details.' },
      { status: 400 }
    );
  }

  const attachmentFileId =
    typeof raw.attachmentFileId === 'string' && raw.attachmentFileId.trim()
      ? raw.attachmentFileId.trim()
      : null;

  const billId = parseOptionalBillId(raw.paymentId);
  if (!billId.ok) {
    return NextResponse.json({ error: billId.error, field: 'paymentId' }, { status: 400 });
  }

  const { tablesDB } = createServerAdminClients(config);

  // Never trust a client-supplied bill: it must be one of this tenant's own.
  let billLink: { paymentId: string; paymentPeriodSnapshot: string } | null = null;
  if (billId.paymentId) {
    try {
      const bill = await getResidentBill(tablesDB, config, tenant.$id, billId.paymentId);
      if (!bill) {
        return NextResponse.json(
          { error: 'That bill is not one of yours.', field: 'paymentId' },
          { status: 400 }
        );
      }
      billLink = { paymentId: bill.$id, paymentPeriodSnapshot: bill.period };
    } catch (error) {
      return residentBillErrorResponse(error, 'Failed to check the selected bill.');
    }
  }

  const rawRoom = tenant.room;
  const roomId =
    typeof rawRoom === 'string'
      ? rawRoom
      : rawRoom && typeof rawRoom === 'object' && typeof rawRoom.$id === 'string'
        ? rawRoom.$id
        : null;

  let roomNumberSnapshot: string | null =
    (rawRoom && typeof rawRoom === 'object' && typeof rawRoom.number === 'string'
      ? rawRoom.number
      : null) ??
    tenant.roomNumberSnapshot ??
    null;

  if (roomId && !roomNumberSnapshot) {
    try {
      const roomRow = await tablesDB.getRow<Models.Row & { number?: string }>({
        databaseId: config.databaseId,
        tableId: config.roomsTableId,
        rowId: roomId,
      });
      roomNumberSnapshot = roomRow.number ?? null;
    } catch {
      // Keep snapshot null if room lookup fails cleanly.
    }
  }

  try {
    const ticket = await tablesDB.createRow({
      databaseId: config.databaseId,
      tableId: config.ticketsTableId,
      rowId: ID.unique(),
      permissions: [Permission.read(Role.user(userId))],
      data: {
        room: roomId,
        tenant: tenant.$id,
        reporterUserId: userId,
        roomNumberSnapshot,
        category: parsed.data.category,
        title: parsed.data.title,
        description: parsed.data.description,
        priority: parsed.data.priority,
        status: 'open',
        attachmentFileId,
        adminNotes: null,
        resolvedAt: null,
        // Only sent with a bill, so tickets still save before setup adds the columns.
        ...(billLink ?? {}),
      },
    });
    return NextResponse.json({ ticket }, { status: 201 });
  } catch (error) {
    if (
      error instanceof AppwriteException &&
      (error.code === 401 || error.code === 403 || error.type === 'general_unauthorized_scope')
    ) {
      return NextResponse.json(
        { error: 'Server API key is missing required scope (rows.write).' },
        { status: 503 }
      );
    }
    return NextResponse.json({ error: 'Failed to submit ticket.' }, { status: 500 });
  }
}
