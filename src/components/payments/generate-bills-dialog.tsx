'use client';

import * as React from 'react';
import { CalendarPlus, CheckCircle2, Info, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useGenerateMonthlyBills } from '@/hooks/use-payments';
import { buildMonthlyBillsPlan, getCurrentWibPeriod } from '@/lib/payments';
import { PERIOD_REGEX } from '@/lib/schemas';
import type { AddonRow, PaymentRow, RoomAddonRow, RoomRow, TenantRow } from '@/lib/types';
import { formatDate, formatIDR, formatPeriodLabel } from '@/lib/format';
import { getAppwriteErrorMessage } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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

interface GenerateBillsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultPeriod?: string;
  tenants: TenantRow[];
  rooms: RoomRow[];
  addons: AddonRow[];
  roomAddons: RoomAddonRow[];
  existingPayments: PaymentRow[];
}

function getNextMonthPeriod(period: string): string {
  const base = PERIOD_REGEX.test(period) ? period : getCurrentWibPeriod();
  const [y, m] = base.split('-').map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
}

export function GenerateBillsDialog({
  open,
  onOpenChange,
  defaultPeriod,
  tenants,
  rooms,
  addons,
  roomAddons,
  existingPayments,
}: GenerateBillsDialogProps) {
  const generateBills = useGenerateMonthlyBills();
  const currentPeriod = getCurrentWibPeriod();
  const nextPeriod = getNextMonthPeriod(currentPeriod);

  const [period, setPeriod] = React.useState(
    defaultPeriod && PERIOD_REGEX.test(defaultPeriod) ? defaultPeriod : currentPeriod
  );
  const [submitError, setSubmitError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setPeriod(
        defaultPeriod && PERIOD_REGEX.test(defaultPeriod) ? defaultPeriod : currentPeriod
      );
      setSubmitError(null);
    }
  }, [open, defaultPeriod, currentPeriod]);

  const isPeriodValid = PERIOD_REGEX.test(period.trim());
  const plan = React.useMemo(() => {
    if (!isPeriodValid) return null;
    return buildMonthlyBillsPlan({
      period: period.trim(),
      tenants,
      rooms,
      addons,
      roomAddons,
      existingPayments,
    });
  }, [isPeriodValid, period, tenants, rooms, addons, roomAddons, existingPayments]);

  const totalNewBillingAmount = React.useMemo(() => {
    if (!plan) return 0;
    return plan.candidates.reduce((sum, item) => sum + item.pricing.totalMonthlyPrice, 0);
  }, [plan]);

  async function handleGenerate() {
    if (!plan || plan.candidates.length === 0) return;
    setSubmitError(null);

    try {
      const result = await generateBills.mutateAsync({
        period: plan.period,
        inputs: plan.candidates.map((candidate) => ({
          tenant: candidate.tenant.$id,
          period: plan.period,
          amount: candidate.pricing.totalMonthlyPrice,
          dueDate: candidate.dueDate,
          method: 'transfer',
          note: candidate.note,
        })),
      });

      toast.success(
        `Generated ${result.created.length} bill${result.created.length === 1 ? '' : 's'} for ${formatPeriodLabel(result.period)}.`
      );
      onOpenChange(false);
    } catch (error) {
      setSubmitError(getAppwriteErrorMessage(error, 'Failed to generate monthly bills.'));
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            <span className="flex items-center gap-2">
              <CalendarPlus className="size-4 text-brand" />
              Generate Monthly Bills
            </span>
          </DialogTitle>
          <DialogDescription>
            Idempotently create rent bills for active tenants not yet billed in the selected
            period. Each bill snapshots room base rent plus active add-ons.
          </DialogDescription>
        </DialogHeader>

        {submitError ? (
          <div
            role="alert"
            className="rounded-lg border border-destructive-border bg-destructive-subtle px-3 py-2.5 text-xs text-destructive"
          >
            {submitError}
          </div>
        ) : null}

        <div className="space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-1.5 sm:w-56">
              <Label htmlFor="batch-period">Target Period (YYYY-MM)</Label>
              <Input
                id="batch-period"
                placeholder="2026-11"
                font="mono"
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
                disabled={generateBills.isPending}
              />
              {!isPeriodValid ? (
                <p className="text-xs text-destructive">Enter a valid YYYY-MM period.</p>
              ) : null}
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant={period === currentPeriod ? 'secondary' : 'outline'}
                size="sm"
                onClick={() => setPeriod(currentPeriod)}
                disabled={generateBills.isPending}
              >
                This month ({currentPeriod})
              </Button>
              <Button
                type="button"
                variant={period === nextPeriod ? 'secondary' : 'outline'}
                size="sm"
                onClick={() => setPeriod(nextPeriod)}
                disabled={generateBills.isPending}
              >
                Next month ({nextPeriod})
              </Button>
            </div>
          </div>

          {plan ? (
            <>
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-lg border border-border bg-muted/40 px-3.5 py-2.5">
                  <div className="text-xs text-muted-foreground">Ready to bill</div>
                  <div className="mt-0.5 text-lg font-semibold tabular-nums text-brand-foreground">
                    {plan.candidates.length}
                  </div>
                </div>
                <div className="rounded-lg border border-border bg-muted/40 px-3.5 py-2.5">
                  <div className="text-xs text-muted-foreground">Already billed</div>
                  <div className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">
                    {plan.skippedAlreadyBilled.length}
                  </div>
                </div>
                <div className="rounded-lg border border-border bg-muted/40 px-3.5 py-2.5">
                  <div className="text-xs text-muted-foreground">Total new amount</div>
                  <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-foreground">
                    {formatIDR(totalNewBillingAmount)}
                  </div>
                </div>
              </div>

              {plan.candidates.length === 0 ? (
                <div className="flex items-center gap-2.5 rounded-lg border border-success-border bg-success-subtle px-4 py-3 text-xs text-success-foreground">
                  <CheckCircle2 className="size-4 shrink-0 text-success" />
                  <span>
                    All eligible active tenants already have a bill for{' '}
                    <span className="font-mono font-semibold">{plan.period}</span>. Nothing new to
                    generate.
                  </span>
                </div>
              ) : (
                <div className="max-h-64 divide-y divide-border overflow-y-auto rounded-lg border border-border">
                  {plan.candidates.map((item) => (
                    <div
                      key={item.tenant.$id}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex min-w-8 justify-center rounded border border-border bg-muted/50 px-1.5 py-0.5 font-mono text-xs font-semibold">
                            {item.room.number}
                          </span>
                          <span className="truncate font-medium text-foreground">
                            {item.tenant.name}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                          <span>Base {formatIDR(item.pricing.basePrice)}</span>
                          {item.pricing.activeAddons.map((addon) => (
                            <Badge key={addon.addonId} variant="neutral" size="xs">
                              + {addon.name} ({formatIDR(addon.unitPrice)})
                            </Badge>
                          ))}
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="font-mono font-semibold tabular-nums text-foreground">
                          {formatIDR(item.pricing.totalMonthlyPrice)}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          Due {formatDate(item.dueDate)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {plan.skippedMissingRoom.length > 0 ? (
                <div className="flex items-start gap-2 rounded-lg border border-warning-border bg-warning-subtle px-3 py-2 text-xs text-warning-foreground">
                  <Info className="mt-0.5 size-3.5 shrink-0 text-warning" />
                  <span>
                    Skipped {plan.skippedMissingRoom.length} active tenant
                    {plan.skippedMissingRoom.length === 1 ? '' : 's'} without an assigned room:{' '}
                    {plan.skippedMissingRoom.map((t) => t.name).join(', ')}.
                  </span>
                </div>
              ) : null}
            </>
          ) : null}
        </div>

        <DialogFooter className="pt-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={generateBills.isPending}
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handleGenerate}
            disabled={generateBills.isPending || !plan || plan.candidates.length === 0}
          >
            {generateBills.isPending ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Generating...
              </>
            ) : (
              `Generate ${plan?.candidates.length ?? 0} bill${plan?.candidates.length === 1 ? '' : 's'}`
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
