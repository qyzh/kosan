'use client';

import * as React from 'react';
import { AlertCircle, Loader2, Lock } from 'lucide-react';
import { toast } from 'sonner';
import { useCreatePayment } from '@/hooks/use-payments';
import { parseAppError, type AppErrorInfo } from '@/lib/errors';
import {
  computeDueDateForPeriod,
  formatBillSnapshotNote,
  getCurrentWibPeriod,
  getTodayWibDateString,
} from '@/lib/payments';
import { computeRoomMonthlyPricing, groupRoomAddonsByRoomId } from '@/lib/pricing';
import { paymentCreateSchema, PERIOD_REGEX, type PaymentCreateFormValues } from '@/lib/schemas';
import {
  extractRoomId,
  extractTenantId,
  PAYMENT_METHODS,
  type AddonRow,
  type PaymentRow,
  type RoomAddonRow,
  type RoomRow,
  type TenantRow,
} from '@/lib/types';
import { formatIDR, PAYMENT_METHOD_LABELS, TENANT_STATUS_LABELS } from '@/lib/format';
import { FormErrorAlert } from '@/components/shared/form-error-alert';
import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';

const METHOD_UNSET = '__none__';

interface PaymentCreateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultPeriod?: string;
  tenants: TenantRow[];
  roomsById: Map<string, RoomRow>;
  addonsById: Map<string, AddonRow>;
  roomAddons: RoomAddonRow[];
  existingPayments: PaymentRow[];
}

