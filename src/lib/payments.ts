import {
  computeRoomMonthlyPricing,
  groupRoomAddonsByRoomId,
  type RoomMonthlyPricing,
} from './pricing';
import {
  extractRoomId,
  extractTenantId,
  type AddonRow,
  type PaymentDerivedStatus,
  type PaymentRow,
  type RoomAddonRow,
  type RoomRow,
  type TenantRow,
} from './types';

const WIB_TIME_ZONE = 'Asia/Jakarta';
const PERIOD_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

/**
 * Formats a `YYYY-MM` billing period in Asia/Jakarta (WIB).
 */
export function getCurrentWibPeriod(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: WIB_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(now);

  const year = parts.find((part) => part.type === 'year')?.value;
  const month = parts.find((part) => part.type === 'month')?.value;
  if (!year || !month) {
    return now.toISOString().slice(0, 7);
  }
  return `${year}-${month}`;
}

/**
 * Formats today's `YYYY-MM-DD` calendar date in Asia/Jakarta (WIB).
 */
export function getTodayWibDateString(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: WIB_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);

  const year = parts.find((part) => part.type === 'year')?.value;
  const month = parts.find((part) => part.type === 'month')?.value;
  const day = parts.find((part) => part.type === 'day')?.value;
  if (!year || !month || !day) {
    return now.toISOString().slice(0, 10);
  }
  return `${year}-${month}-${day}`;
}

/**
 * Computes the `YYYY-MM-DD` due date for a billing period and tenant `dueDay`,
 * clamping to the last calendar day of shorter months (e.g. Feb).
 */
export function computeDueDateForPeriod(period: string, dueDay = 5): string {
  if (!PERIOD_REGEX.test(period)) {
    return `${getCurrentWibPeriod()}-05`;
  }
  const [yearStr, monthStr] = period.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const parsedDay = Number.isFinite(dueDay) ? Math.trunc(dueDay) : 5;
  const clampedDay = Math.min(Math.max(1, parsedDay), daysInMonth);
  return `${period}-${String(clampedDay).padStart(2, '0')}`;
}

/**
 * Payment status is derived strictly from `dueDate` vs `paidDate` (never stored as free text).
 */
export function derivePaymentStatus(
  payment: Pick<PaymentRow, 'dueDate' | 'paidDate'>,
  todayDateStr: string = getTodayWibDateString()
): PaymentDerivedStatus {
  if (typeof payment.paidDate === 'string' && payment.paidDate.trim() !== '') {
    return 'paid';
  }
  const dueDatePart = payment.dueDate.slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(dueDatePart) && dueDatePart < todayDateStr) {
    return 'overdue';
  }
  return 'unpaid';
}

/**
 * Returns whole calendar days past due when unpaid and overdue, otherwise 0.
 */
export function getDaysOverdue(
  payment: Pick<PaymentRow, 'dueDate' | 'paidDate'>,
  todayDateStr: string = getTodayWibDateString()
): number {
  if (derivePaymentStatus(payment, todayDateStr) !== 'overdue') {
    return 0;
  }
  const dueDatePart = payment.dueDate.slice(0, 10);
  const dueMs = Date.parse(`${dueDatePart}T00:00:00Z`);
  const todayMs = Date.parse(`${todayDateStr}T00:00:00Z`);
  if (Number.isNaN(dueMs) || Number.isNaN(todayMs)) {
    return 0;
  }
  return Math.max(0, Math.round((todayMs - dueMs) / (24 * 60 * 60 * 1000)));
}

export interface PaymentSummaryMetrics {
  totalCount: number;
  totalBilled: number;
  collectedAmount: number;
  paidCount: number;
  outstandingAmount: number;
  unpaidCount: number;
  overdueAmount: number;
  overdueCount: number;
  collectionRatePct: number;
}

