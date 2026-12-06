import { ID, Query } from 'appwrite';
import { APPWRITE_CONFIG, tablesDB } from '@/lib/appwrite';
import { patchWithAppwriteJwt } from '@/lib/api/jwt-fetch';
import type { RoomMutationInput, RoomRow } from '@/lib/types';

const { databaseId, tables } = APPWRITE_CONFIG;

export async function listRooms(): Promise<RoomRow[]> {
  const response = await tablesDB.listRows<RoomRow>({
    databaseId,
    tableId: tables.rooms,
    queries: [Query.orderAsc('number'), Query.limit(100)],
  });
  return response.rows;
}

export async function createRoom(input: RoomMutationInput): Promise<RoomRow> {
  return tablesDB.createRow<RoomRow>({
    databaseId,
    tableId: tables.rooms,
    rowId: ID.unique(),
    data: {
      number: input.number,
      floor: input.floor,
      type: input.type,
      pricePerMonth: input.pricePerMonth,
      status: input.status,
      facilities: input.facilities,
      note: input.note,
    },
  });
}

export async function updateRoom(
  rowId: string,
  input: Partial<RoomMutationInput>
): Promise<RoomRow> {
  return tablesDB.updateRow<RoomRow>({
    databaseId,
    tableId: tables.rooms,
    rowId,
    data: {
      ...(input.number !== undefined ? { number: input.number } : {}),
      ...(input.floor !== undefined ? { floor: input.floor } : {}),
      ...(input.type !== undefined ? { type: input.type } : {}),
      ...(input.pricePerMonth !== undefined ? { pricePerMonth: input.pricePerMonth } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.facilities !== undefined ? { facilities: input.facilities } : {}),
      ...(input.note !== undefined ? { note: input.note } : {}),
    },
  });
}

/**
 * Operational room edit (`status`, `note`) through the server route. kos-staff
 * has no table-level update on `rooms`, so staff edits must go through
 * `/api/operator/rooms/[id]`, which rejects any other column.
 */
export async function updateRoomOperational(
  rowId: string,
  input: Pick<Partial<RoomMutationInput>, 'status' | 'note'>
): Promise<RoomRow> {
  const body: Record<string, unknown> = {};
  if (input.status !== undefined) body.status = input.status;
  if (input.note !== undefined) body.note = input.note;
  const { row } = await patchWithAppwriteJwt<{ row: RoomRow }>(
    `/api/operator/rooms/${encodeURIComponent(rowId)}`,
    body
  );
  return row;
}

export async function deleteRoom(rowId: string): Promise<void> {
  await tablesDB.deleteRow({
    databaseId,
    tableId: tables.rooms,
    rowId,
  });
}
