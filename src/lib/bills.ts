/**
 * Pure rules for linking a payment bill to a ticket: request parsing, the
 * resident ownership check, the resident-safe bill summary, and the pinned
 * card state.
 *
 * Kept free of `@/` and value imports so `node --test` can load it directly.
 */
import type {
  BillSummary,
  PaymentMethod,
  PaymentRow,
  TicketBillLink,
} from './types';

const BILL_METHODS: readonly PaymentMethod[] = ['transfer', 'cash', 'other'];

/** Appwrite row IDs: letters, digits, `.`, `-`, `_`; at most 36 chars, no leading special char. */
const ROW_ID_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,35}$/;

export function isValidBillId(value: unknown): value is string {
  return typeof value === 'string' && ROW_ID_REGEX.test(value);
}

/**
 * Reads an optional `paymentId` from a request body. Missing, null or empty
 * means "no bill"; anything else must look like a row ID.
 */
export function parseOptionalBillId(
  value: unknown
): { ok: true; paymentId: string | null } | { ok: false; error: string } {
  if (value === undefined || value === null) return { ok: true, paymentId: null };
  if (typeof value === 'string' && value.trim() === '') return { ok: true, paymentId: null };
  if (typeof value === 'string' && isValidBillId(value.trim())) {
    return { ok: true, paymentId: value.trim() };
  }
  return { ok: false, error: 'Invalid bill reference.' };
}

/** A bill belongs to a tenant only when its `tenant` relationship points at that tenant row. */
export function isBillOwnedByTenant(
  payment: Pick<PaymentRow, 'tenant'> | null | undefined,
  tenantId: string
): boolean {
  if (!payment || !tenantId) return false;
  const tenant = payment.tenant;
  const ownerId =
    typeof tenant === 'string'
      ? tenant
      : tenant && typeof tenant === 'object' && typeof tenant.$id === 'string'
        ? tenant.$id
        : null;
  return ownerId === tenantId;
}

function normalizeMethod(value: unknown): PaymentMethod | null {
  return typeof value === 'string' && (BILL_METHODS as readonly string[]).includes(value)
    ? (value as PaymentMethod)
    : null;
}

/**
 * The only shape of a bill that leaves the server for a resident. Built
 * field by field, so proof file IDs, notes and the tenant link never leak.
 */
export function toBillSummary(payment: PaymentRow): BillSummary {
  return {
    $id: payment.$id,
    period: payment.period,
    amount: Number(payment.amount ?? 0),
    dueDate: payment.dueDate,
    paidDate:
      typeof payment.paidDate === 'string' && payment.paidDate.trim() !== ''
        ? payment.paidDate
        : null,
    method: normalizeMethod(payment.method),
    hasProof: typeof payment.proofFileId === 'string' && payment.proofFileId.trim() !== '',
  };
}

/** Newest period first, then latest due date. */
export function sortBillsNewestFirst<T extends Pick<BillSummary, 'period' | 'dueDate'>>(
  bills: T[]
): T[] {
  return [...bills].sort((a, b) => {
    if (a.period !== b.period) return a.period < b.period ? 1 : -1;
    if (a.dueDate !== b.dueDate) return a.dueDate < b.dueDate ? 1 : -1;
    return 0;
  });
}

export function toTicketBillLink(bill: Pick<BillSummary, '$id' | 'period'>): TicketBillLink {
  return { paymentId: bill.$id, paymentPeriodSnapshot: bill.period };
}

/**
 * What the pinned "Related bill" card shows for a ticket:
 * - `none`: the ticket has no related bill
 * - `loading`: the bill is being fetched
 * - `found`: the live bill
 * - `missing`: the bill was deleted (or is not the resident's); label it from the snapshot
 * - `error`: the bill could not be loaded right now
 */
export type TicketBillCardState =
  | { kind: 'none' }
  | { kind: 'loading' }
  | { kind: 'found'; bill: BillSummary }
  | { kind: 'missing'; label: string }
  | { kind: 'error'; label: string };

export function getTicketBillCardState(params: {
  paymentId: string | null | undefined;
  paymentPeriodSnapshot: string | null | undefined;
  bill: BillSummary | null | undefined;
  isLoading: boolean;
  isError?: boolean;
}): TicketBillCardState {
  if (!params.paymentId) return { kind: 'none' };
  if (params.bill) return { kind: 'found', bill: params.bill };
  if (params.isLoading) return { kind: 'loading' };
  if (params.isError) {
    const period = params.paymentPeriodSnapshot;
    return {
      kind: 'error',
      label: period ? `Could not load the bill for ${period}.` : 'Could not load this bill.',
    };
  }
  return { kind: 'missing', label: missingBillLabel(params.paymentPeriodSnapshot) };
}

export function missingBillLabel(period: string | null | undefined): string {
  return period ? `Bill for ${period} no longer exists` : 'This bill no longer exists';
}

/**
 * Turns a picker change into the ticket update's `bill` field:
 * `undefined` keeps the current link, `null` clears it, a link sets or changes it.
 * A bill that is not in `bills` (unknown or deleted) is never newly linked.
 */
export function resolveBillChange(
  currentPaymentId: string | null | undefined,
  nextPaymentId: string,
  bills: Pick<BillSummary, '$id' | 'period'>[]
): TicketBillLink | null | undefined {
  const current = currentPaymentId || '';
  if (nextPaymentId === current) return undefined;
  if (!nextPaymentId) return null;
  const bill = bills.find((item) => item.$id === nextPaymentId);
  return bill ? toTicketBillLink(bill) : undefined;
}
