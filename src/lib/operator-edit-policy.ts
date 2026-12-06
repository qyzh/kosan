/**
 * Server-side field whitelists for the edits `penjaga_kos` (kos-staff) may make
 * through `/api/operator/*` routes. Appwrite permissions are table/row level,
 * not column level, so kos-staff has no update permission on `rooms` or
 * `payments`; these helpers decide which columns the API-key route may write.
 *
 * Kept free of `@/` imports so `node --test` can load it directly.
 */

export const OPERATOR_ROOM_STATUSES = ['empty', 'occupied', 'maintenance'] as const;
export const OPERATOR_PAYMENT_METHODS = ['transfer', 'cash', 'other'] as const;

/** Room columns kos-staff may change. Everything else (rent, number, type…) is admin-only. */
export const STAFF_ROOM_FIELDS = ['status', 'note'] as const;

/** Payment columns kos-staff may change. `amount`, `tenant`, `period`, `dueDate` are admin-only. */
export const STAFF_PAYMENT_FIELDS = ['paidDate', 'method', 'note', 'proofFileId'] as const;

export const MAX_OPERATOR_NOTE_LENGTH = 2000;

const FILE_ID_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,35}$/;
const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const ISO_DATETIME_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?(Z|[+-]\d{2}:\d{2})?$/;

export type OperatorRoomStatus = (typeof OPERATOR_ROOM_STATUSES)[number];
export type OperatorPaymentMethod = (typeof OPERATOR_PAYMENT_METHODS)[number];

export interface StaffRoomUpdate {
  status?: OperatorRoomStatus;
  note?: string | null;
}

export interface StaffPaymentUpdate {
  paidDate?: string | null;
  method?: OperatorPaymentMethod | null;
  note?: string | null;
  proofFileId?: string | null;
}

export type PolicyResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: 400 | 403; error: string; field?: string };

function asRecord(body: unknown): Record<string, unknown> | null {
  return typeof body === 'object' && body !== null && !Array.isArray(body)
    ? (body as Record<string, unknown>)
    : null;
}

function rejectForbiddenKeys(
  raw: Record<string, unknown>,
  allowed: readonly string[],
  what: string
): { ok: false; status: 403; error: string; field: string } | null {
  for (const key of Object.keys(raw)) {
    if (!allowed.includes(key)) {
      return {
        ok: false,
        status: 403,
        error: `Penjaga kos cannot change ${what} field "${key}". Only ${allowed.join(', ')} may be updated.`,
        field: key,
      };
    }
  }
  return null;
}

function parseNote(value: unknown): { ok: true; value: string | null } | { ok: false } {
  if (value === null) return { ok: true, value: null };
  if (typeof value !== 'string') return { ok: false };
  const trimmed = value.trim();
  if (trimmed.length > MAX_OPERATOR_NOTE_LENGTH) return { ok: false };
  return { ok: true, value: trimmed === '' ? null : trimmed };
}

function isValidCalendarDate(value: string): boolean {
  const datePart = value.slice(0, 10);
  const parsed = new Date(`${datePart}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === datePart;
}

/**
 * Whitelists a kos-staff room edit: only `status` and `note`. Any other key
 * (for example `pricePerMonth`) is rejected with 403 rather than ignored, so a
 * tampered request fails loudly instead of silently half-applying.
 */
export function sanitizeStaffRoomUpdate(body: unknown): PolicyResult<StaffRoomUpdate> {
  const raw = asRecord(body);
  if (!raw) return { ok: false, status: 400, error: 'Invalid request body.' };

  const forbidden = rejectForbiddenKeys(raw, STAFF_ROOM_FIELDS, 'room');
  if (forbidden) return forbidden;

  const data: StaffRoomUpdate = {};

  if ('status' in raw) {
    const status = raw.status;
    if (
      typeof status !== 'string' ||
      !OPERATOR_ROOM_STATUSES.includes(status as OperatorRoomStatus)
    ) {
      return { ok: false, status: 400, error: 'Invalid room status.', field: 'status' };
    }
    data.status = status as OperatorRoomStatus;
  }

  if ('note' in raw) {
    const note = parseNote(raw.note);
    if (!note.ok) {
      return {
        ok: false,
        status: 400,
        error: `Note must be text of at most ${MAX_OPERATOR_NOTE_LENGTH} characters.`,
        field: 'note',
      };
    }
    data.note = note.value;
  }

  if (Object.keys(data).length === 0) {
    return { ok: false, status: 400, error: 'Nothing to update. Send status and/or note.' };
  }

  return { ok: true, data };
}

/**
 * Whitelists a kos-staff settlement edit on a bill: `paidDate`, `method`,
 * `note`, and attaching a transfer proof (`proofFileId`). Staff may replace a
 * proof with a newly uploaded file but may not detach an existing one (that,
 * like deleting the file, stays admin-only). Billing fields are rejected.
 */
export function sanitizeStaffPaymentUpdate(
  body: unknown,
  current: { proofFileId?: string | null }
): PolicyResult<StaffPaymentUpdate> {
  const raw = asRecord(body);
  if (!raw) return { ok: false, status: 400, error: 'Invalid request body.' };

  const forbidden = rejectForbiddenKeys(raw, STAFF_PAYMENT_FIELDS, 'bill');
  if (forbidden) return forbidden;

  const data: StaffPaymentUpdate = {};

  if ('paidDate' in raw) {
    const paidDate = raw.paidDate;
    if (paidDate === null || paidDate === '') {
      data.paidDate = null;
    } else if (
      typeof paidDate === 'string' &&
      (DATE_ONLY_REGEX.test(paidDate) || ISO_DATETIME_REGEX.test(paidDate)) &&
      isValidCalendarDate(paidDate)
    ) {
      data.paidDate = paidDate;
    } else {
      return { ok: false, status: 400, error: 'Invalid paid date.', field: 'paidDate' };
    }
  }

  if ('method' in raw) {
    const method = raw.method;
    if (method === null || method === '') {
      data.method = null;
    } else if (
      typeof method === 'string' &&
      OPERATOR_PAYMENT_METHODS.includes(method as OperatorPaymentMethod)
    ) {
      data.method = method as OperatorPaymentMethod;
    } else {
      return { ok: false, status: 400, error: 'Invalid payment method.', field: 'method' };
    }
  }

  if ('note' in raw) {
    const note = parseNote(raw.note);
    if (!note.ok) {
      return {
        ok: false,
        status: 400,
        error: `Note must be text of at most ${MAX_OPERATOR_NOTE_LENGTH} characters.`,
        field: 'note',
      };
    }
    data.note = note.value;
  }

  if ('proofFileId' in raw) {
    const proofFileId = raw.proofFileId;
    const existing = current.proofFileId ?? null;
    if (proofFileId === null || proofFileId === '') {
      if (existing) {
        return {
          ok: false,
          status: 403,
          error: 'Only an admin can remove a transfer proof.',
          field: 'proofFileId',
        };
      }
      // Already empty: nothing to change.
    } else if (typeof proofFileId === 'string' && FILE_ID_REGEX.test(proofFileId)) {
      if (proofFileId !== existing) data.proofFileId = proofFileId;
    } else {
      return { ok: false, status: 400, error: 'Invalid transfer proof file id.', field: 'proofFileId' };
    }
  }

  return { ok: true, data };
}
