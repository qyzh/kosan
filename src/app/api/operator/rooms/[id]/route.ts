import { NextResponse } from 'next/server';
import { createServerAdminClients, requireOperatorRequest } from '@/lib/server/appwrite-admin';
import { operatorRouteErrorResponse } from '@/lib/server/operator-route-errors';
import { sanitizeStaffRoomUpdate } from '@/lib/operator-edit-policy';
import type { RoomRow } from '@/lib/types';

interface RouteContext {
  params: Promise<{ id: string }>;
}

const VALID_ROW_ID = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,35}$/;

/**
 * Operational room edit for kos-admin / kos-staff: writes only `status` and
 * `note` with the server API key. kos-staff has no table-level update on
 * `rooms`, so this route is the only way staff can change a room, and base
 * rent or other room specs can never be changed through it.
 */
export async function PATCH(request: Request, { params }: RouteContext) {
  const auth = await requireOperatorRequest(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const { config } = auth;

  const { id } = await params;
  const rowId = typeof id === 'string' ? id.trim() : '';
  if (!VALID_ROW_ID.test(rowId)) {
    return NextResponse.json({ error: 'A valid room id is required.' }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const policy = sanitizeStaffRoomUpdate(body);
  if (!policy.ok) {
    return NextResponse.json(
      { error: policy.error, field: policy.field },
      { status: policy.status }
    );
  }

  const { tablesDB } = createServerAdminClients(config);
  try {
    const row = await tablesDB.updateRow<RoomRow>({
      databaseId: config.databaseId,
      tableId: config.roomsTableId,
      rowId,
      data: policy.data,
    });
    return NextResponse.json({ row });
  } catch (error) {
    return operatorRouteErrorResponse(error, 'Room not found.', 'Failed to update room.');
  }
}
