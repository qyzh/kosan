/**
 * Pure billing, pricing snapshot, date, and idempotency helpers for monthly-billing.
 * Kept free of SDK side effects so it can be unit-tested with node:test.
 */

const PERIOD_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

/**
 * Extracts a row `$id` from an Appwrite TablesDB relationship field,
 * which may serialize as a string ID or an expanded row object.
 */
export function extractRelationshipId(value) {
  if (!value) return null;
  if (typeof value === 'string') return value;
  if (typeof value === 'object' && typeof value.$id === 'string') {
    return value.$id;
  }
  return null;
}

/**
 * Formats the current YYYY-MM billing period in the configured IANA timezone.
 */
export function getPeriodInTimezone(timeZone = 'Asia/Jakarta', now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(now);

  const year = parts.find((part) => part.type === 'year')?.value;
  const month = parts.find((part) => part.type === 'month')?.value;
  if (!year || !month) {
    throw new Error(`Unable to resolve billing period in timezone "${timeZone}"`);
  }
  return `${year}-${month}`;
}

/**
 * Validates a YYYY-MM billing period string.
 */
export function assertValidPeriod(period) {
  if (typeof period !== 'string' || !PERIOD_REGEX.test(period)) {
    throw new Error(`Invalid billing period "${period}". Expected YYYY-MM.`);
  }
  return period;
}

/**
 * Computes the YYYY-MM-DD due date for a billing period and tenant dueDay (clamped to valid month days).
 */
export function computeDueDateForPeriod(period, dueDay = 5) {
  assertValidPeriod(period);
  const [yearStr, monthStr] = period.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const parsedDay = Number.isFinite(Number(dueDay)) ? Math.trunc(Number(dueDay)) : 5;
  const clampedDay = Math.min(Math.max(1, parsedDay), daysInMonth);
  return `${period}-${String(clampedDay).padStart(2, '0')}`;
}

/**
 * Resolves the effective monthly price for a room_addons row,
 * honoring customPricePerMonth before falling back to the catalog addon pricePerMonth.
 */
export function getEffectiveAddonPrice(assignment, addonsById) {
  if (assignment.customPricePerMonth != null) {
    return Number(assignment.customPricePerMonth);
  }
  const expanded =
    assignment.addon &&
    typeof assignment.addon === 'object' &&
    'pricePerMonth' in assignment.addon
      ? assignment.addon
      : null;
  if (expanded) {
    return Number(expanded.pricePerMonth ?? 0);
  }
  const addonId = extractRelationshipId(assignment.addon);
  const catalogAddon = addonId ? addonsById?.get(addonId) : null;
  return Number(catalogAddon?.pricePerMonth ?? 0);
}

/**
 * Computes a room's monthly pricing snapshot (`room.pricePerMonth + active add-ons`).
 * Mirrors `src/lib/pricing.ts` (`computeRoomMonthlyPricing`).
 */
export function computeRoomMonthlyPricing(room, roomAddonsForRoom, addonsById) {
  const basePrice = Number(room.pricePerMonth ?? 0);
  const activeAddons = [];

  for (const assignment of roomAddonsForRoom) {
    const addonId = extractRelationshipId(assignment.addon) ?? assignment.$id;
    const expandedAddon =
      assignment.addon &&
      typeof assignment.addon === 'object' &&
      'pricePerMonth' in assignment.addon
        ? assignment.addon
        : null;
    const addon = expandedAddon ?? (addonId ? addonsById?.get(addonId) ?? null : null);

    const isAssignmentActive = assignment.isActive !== false;
    const isCatalogActive = addon ? addon.isActive !== false : true;
    if (!isAssignmentActive || !isCatalogActive) {
      continue;
    }

    const unitPrice = getEffectiveAddonPrice(assignment, addonsById);
    activeAddons.push({
      assignmentId: assignment.$id,
      addonId,
      name: addon?.name ?? addonId,
      unitPrice,
      isCustomPrice: assignment.customPricePerMonth != null,
    });
  }

  const addonsTotal = activeAddons.reduce((sum, item) => sum + item.unitPrice, 0);
  return {
    basePrice,
    addonsTotal,
    totalMonthlyPrice: basePrice + addonsTotal,
    activeAddons,
  };
}

