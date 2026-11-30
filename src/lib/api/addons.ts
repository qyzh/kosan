import { ID, Query } from 'appwrite';
import { APPWRITE_CONFIG, tablesDB } from '@/lib/appwrite';
import type { AddonMutationInput, AddonRow } from '@/lib/types';

const { databaseId, tables } = APPWRITE_CONFIG;

export async function listAddons(): Promise<AddonRow[]> {
  const response = await tablesDB.listRows<AddonRow>({
    databaseId,
    tableId: tables.addons,
    queries: [Query.orderAsc('name'), Query.limit(100)],
  });
  return response.rows;
}

export async function createAddon(input: AddonMutationInput): Promise<AddonRow> {
  return tablesDB.createRow<AddonRow>({
    databaseId,
    tableId: tables.addons,
    rowId: ID.unique(),
    data: {
      name: input.name,
      description: input.description,
      pricePerMonth: input.pricePerMonth,
      isActive: input.isActive,
    },
  });
}

export async function updateAddon(rowId: string, input: AddonMutationInput): Promise<AddonRow> {
  return tablesDB.updateRow<AddonRow>({
    databaseId,
    tableId: tables.addons,
    rowId,
    data: {
      name: input.name,
      description: input.description,
      pricePerMonth: input.pricePerMonth,
      isActive: input.isActive,
    },
  });
}

export async function deleteAddon(rowId: string): Promise<void> {
  await tablesDB.deleteRow({
    databaseId,
    tableId: tables.addons,
    rowId,
  });
}
