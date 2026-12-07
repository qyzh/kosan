'use client';

import { ArrowUpRight, Loader2, Paperclip, ReceiptText } from 'lucide-react';
import { getDaysOverdue, derivePaymentStatus, getTodayWibDateString } from '@/lib/payments';
import { getTicketBillCardState, missingBillLabel } from '@/lib/bills';
import {
  formatDate,
  formatIDR,
  formatPeriodLabel,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
} from '@/lib/format';
import type { BillSummary } from '@/lib/types';
import { PaymentStatusBadge } from '@/components/payments/payment-status-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

const NO_BILL = '__no_bill__';

function BillStatus({ bill, today }: { bill: BillSummary; today: string }) {
  return (
    <PaymentStatusBadge
      status={derivePaymentStatus(bill, today)}
      daysOverdue={getDaysOverdue(bill, today)}
    />
  );
}

interface BillPickerProps {
  id: string;
  bills: BillSummary[];
  /** Selected bill ID, or `''` for none. */
  value: string;
  onChange: (paymentId: string) => void;
  disabled?: boolean;
  isLoading?: boolean;
  /** Load error to show under the picker; the form still submits without a bill. */
  error?: string | null;
  /** Shown when the selected ID is not in `bills` (e.g. the bill was deleted). */
  selectedFallbackPeriod?: string | null;
  label?: string;
  hint?: string;
  emptyText?: string;
  fieldError?: string;
}

/**
 * Optional "Related bill" select: period, amount and paid/unpaid status per
 * bill. Always offers "No related bill", so linking a bill stays optional.
 */
export function BillPicker({
  id,
  bills,
  value,
  onChange,
  disabled,
  isLoading,
  error,
  selectedFallbackPeriod,
  label = 'Related bill (optional)',
  hint,
  emptyText = 'No bills on file yet.',
  fieldError,
}: BillPickerProps) {
  const today = getTodayWibDateString();
  const selectedBill = value ? bills.find((bill) => bill.$id === value) ?? null : null;
  const selectedIsListed = !value || Boolean(selectedBill);

  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Select
        value={value || NO_BILL}
        onValueChange={(next) => onChange(next === NO_BILL ? '' : next)}
        disabled={disabled || isLoading}
      >
        <SelectTrigger id={id} aria-invalid={Boolean(fieldError)}>
          {/* Plain one-line text in the trigger so narrow panels truncate cleanly;
              the dropdown keeps the full status badges. */}
          <SelectValue placeholder={isLoading ? 'Loading bills…' : 'No related bill'}>
            {selectedBill
              ? `${formatPeriodLabel(selectedBill.period)} · ${formatIDR(selectedBill.amount)} · ${
                  PAYMENT_STATUS_LABELS[derivePaymentStatus(selectedBill, today)]
                }`
              : undefined}
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NO_BILL}>No related bill</SelectItem>
          {!selectedIsListed ? (
            <SelectItem value={value}>{missingBillLabel(selectedFallbackPeriod)}</SelectItem>
          ) : null}
          {bills.map((bill) => (
            <SelectItem key={bill.$id} value={bill.$id}>
              <span className="flex items-center gap-2 whitespace-nowrap">
                <span className="shrink-0 font-medium">{formatPeriodLabel(bill.period)}</span>
                <span className="shrink-0 font-mono text-muted-foreground">
                  {formatIDR(bill.amount)}
                </span>
                <BillStatus bill={bill} today={today} />
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {isLoading ? (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Loader2 className="size-3 animate-spin" />
          Loading bills…
        </p>
      ) : error ? (
        <p className="text-xs text-destructive">{error}</p>
      ) : bills.length === 0 ? (
        <p className="text-xs text-muted-foreground">{emptyText}</p>
      ) : hint ? (
        <p className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
      {fieldError ? <p className="text-xs text-destructive">{fieldError}</p> : null}
    </div>
  );
}

interface TicketBillCardProps {
  paymentId: string | null | undefined;
  paymentPeriodSnapshot: string | null | undefined;
  bill: BillSummary | null | undefined;
  isLoading: boolean;
  isError?: boolean;
  /** Operators: opens the bill (payment detail). Residents get no action. */
  onOpenBill?: () => void;
}

/**
 * The bill pinned on a ticket, with live status. When the bill was deleted it
 * still names the period from the ticket's snapshot.
 */
export function TicketBillCard({
  paymentId,
  paymentPeriodSnapshot,
  bill,
  isLoading,
  isError,
  onOpenBill,
}: TicketBillCardProps) {
  const state = getTicketBillCardState({
    paymentId,
    paymentPeriodSnapshot,
    bill,
    isLoading,
    isError,
  });
  if (state.kind === 'none') return null;

  const today = getTodayWibDateString();

  return (
    <section
      aria-label="Related bill"
      className="space-y-2 rounded-lg border border-foreground bg-card px-4 py-3"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          <ReceiptText className="size-3.5" />
          Related bill
        </p>
        {state.kind === 'found' && onOpenBill ? (
          <Button type="button" variant="link" size="xs" onClick={onOpenBill}>
            Open bill
            <ArrowUpRight className="size-3.5" />
          </Button>
        ) : null}
      </div>

      {state.kind === 'loading' ? (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Loader2 className="size-3 animate-spin" />
          Loading bill…
        </p>
      ) : state.kind === 'missing' ? (
        <p className="text-sm text-muted-foreground">{state.label}</p>
      ) : state.kind === 'error' ? (
        <p className="text-sm text-destructive">{state.label}</p>
      ) : (
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <span className="font-serif text-base font-medium text-foreground">
              {formatPeriodLabel(state.bill.period)}
            </span>
            <span className="font-mono text-sm text-foreground">
              {formatIDR(state.bill.amount)}
            </span>
            <BillStatus bill={state.bill} today={today} />
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span>Due {formatDate(state.bill.dueDate)}</span>
            {state.bill.paidDate ? (
              <span>
                Paid {formatDate(state.bill.paidDate)}
                {state.bill.method ? ` · ${PAYMENT_METHOD_LABELS[state.bill.method]}` : ''}
              </span>
            ) : null}
            {state.bill.hasProof ? (
              <span className="flex items-center gap-1">
                <Paperclip className="size-3" />
                Proof on file
              </span>
            ) : null}
          </div>
        </div>
      )}
    </section>
  );
}

/** Small chip for ticket lists: the ticket has a related bill. */
export function TicketBillChip({ period }: { period: string | null | undefined }) {
  return (
    <Badge variant="outline" weight="normal">
      <ReceiptText className="size-3 text-muted-foreground" />
      {period ? `Bill ${formatPeriodLabel(period)}` : 'Bill'}
    </Badge>
  );
}