export function summarizePayments(
  payments: PaymentRow[],
  todayDateStr: string = getTodayWibDateString()
): PaymentSummaryMetrics {
  let totalBilled = 0;
  let collectedAmount = 0;
  let paidCount = 0;
  let outstandingAmount = 0;
  let unpaidCount = 0;
  let overdueAmount = 0;
  let overdueCount = 0;

  for (const payment of payments) {
    const amount = Number(payment.amount ?? 0);
    totalBilled += amount;
    const status = derivePaymentStatus(payment, todayDateStr);
    if (status === 'paid') {
      collectedAmount += amount;
      paidCount += 1;
    } else {
      outstandingAmount += amount;
      if (status === 'overdue') {
        overdueAmount += amount;
        overdueCount += 1;
      } else {
        unpaidCount += 1;
      }
    }
  }

  const collectionRatePct =
    totalBilled > 0 ? Math.round((collectedAmount / totalBilled) * 100) : 0;

  return {
    totalCount: payments.length,
    totalBilled,
    collectedAmount,
    paidCount,
    outstandingAmount,
    unpaidCount,
    overdueAmount,
    overdueCount,
    collectionRatePct,
  };
}

/**
 * Formats an audit note describing the room base rate + active add-ons captured in the snapshot.
 */
export function formatBillSnapshotNote(
  period: string,
  room: Pick<RoomRow, '$id' | 'number'>,
  pricing: RoomMonthlyPricing
): string {
  const roomLabel = room.number ? `Room ${room.number}` : `Room ${room.$id}`;
  if (pricing.activeAddons.length === 0) {
    return `Billed ${period}: ${roomLabel} base ${pricing.basePrice}`;
  }
  const addonSummary = pricing.activeAddons
    .map((item) => `${item.name}:${item.unitPrice}`)
    .join(', ');
  return `Billed ${period}: ${roomLabel} base ${pricing.basePrice} + add-ons (${addonSummary})`;
}

export interface MonthlyBillCandidate {
  tenant: TenantRow;
  room: RoomRow;
  pricing: RoomMonthlyPricing;
  dueDate: string;
  note: string;
}

export interface MonthlyBillsPlan {
  period: string;
  candidates: MonthlyBillCandidate[];
  skippedAlreadyBilled: TenantRow[];
  skippedMissingRoom: TenantRow[];
}

/**
 * Computes an idempotent monthly billing preview for all active tenants in `period`.
 * Tenants with an existing payment row for `period` or without a valid assigned room are excluded.
 */
export function buildMonthlyBillsPlan(params: {
  period: string;
  tenants: TenantRow[];
  rooms: RoomRow[];
  addons: AddonRow[];
  roomAddons: RoomAddonRow[];
  existingPayments: PaymentRow[];
}): MonthlyBillsPlan {
  const { period, tenants, rooms, addons, roomAddons, existingPayments } = params;

  const roomsById = new Map(rooms.map((room) => [room.$id, room]));
  const addonsById = new Map(addons.map((addon) => [addon.$id, addon]));
  const roomAddonsByRoomId = groupRoomAddonsByRoomId(roomAddons);

  const billedTenantIds = new Set<string>();
  for (const payment of existingPayments) {
    if (payment.period !== period) continue;
    const tenantId = extractTenantId(payment.tenant);
    if (tenantId) {
      billedTenantIds.add(tenantId);
    }
  }

  const candidates: MonthlyBillCandidate[] = [];
  const skippedAlreadyBilled: TenantRow[] = [];
  const skippedMissingRoom: TenantRow[] = [];

  for (const tenant of tenants) {
    if (tenant.status !== 'active') continue;

    if (billedTenantIds.has(tenant.$id)) {
      skippedAlreadyBilled.push(tenant);
      continue;
    }

    const roomId = extractRoomId(tenant.room);
    const expandedRoom =
      tenant.room && typeof tenant.room === 'object' && 'pricePerMonth' in tenant.room
        ? tenant.room
        : null;
    const room = (roomId ? roomsById.get(roomId) : null) ?? expandedRoom;

    if (!room) {
      skippedMissingRoom.push(tenant);
      continue;
    }

    const pricing = computeRoomMonthlyPricing(
      room,
      roomAddonsByRoomId.get(room.$id) ?? [],
      addonsById
    );
    const dueDate = computeDueDateForPeriod(period, tenant.dueDay);

    candidates.push({
      tenant,
      room,
      pricing,
      dueDate,
      note: formatBillSnapshotNote(period, room, pricing),
    });
  }

  candidates.sort((a, b) => a.room.number.localeCompare(b.room.number));

  return {
    period,
    candidates,
    skippedAlreadyBilled,
    skippedMissingRoom,
  };
}
