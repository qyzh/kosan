/**
 * Pure date, unpaid filtering, H-3 / H-1 matching, and reminder formatting helpers.
 * Kept free of SDK side effects so it can be unit-tested with node:test.
 */

const DATE_ONLY_REGEX = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

const idrFormatter = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
});

export function formatIDR(amount) {
  return idrFormatter.format(Number(amount ?? 0));
}

/**
 * Extracts a row `$id` from an Appwrite TablesDB relationship field.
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
 * Validates a YYYY-MM-DD calendar date string.
 */
export function assertValidDateString(dateStr) {
  if (typeof dateStr !== 'string' || !DATE_ONLY_REGEX.test(dateStr)) {
    throw new Error(`Invalid date "${dateStr}". Expected YYYY-MM-DD.`);
  }
  const [year, month, day] = dateStr.split('-').map(Number);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    throw new Error(`Invalid calendar date "${dateStr}".`);
  }
  return dateStr;
}

/**
 * Returns today's YYYY-MM-DD calendar date in the given IANA timezone.
 */
export function getTodayDateInTimezone(timeZone = 'Asia/Jakarta', now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);

  const year = parts.find((part) => part.type === 'year')?.value;
  const month = parts.find((part) => part.type === 'month')?.value;
  const day = parts.find((part) => part.type === 'day')?.value;
  if (!year || !month || !day) {
    throw new Error(`Unable to resolve date in timezone "${timeZone}"`);
  }
  return `${year}-${month}-${day}`;
}

/**
 * Adds a signed integer number of calendar days to a YYYY-MM-DD string using UTC calendar math.
 */
export function addDaysToDateString(dateStr, days) {
  assertValidDateString(dateStr);
  const [year, month, day] = dateStr.split('-').map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, day + days));
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const d = String(shifted.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Extracts a YYYY-MM-DD date prefix from a date or ISO datetime string.
 */
export function extractDateOnly(value) {
  if (!value || typeof value !== 'string') return null;
  const candidate = value.trim().slice(0, 10);
  if (!DATE_ONLY_REGEX.test(candidate)) return null;
  try {
    return assertValidDateString(candidate);
  } catch {
    return null;
  }
}

/**
 * Payment status is derived strictly from dueDate vs paidDate; unpaid means paidDate is null/empty.
 */
export function isPaymentUnpaid(payment) {
  if (!payment) return false;
  if (payment.paidDate === null || payment.paidDate === undefined) return true;
  if (typeof payment.paidDate === 'string' && payment.paidDate.trim() === '') return true;
  return false;
}

/**
 * Matches due dates falling 3 days from today (H-3) or 1 day from today (H-1).
 */
export function classifyReminderOffset(dueDateStr, todayDateStr) {
  if (!dueDateStr || !todayDateStr) return null;
  const h1Date = addDaysToDateString(todayDateStr, 1);
  const h3Date = addDaysToDateString(todayDateStr, 3);

  if (dueDateStr === h3Date) {
    return { offsetDays: 3, label: 'H-3' };
  }
  if (dueDateStr === h1Date) {
    return { offsetDays: 1, label: 'H-1' };
  }
  return null;
}

/**
 * Formats subject and channel-friendly email/SMS bodies for a due payment reminder.
 */
export function formatReminderMessage(item) {
  const daysText = item.offsetDays === 1 ? 'tomorrow (1 day left)' : `in ${item.offsetDays} days`;
  const amountFormatted = formatIDR(item.amount);
  const roomLabel = item.roomNumber ? `Room ${item.roomNumber}` : 'your room';
  const tenantGreeting = item.tenantName ? `Hi ${item.tenantName},` : 'Hello,';

  const subject = `[Kosan Reminder ${item.reminderType}] Rent bill ${item.period} due ${item.dueDate} (${roomLabel})`;
  const emailText = [
    tenantGreeting,
    '',
    `This is a friendly reminder (${item.reminderType}) that your boarding-house rent bill for period ${item.period} (${roomLabel}) is due ${daysText} on ${item.dueDate}.`,
    `Amount due: ${amountFormatted}`,
    '',
    'Please upload your payment proof or settle with the kosan admin before the due date.',
    'Thank you.',
  ].join('\n');

  const smsText = `Kosan Reminder (${item.reminderType}): Bill ${item.period} for ${roomLabel} (${amountFormatted}) is due on ${item.dueDate} (${daysText}).`;

  return { subject, emailText, smsText };
}

/**
 * Filters unpaid payments whose dueDate is H-3 or H-1 relative to todayDateStr,
 * enriching each match with resolved tenant and room context.
 */
export function findDuePaymentReminders({
  payments,
  tenants = [],
  rooms = [],
  todayDateStr,
}) {
  assertValidDateString(todayDateStr);

  const tenantsById = new Map(tenants.map((tenant) => [tenant.$id, tenant]));
  const roomsById = new Map(rooms.map((room) => [room.$id, room]));

  const matches = [];

  for (const payment of payments) {
    if (!isPaymentUnpaid(payment)) {
      continue;
    }

    const dueDate = extractDateOnly(payment.dueDate);
    if (!dueDate) {
      continue;
    }

    const offset = classifyReminderOffset(dueDate, todayDateStr);
    if (!offset) {
      continue;
    }

    const tenantId = extractRelationshipId(payment.tenant);
    const expandedTenant =
      payment.tenant && typeof payment.tenant === 'object' && 'name' in payment.tenant
        ? payment.tenant
        : null;
    const tenant = (tenantId ? tenantsById.get(tenantId) : null) ?? expandedTenant;

    const roomId = extractRelationshipId(tenant?.room);
    const expandedRoom =
      tenant?.room && typeof tenant.room === 'object' && 'number' in tenant.room
        ? tenant.room
        : null;
    const room = (roomId ? roomsById.get(roomId) : null) ?? expandedRoom;

    const roomNumber = room?.number ?? tenant?.roomNumberSnapshot ?? null;
    const baseItem = {
      paymentId: payment.$id,
      period: payment.period ?? null,
      amount: Number(payment.amount ?? 0),
      dueDate,
      reminderType: offset.label,
      offsetDays: offset.offsetDays,
      tenantId,
      tenantName: tenant?.name ?? null,
      tenantPhone: tenant?.phone ?? null,
      tenantUserId: tenant?.userId ?? null,
      roomId: room?.$id ?? roomId,
      roomNumber,
    };

    const messages = formatReminderMessage(baseItem);
    matches.push({
      ...baseItem,
      ...messages,
    });
  }

  return matches;
}