/**
 * Groups room_addons rows by their room $id.
 */
export function groupRoomAddonsByRoomId(roomAddons) {
  const grouped = new Map();
  for (const row of roomAddons) {
    const roomId = extractRelationshipId(row.room);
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
 * Formats a concise audit note describing the billed room and active add-ons snapshot.
 */
export function formatBillNote(period, room, pricing) {
  const roomLabel = room.number ? `Room ${room.number}` : `Room ${room.$id}`;
  if (pricing.activeAddons.length === 0) {
    return `Auto-billed ${period}: ${roomLabel} base ${pricing.basePrice}`;
  }
  const addonSummary = pricing.activeAddons
    .map((item) => `${item.name}:${item.unitPrice}`)
    .join(', ');
  return `Auto-billed ${period}: ${roomLabel} base ${pricing.basePrice} + add-ons (${addonSummary})`;
}

/**
 * Builds an idempotent monthly billing plan for all active tenants.
 * Tenants with an existing `payments` row for `period` are skipped.
 */
export function buildMonthlyBillsPlan({
  period,
  activeTenants,
  rooms,
  addons,
  roomAddons,
  existingPayments,
}) {
  assertValidPeriod(period);

  const roomsById = new Map(rooms.map((room) => [room.$id, room]));
  const addonsById = new Map(addons.map((addon) => [addon.$id, addon]));
  const roomAddonsByRoomId = groupRoomAddonsByRoomId(roomAddons);

  const billedTenantIds = new Set();
  for (const payment of existingPayments) {
    if (payment.period !== period) continue;
    const tenantId = extractRelationshipId(payment.tenant);
    if (tenantId) {
      billedTenantIds.add(tenantId);
    }
  }

  const toCreate = [];
  const skipped = [];

  for (const tenant of activeTenants) {
    if (tenant.status !== 'active') {
      skipped.push({
        tenantId: tenant.$id,
        tenantName: tenant.name ?? null,
        reason: 'inactive_tenant',
      });
      continue;
    }

    if (billedTenantIds.has(tenant.$id)) {
      skipped.push({
        tenantId: tenant.$id,
        tenantName: tenant.name ?? null,
        reason: 'already_billed',
      });
      continue;
    }

    const roomId = extractRelationshipId(tenant.room);
    const expandedRoom =
      tenant.room && typeof tenant.room === 'object' && 'pricePerMonth' in tenant.room
        ? tenant.room
        : null;
    const room = (roomId ? roomsById.get(roomId) : null) ?? expandedRoom;

    if (!room || room.pricePerMonth == null) {
      skipped.push({
        tenantId: tenant.$id,
        tenantName: tenant.name ?? null,
        roomId,
        reason: 'missing_room',
      });
      continue;
    }

    const roomAddonsForRoom = roomAddonsByRoomId.get(room.$id) ?? [];
    const pricing = computeRoomMonthlyPricing(room, roomAddonsForRoom, addonsById);
    const dueDate = computeDueDateForPeriod(period, tenant.dueDay);

    toCreate.push({
      tenantId: tenant.$id,
      tenantName: tenant.name ?? null,
      roomId: room.$id,
      roomNumber: room.number ?? tenant.roomNumberSnapshot ?? null,
      pricing,
      data: {
        tenant: tenant.$id,
        period,
        amount: pricing.totalMonthlyPrice,
        dueDate,
        note: formatBillNote(period, room, pricing),
      },
    });

    billedTenantIds.add(tenant.$id);
  }

  return {
    period,
    toCreate,
    skipped,
  };
}