export function PaymentCreateDialog({
  open,
  onOpenChange,
  defaultPeriod,
  tenants,
  roomsById,
  addonsById,
  roomAddons,
  existingPayments,
}: PaymentCreateDialogProps) {
  const createPayment = useCreatePayment();
  const roomAddonsByRoomId = React.useMemo(
    () => groupRoomAddonsByRoomId(roomAddons),
    [roomAddons]
  );

  const sortedTenants = React.useMemo(() => {
    return [...tenants].sort((a, b) => {
      if (a.status !== b.status) return a.status === 'active' ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
  }, [tenants]);

  const initialPeriod =
    defaultPeriod && PERIOD_REGEX.test(defaultPeriod)
      ? defaultPeriod
      : getCurrentWibPeriod();

  const [values, setValues] = React.useState<PaymentCreateFormValues>({
    tenant: '',
    period: initialPeriod,
    amount: '',
    dueDate: computeDueDateForPeriod(initialPeriod, 5),
    paidDate: '',
    method: '',
    note: '',
  });
  const [amountTouched, setAmountTouched] = React.useState(false);
  const [dueDateTouched, setDueDateTouched] = React.useState(false);
  const [errors, setErrors] = React.useState<
    Partial<Record<keyof PaymentCreateFormValues, string>>
  >({});
  const [submitError, setSubmitError] = React.useState<AppErrorInfo | null>(null);

  const resolvePricingForTenant = React.useCallback(
    (tenantId: string) => {
      const tenant = tenants.find((t) => t.$id === tenantId) ?? null;
      if (!tenant) return { tenant: null, room: null, pricing: null };
      const roomId = extractRoomId(tenant.room);
      const room = roomId ? roomsById.get(roomId) ?? null : null;
      if (!room) return { tenant, room: null, pricing: null };
      const pricing = computeRoomMonthlyPricing(
        room,
        roomAddonsByRoomId.get(room.$id) ?? [],
        addonsById
      );
      return { tenant, room, pricing };
    },
    [tenants, roomsById, roomAddonsByRoomId, addonsById]
  );

  React.useEffect(() => {
    if (!open) return;

    const period =
      defaultPeriod && PERIOD_REGEX.test(defaultPeriod)
        ? defaultPeriod
        : getCurrentWibPeriod();
    const firstActive =
      sortedTenants.find((t) => t.status === 'active') ?? sortedTenants[0] ?? null;
    const tenantId = firstActive?.$id ?? '';
    const { room, pricing } = tenantId
      ? resolvePricingForTenant(tenantId)
      : { room: null, pricing: null };

    setValues({
      tenant: tenantId,
      period,
      amount: pricing ? String(pricing.totalMonthlyPrice) : '',
      dueDate: computeDueDateForPeriod(period, firstActive?.dueDay ?? 5),
      paidDate: '',
      method: '',
      note: room && pricing ? formatBillSnapshotNote(period, room, pricing) : '',
    });
    setAmountTouched(false);
    setDueDateTouched(false);
    setErrors({});
    setSubmitError(null);
  }, [open, defaultPeriod, sortedTenants, resolvePricingForTenant]);

  const selectedContext = React.useMemo(
    () => (values.tenant ? resolvePricingForTenant(values.tenant) : { tenant: null, room: null, pricing: null }),
    [values.tenant, resolvePricingForTenant]
  );

  const duplicatePayment = React.useMemo(() => {
    if (!values.tenant || !PERIOD_REGEX.test(values.period)) return null;
    return (
      existingPayments.find(
        (payment) =>
          payment.period === values.period &&
          extractTenantId(payment.tenant) === values.tenant
      ) ?? null
    );
  }, [existingPayments, values.tenant, values.period]);

  function handleTenantChange(tenantId: string) {
    const { tenant, room, pricing } = resolvePricingForTenant(tenantId);
    setValues((prev) => {
      const nextDueDate = dueDateTouched
        ? prev.dueDate
        : computeDueDateForPeriod(prev.period, tenant?.dueDay ?? 5);
      const nextAmount =
        amountTouched || !pricing ? prev.amount : String(pricing.totalMonthlyPrice);
      const nextNote =
        room && pricing && PERIOD_REGEX.test(prev.period)
          ? formatBillSnapshotNote(prev.period, room, pricing)
          : prev.note;
      return {
        ...prev,
        tenant: tenantId,
        dueDate: nextDueDate,
        amount: nextAmount,
        note: nextNote,
      };
    });
  }

  function handlePeriodChange(nextPeriod: string) {
    const { tenant, room, pricing } = values.tenant
      ? resolvePricingForTenant(values.tenant)
      : { tenant: null, room: null, pricing: null };

    setValues((prev) => {
      const validPeriod = PERIOD_REGEX.test(nextPeriod);
      const nextDueDate =
        !dueDateTouched && validPeriod
          ? computeDueDateForPeriod(nextPeriod, tenant?.dueDay ?? 5)
          : prev.dueDate;
      const nextNote =
        room && pricing && validPeriod
          ? formatBillSnapshotNote(nextPeriod, room, pricing)
          : prev.note;
      return {
        ...prev,
        period: nextPeriod,
        dueDate: nextDueDate,
        note: nextNote,
      };
    });
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError(null);

    if (duplicatePayment) {
      setSubmitError({
        kind: 'CONFLICT',
        title: 'Duplicate record',
        message: `A bill already exists for ${selectedContext.tenant?.name ?? 'this tenant'} in ${values.period}.`,
        actionHint: 'Update the existing bill in Payments instead of creating a duplicate.',
        isNoAccess: false,
      });
      return;
    }

    const parsed = paymentCreateSchema.safeParse(values);
    if (!parsed.success) {
      const nextErrors: Partial<Record<keyof PaymentCreateFormValues, string>> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof PaymentCreateFormValues | undefined;
        if (key && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    try {
      await createPayment.mutateAsync({
        tenant: parsed.data.tenant,
        period: parsed.data.period,
        amount: Number(parsed.data.amount),
        dueDate: parsed.data.dueDate,
        paidDate: parsed.data.paidDate === '' ? null : parsed.data.paidDate,
        method: parsed.data.method === '' ? null : parsed.data.method,
        note: parsed.data.note === '' ? null : parsed.data.note,
      });
      toast.success(
        `Bill created for ${selectedContext.tenant?.name ?? 'tenant'} (${parsed.data.period}).`
      );
      onOpenChange(false);
    } catch (error) {
      setSubmitError(
        parseAppError(error, {
          context: 'payment',
          fallback: 'Failed to create bill.',
        })
      );
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Create Monthly Bill</DialogTitle>
          <DialogDescription>
            Issue an individual rent invoice. Amount is saved as an immutable billing-time
            snapshot of room rent plus active add-ons.
          </DialogDescription>
        </DialogHeader>

        <FormErrorAlert error={submitError} />

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="bill-tenant">Tenant *</Label>
              <Select
                value={values.tenant}
                onValueChange={handleTenantChange}
                disabled={createPayment.isPending || sortedTenants.length === 0}
              >
                <SelectTrigger id="bill-tenant">
                  <SelectValue placeholder="Select tenant" />
                </SelectTrigger>
                <SelectContent>
                  {sortedTenants.map((tenant) => {
                    const roomId = extractRoomId(tenant.room);
                    const room = roomId ? roomsById.get(roomId) : null;
                    const roomLabel = room?.number ?? tenant.roomNumberSnapshot;
                    return (
                      <SelectItem key={tenant.$id} value={tenant.$id}>
                        {tenant.name}
                        {roomLabel ? ` · Room ${roomLabel}` : ' · Unassigned'}
                        {tenant.status !== 'active'
                          ? ` (${TENANT_STATUS_LABELS[tenant.status]})`
                          : ''}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
              {errors.tenant ? <p className="text-xs text-destructive">{errors.tenant}</p> : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="bill-period">Billing Period (YYYY-MM) *</Label>
              <Input
                id="bill-period"
                placeholder="2026-11"
                font="mono"
                aria-invalid={Boolean(errors.period)}
                value={values.period}
                onChange={(e) => {
                  handlePeriodChange(e.target.value);
                  if (errors.period) setErrors((prev) => ({ ...prev, period: undefined }));
                }}
                disabled={createPayment.isPending}
              />
              {errors.period ? <p className="text-xs text-destructive">{errors.period}</p> : null}
            </div>
          </div>

          {duplicatePayment ? (
            <Callout variant="warning" layout="row">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <div>
                <p className="font-medium">Duplicate period blocked</p>
                <p>
                  {selectedContext.tenant?.name} already has a bill of{' '}
                  <span className="font-mono font-medium">
                    {formatIDR(duplicatePayment.amount)}
                  </span>{' '}
                  for <span className="font-mono">{duplicatePayment.period}</span>.
                </p>
              </div>
            </Callout>
          ) : null}

          {/* Pricing breakdown preview */}
          {selectedContext.room && selectedContext.pricing ? (
            <Card tone="brand">
              <CardContent className="space-y-2.5 p-3.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-dashed border-border pb-2">
                  <span className="text-sm font-medium text-foreground">
                    Room {selectedContext.room.number} Rate Breakdown
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs text-neutral-foreground">
                    <Lock className="size-3 shrink-0" />
                    Saved as snapshot
                  </span>
                </div>
                <div className="space-y-1.5 text-foreground">
                  <div className="flex items-center justify-between gap-3">
                    <span>Base room rent</span>
                    <span className="shrink-0 font-mono font-medium tabular-nums text-foreground">
                      {formatIDR(selectedContext.pricing.basePrice)}
                    </span>
                  </div>
                  {selectedContext.pricing.activeAddons.map((item) => (
                    <div key={item.addonId} className="flex items-center justify-between gap-3">
                      <span>
                        + {item.name}
                        {item.isCustomPrice ? (
                          <span className="text-neutral-foreground"> (custom)</span>
                        ) : null}
                      </span>
                      <span className="shrink-0 font-mono font-medium tabular-nums text-foreground">
                        {formatIDR(item.unitPrice)}
                      </span>
                    </div>
                  ))}
                  {selectedContext.pricing.activeAddons.length === 0 ? (
                    <div className="text-xs italic text-neutral-foreground">
                      No active room add-ons.
                    </div>
                  ) : null}
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-foreground pt-2.5 text-foreground">
                  <span className="font-semibold">Computed monthly total</span>
                  <span className="shrink-0 font-mono text-sm font-bold tabular-nums text-foreground">
                    {formatIDR(selectedContext.pricing.totalMonthlyPrice)}
                  </span>
                </div>
              </CardContent>
            </Card>
          ) : selectedContext.tenant ? (
            <Callout variant="info" size="sm">
              This tenant has no room assigned yet. Enter the bill amount manually below.
            </Callout>
          ) : null}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="bill-amount">Snapshot Amount (IDR) *</Label>
                {selectedContext.pricing &&
                amountTouched &&
                values.amount !== String(selectedContext.pricing.totalMonthlyPrice) ? (
                  <button
                    type="button"
                    onClick={() => {
                      setAmountTouched(false);
                      setValues((prev) => ({
                        ...prev,
                        amount: String(selectedContext.pricing!.totalMonthlyPrice),
                      }));
                    }}
                    className="text-xs font-medium text-brand hover:underline cursor-pointer"
                  >
                    Use calculated ({formatIDR(selectedContext.pricing.totalMonthlyPrice)})
                  </button>
                ) : null}
              </div>
              <Input
                id="bill-amount"
                type="number"
                inputMode="numeric"
                min={1}
                step={1000}
                font="mono"
                aria-invalid={Boolean(errors.amount)}
                value={values.amount}
                onChange={(e) => {
                  setAmountTouched(true);
                  setValues((prev) => ({ ...prev, amount: e.target.value }));
                  if (errors.amount) setErrors((prev) => ({ ...prev, amount: undefined }));
                }}
                disabled={createPayment.isPending}
              />
              {errors.amount ? <p className="text-xs text-destructive">{errors.amount}</p> : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="bill-due-date">Due Date *</Label>
              <Input
                id="bill-due-date"
                type="date"
                aria-invalid={Boolean(errors.dueDate)}
                value={values.dueDate}
                onChange={(e) => {
                  setDueDateTouched(true);
                  setValues((prev) => ({ ...prev, dueDate: e.target.value }));
                  if (errors.dueDate) setErrors((prev) => ({ ...prev, dueDate: undefined }));
                }}
                disabled={createPayment.isPending}
              />
              {errors.dueDate ? <p className="text-xs text-destructive">{errors.dueDate}</p> : null}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="bill-paid-date">Paid Date (optional)</Label>
                {!values.paidDate ? (
                  <button
                    type="button"
                    onClick={() =>
                      setValues((prev) => ({
                        ...prev,
                        paidDate: getTodayWibDateString(),
                        method: prev.method || 'transfer',
                      }))
                    }
                    className="text-xs font-medium text-brand hover:underline cursor-pointer"
                  >
                    Paid today
                  </button>
                ) : null}
              </div>
              <Input
                id="bill-paid-date"
                type="date"
                value={values.paidDate}
                onChange={(e) => setValues((prev) => ({ ...prev, paidDate: e.target.value }))}
                disabled={createPayment.isPending}
              />
              {errors.paidDate ? (
                <p className="text-xs text-destructive">{errors.paidDate}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="bill-method">Payment Method</Label>
              <Select
                value={values.method || METHOD_UNSET}
                onValueChange={(val) =>
                  setValues((prev) => ({
                    ...prev,
                    method: val === METHOD_UNSET ? '' : (val as PaymentCreateFormValues['method']),
                  }))
                }
                disabled={createPayment.isPending}
              >
                <SelectTrigger id="bill-method">
                  <SelectValue placeholder="Select method" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={METHOD_UNSET}>Not specified</SelectItem>
                  {PAYMENT_METHODS.map((method) => (
                    <SelectItem key={method} value={method}>
                      {PAYMENT_METHOD_LABELS[method]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="bill-note">Note</Label>
            <Textarea
              id="bill-note"
              rows={2}
              placeholder="Optional invoice note or add-ons snapshot summary..."
              value={values.note}
              onChange={(e) => setValues((prev) => ({ ...prev, note: e.target.value }))}
              disabled={createPayment.isPending}
            />
            {errors.note ? <p className="text-xs text-destructive">{errors.note}</p> : null}
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={createPayment.isPending}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={createPayment.isPending || Boolean(duplicatePayment)}
            >
              {createPayment.isPending ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Creating...
                </>
              ) : (
                'Create bill'
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
