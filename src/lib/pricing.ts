import {
  extractAddonData,
  extractAddonId,
  extractRoomId,
  type AddonRow,
  type RoomAddonRow,
  type RoomRow,
} from './types';

export interface ResolvedRoomAddonItem {
  assignment: RoomAddonRow;
  addon: AddonRow | null;
  addonId: string;
  name: string;
  unitPrice: number;
  isCustomPrice: boolean;
  isAssignmentActive: boolean;
  isCatalogActive: boolean;
  isEffectivelyActive: boolean;
}

export interface RoomMonthlyPricing {
  basePrice: number;
  addonsTotal: number;
  totalMonthlyPrice: number;
  activeAddons: ResolvedRoomAddonItem[];
  allAddons: ResolvedRoomAddonItem[];
}

/**
 * Resolves the effective monthly price for a single room add-on assignment,
 * preferring `customPricePerMonth` when set and falling back to the catalog price.
 */
export function getEffectiveAddonPrice(
  assignment: RoomAddonRow,
  addonsById?: Map<string, AddonRow>
): number {
  if (assignment.customPricePerMonth != null) {
    return assignment.customPricePerMonth;
  }
  const addon = extractAddonData(assignment.addon, addonsById);
  return addon?.pricePerMonth ?? 0;
}

/**
 * Groups `room_addons` rows by their room `$id` for fast lookup across room lists.
 */
export function groupRoomAddonsByRoomId(
  roomAddons: RoomAddonRow[]
): Map<string, RoomAddonRow[]> {
  const grouped = new Map<string, RoomAddonRow[]>();
  for (const row of roomAddons) {
    const roomId = extractRoomId(row.room);
    if (!roomId) continue;
    const list = grouped.get(roomId);
    if (list) {
      list.push(row);
    } else {
      grouped.set(roomId, [row]);
    }
  }
  return grouped;
}

/**
 * Computes a room's effective monthly total (`room.pricePerMonth + active add-ons`).
 * Intended both for live UI display and for snapshotting `payments.amount` at billing time.
 */
export function computeRoomMonthlyPricing(
  room: Pick<RoomRow, '$id' | 'pricePerMonth'>,
  roomAddonsForRoom: RoomAddonRow[],
  addonsById?: Map<string, AddonRow>
): RoomMonthlyPricing {
  const allAddons: ResolvedRoomAddonItem[] = roomAddonsForRoom.map((assignment) => {
    const addon = extractAddonData(assignment.addon, addonsById);
    const addonId = extractAddonId(assignment.addon) ?? addon?.$id ?? assignment.$id;
    const isAssignmentActive = assignment.isActive !== false;
    const isCatalogActive = addon ? addon.isActive !== false : true;
    const isEffectivelyActive = isAssignmentActive && isCatalogActive;
    const isCustomPrice = assignment.customPricePerMonth != null;
    const unitPrice = getEffectiveAddonPrice(assignment, addonsById);

    return {
      assignment,
      addon,
      addonId,
      name: addon?.name ?? addonId,
      unitPrice,
      isCustomPrice,
      isAssignmentActive,
      isCatalogActive,
      isEffectivelyActive,
    };
  });

  const activeAddons = allAddons.filter((item) => item.isEffectivelyActive);
  const addonsTotal = activeAddons.reduce((sum, item) => sum + item.unitPrice, 0);

  return {
    basePrice: room.pricePerMonth,
    addonsTotal,
    totalMonthlyPrice: room.pricePerMonth + addonsTotal,
    activeAddons,
    allAddons,
  };
}
