import { AppwriteException, ID, Query } from 'appwrite';
import { APPWRITE_CONFIG, tablesDB } from '@/lib/appwrite';
import {
  extractAddonId,
  extractRoomId,
  type RoomAddonMutationInput,
  type RoomAddonRow,
  type RoomAddonUpdateInput,
} from '@/lib/types';

const { databaseId, tables } = APPWRITE_CONFIG;

export function buildRoomAddonPairKey(roomId: string, addonId: string): string {
  return `${roomId}:${addonId}`;
}

export async function listRoomAddons(): Promise<RoomAddonRow[]> {
  const response = await tablesDB.listRows<RoomAddonRow>({
    databaseId,
    tableId: tables.roomAddons,
    queries: [Query.limit(500)],
  });
  return response.rows;
}

export async function createRoomAddon(input: RoomAddonMutationInput): Promise<RoomAddonRow> {
  const existing = await listRoomAddons();
  const duplicate = existing.find(
    (row) =>
      extractRoomId(row.room) === input.room && extractAddonId(row.addon) === input.addon
  );
  if (duplicate) {
    throw new Error('This add-on is already assigned to the selected room.');
  }

  try {
    return await tablesDB.createRow<RoomAddonRow>({
      databaseId,
      tableId: tables.roomAddons,
      rowId: ID.unique(),
      data: {
        room: input.room,
        addon: input.addon,
        pairKey: buildRoomAddonPairKey(input.room, input.addon),
        isActive: input.isActive,
        customPricePerMonth: input.customPricePerMonth,
        notes: input.notes,
      },
    });
  } catch (error) {
    if (error instanceof AppwriteException && error.code === 409) {
      throw new Error('This add-on is already assigned to the selected room.');
    }
    throw error;
  }
}

export async function updateRoomAddon(
  rowId: string,
  input: RoomAddonUpdateInput
): Promise<RoomAddonRow> {
  return tablesDB.updateRow<RoomAddonRow>({
    databaseId,
    tableId: tables.roomAddons,
    rowId,
    data: {
      isActive: input.isActive,
      customPricePerMonth: input.customPricePerMonth,
      notes: input.notes,
    },
  });
}

export async function deleteRoomAddon(rowId: string): Promise<void> {
  await tablesDB.deleteRow({
    databaseId,
    tableId: tables.roomAddons,
    rowId,
  });
}
