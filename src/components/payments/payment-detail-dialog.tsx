'use client';

import * as React from 'react';
import { CalendarCheck2, Loader2, Lock, Paperclip, ShieldCheck, X } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/components/providers/auth-provider';
import { useUpdatePayment } from '@/hooks/use-payments';
import {
  deleteKosFile,
  formatByteSize,
  formatOptimizationNote,
  KOS_FILE_ACCEPT,
  uploadAdminPrivateFile,
  validateKosFile,
} from '@/lib/api/storage';
import {
  derivePaymentStatus,
  getDaysOverdue,
  getTodayWibDateString,
} from '@/lib/payments';
import { paymentManageSchema, type PaymentManageFormValues } from '@/lib/schemas';
import {
  extractRoomLabel,
  extractTenantData,
  PAYMENT_METHODS,
  type PaymentRow,
  type RoomRow,
  type TenantRow,
} from '@/lib/types';
import {
  formatDate,
  formatIDR,
  formatPeriodLabel,
  PAYMENT_METHOD_LABELS,
} from '@/lib/format';
import { parseAppError, type AppErrorInfo } from '@/lib/errors';
import { FormErrorAlert } from '@/components/shared/form-error-alert';
import { PrivateFilePreview } from '@/components/shared/private-file-preview';
import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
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
import { PaymentLinkedTickets } from './payment-linked-tickets';
import { PaymentStatusBadge } from './payment-status-badge';

const METHOD_UNSET = '__none__';

interface PaymentDetailDialogProps {
  payment: PaymentRow | null;
  onOpenChange: (open: boolean) => void;
  tenantsById: Map<string, TenantRow>;
  roomsById: Map<string, RoomRow>;
  /** Payments page: open the ticket create dialog prefilled for this bill. */
  onReportIssue?: (payment: PaymentRow) => void;
}

function toFormValues(payment: PaymentRow | null): PaymentManageFormValues {
  return {
    paidDate: payment?.paidDate ? payment.paidDate.slice(0, 10) : '',
    method: payment?.method ?? '',
    note: payment?.note ?? '',
  };
}

export function PaymentDetailDialog({
  payment,
  onOpenChange,
  tenantsById,
  roomsById,
  onReportIssue,
}: PaymentDetailDialogProps) {
  const { capabilities } = useAuth();
  const canRemoveProof = capabilities.canRemoveStoredFiles;
  const updatePayment = useUpdatePayment();

  const [values, setValues] = React.useState<PaymentManageFormValues>(() => toFormValues(payment));
  const [selectedProofFile, setSelectedProofFile] = React.useState<File | null>(null);
  const [removeExistingProof, setRemoveExistingProof] = React.useState(false);
  const [proofError, setProofError] = React.useState<string | null>(null);
  const [uploading, setUploading] = React.useState(false);
  const [errors, setErrors] = React.useState<
    Partial<Record<keyof PaymentManageFormValues, string>>
  >({});
  const [submitError, setSubmitError] = React.useState<AppErrorInfo | null>(null);

  React.useEffect(() => {
    if (payment) {
      setValues(toFormValues(payment));
      setSelectedProofFile(null);
      setRemoveExistingProof(false);
      setProofError(null);
      setErrors({});
      setSubmitError(null);
    }
  }, [payment]);

  const isPending = uploading || updatePayment.isPending;

  const tenantData = payment ? extractTenantData(payment.tenant, tenantsById) : null;
  const roomInfo = tenantData ? extractRoomLabel(tenantData.room, roomsById) : null;
  const roomNumber = roomInfo?.number ?? tenantData?.roomNumberSnapshot ?? null;

  const todayWib = getTodayWibDateString();
  const previewStatus = payment
    ? derivePaymentStatus(
        {
          dueDate: payment.dueDate,
          paidDate: values.paidDate || null,
        },
        todayWib
      )
    : 'unpaid';
  const daysOverdue = payment
    ? getDaysOverdue(
        {
          dueDate: payment.dueDate,
          paidDate: values.paidDate || null,
        },
        todayWib
      )
    : 0;

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    if (!file) {
      setSelectedProofFile(null);
      setProofError(null);
      return;
    }
    const validationError = validateKosFile(file);
    if (validationError) {
      setSelectedProofFile(null);
      setProofError(validationError);
      return;
    }
    setSelectedProofFile(file);
    setRemoveExistingProof(false);
    setProofError(null);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!payment) return;
    setSubmitError(null);

    const parsed = paymentManageSchema.safeParse(values);
    if (!parsed.success) {
      const nextErrors: Partial<Record<keyof PaymentManageFormValues, string>> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof PaymentManageFormValues | undefined;
        if (key && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    const existingProofFileId = payment.proofFileId ?? null;
    let nextProofFileId: string | null = removeExistingProof ? null : existingProofFileId;
    let uploadedNewFileId: string | null = null;
    let optimizationSummary: string | null = null;

    if (selectedProofFile) {
      setUploading(true);
      try {
        const uploaded = await uploadAdminPrivateFile(selectedProofFile, {
          onOptimized: (result) => {
            optimizationSummary = formatOptimizationNote(result);
          },
        });
        uploadedNewFileId = uploaded.$id;
        nextProofFileId = uploaded.$id;
      } catch (error) {
        setUploading(false);
        setSubmitError(
          parseAppError(error, {
            context: 'storage',
            fallback: 'Failed to upload transfer proof to private bucket kos-files.',
          })
        );
        return;
      }
      setUploading(false);
    }

    try {
      await updatePayment.mutateAsync({
        rowId: payment.$id,
        input: {
          paidDate: parsed.data.paidDate === '' ? null : parsed.data.paidDate,
          method: parsed.data.method === '' ? null : parsed.data.method,
          proofFileId: nextProofFileId,
          note: parsed.data.note === '' ? null : parsed.data.note,
        },
      });

      if (canRemoveProof && existingProofFileId && existingProofFileId !== nextProofFileId) {
        void deleteKosFile(existingProofFileId).catch(() => undefined);
      }

      toast.success(
        optimizationSummary ? `Payment updated (${optimizationSummary}).` : 'Payment updated.'
      );
      onOpenChange(false);
    } catch (error) {
      if (canRemoveProof && uploadedNewFileId) {
        void deleteKosFile(uploadedNewFileId).catch(() => undefined);
      }
      setSubmitError(
        parseAppError(error, {
          context: 'payment',
          fallback: 'Failed to update payment record.',
        })
      );
    }
  }

  return (
    <Dialog open={Boolean(payment)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2 pr-6">
            <PaymentStatusBadge status={previewStatus} daysOverdue={daysOverdue} />
            {payment ? (
              <span className="rounded-md border border-border bg-muted/50 px-2 py-0.5 font-mono text-xs text-foreground">
                {payment.period} · {formatPeriodLabel(payment.period)}
              </span>
            ) : null}
          </div>
          <DialogTitle className="mt-1">
            {tenantData?.name ?? 'Payment Detail'}
            {roomNumber ? ` · Room ${roomNumber}` : ''}
          </DialogTitle>
          <DialogDescription>
            Record settlement date, payment method, and transfer proof in private storage.
          </DialogDescription>
        </DialogHeader>

        {payment ? (
          <div className="space-y-4">
            {/* Immutable billing snapshot */}
            <div className="rounded-lg border border-border bg-muted/50 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Lock className="size-3" />
                    Billed Amount (Immutable Snapshot)
                  </div>
                  <div className="mt-0.5 font-mono text-xl font-semibold tabular-nums text-foreground">
                    {formatIDR(payment.amount)}
                  </div>
                </div>
                <div className="text-right text-xs">
                  <div className="text-muted-foreground">Due Date</div>
                  <div className="mt-0.5 font-mono font-medium text-foreground">
                    {formatDate(payment.dueDate)}
                  </div>
                </div>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                Status is derived strictly from <code className="font-mono">dueDate</code> vs{' '}
                <code className="font-mono">paidDate</code>. Snapshot amount is never recalculated
                after billing.
              </p>
            </div>

            <PaymentLinkedTickets
              paymentId={payment.$id}
              onReportIssue={onReportIssue ? () => onReportIssue(payment) : undefined}
            />

            <FormErrorAlert error={submitError} />

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="manage-paid-date">Paid Date</Label>
                    <div className="flex items-center gap-2">
                      {!values.paidDate ? (
                        <button
                          type="button"
                          onClick={() =>
                            setValues((prev) => ({
                              ...prev,
                              paidDate: todayWib,
                              method: prev.method || 'transfer',
                            }))
                          }
                          className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline cursor-pointer"
                          disabled={isPending}
                        >
                          <CalendarCheck2 className="size-3" />
                          Mark paid today
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setValues((prev) => ({ ...prev, paidDate: '' }))}
                          className="text-xs font-medium text-muted-foreground hover:text-foreground hover:underline cursor-pointer"
                          disabled={isPending}
                        >
                          Clear paid date
                        </button>
                      )}
                    </div>
                  </div>
                  <Input
                    id="manage-paid-date"
                    type="date"
                    aria-invalid={Boolean(errors.paidDate)}
                    value={values.paidDate}
                    onChange={(e) => {
                      setValues((prev) => ({ ...prev, paidDate: e.target.value }));
                      if (errors.paidDate) setErrors((prev) => ({ ...prev, paidDate: undefined }));
                    }}
                    disabled={isPending}
                  />
                  {errors.paidDate ? (
                    <p className="text-xs text-destructive">{errors.paidDate}</p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="manage-payment-method">Payment Method</Label>
                  <Select
                    value={values.method || METHOD_UNSET}
                    onValueChange={(val) =>
                      setValues((prev) => ({
                        ...prev,
                        method:
                          val === METHOD_UNSET
                            ? ''
                            : (val as PaymentManageFormValues['method']),
                      }))
                    }
                    disabled={isPending}
                  >
                    <SelectTrigger id="manage-payment-method">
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
                  {errors.method ? (
                    <p className="text-xs text-destructive">{errors.method}</p>
                  ) : null}
                </div>
              </div>

              <div className="space-y-2.5 rounded-lg border border-border bg-muted/40 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label htmlFor="manage-proof-file">Transfer Proof</Label>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-brand-foreground">
                    <ShieldCheck className="size-3" />
                    kos-admin &amp; kos-staff
                  </span>
                </div>

                {payment.proofFileId && !removeExistingProof && !selectedProofFile ? (
                  <PrivateFilePreview
                    fileId={payment.proofFileId}
                    fallbackLabel="Transfer proof"
                    alt="Payment transfer proof"
                    onRemove={canRemoveProof ? () => setRemoveExistingProof(true) : undefined}
                    removeLabel="Remove proof"
                    removing={isPending}
                  />
                ) : null}

                {removeExistingProof && !selectedProofFile ? (
                  <Callout variant="warning" size="sm" layout="split">
                    <span>Current transfer proof will be removed when you save.</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      touch
                      onClick={() => setRemoveExistingProof(false)}
                      disabled={isPending}
                    >
                      Undo
                    </Button>
                  </Callout>
                ) : null}

                <div className="flex items-center gap-2">
                  <Input
                    id="manage-proof-file"
                    type="file"
                    accept={KOS_FILE_ACCEPT}
                    onChange={handleFileChange}
                    disabled={isPending}
                    inputSize="sm"
                  />
                  {selectedProofFile ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      touch
                      onClick={() => setSelectedProofFile(null)}
                      disabled={isPending}
                      aria-label="Clear selected proof file"
                    >
                      <X className="size-4" />
                    </Button>
                  ) : null}
                </div>

                {selectedProofFile ? (
                  <p className="flex items-center gap-1.5 text-xs text-brand-foreground">
                    <Paperclip className="size-3" />
                    Ready to upload: {selectedProofFile.name} ({formatByteSize(selectedProofFile.size)})
                  </p>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    JPG, PNG, WEBP, GIF, or PDF up to 5 MB in private bucket{' '}
                    <code className="font-mono">kos-files</code>. Photos are auto-optimized to HD.
                  </p>
                )}
                {proofError ? <p className="text-xs text-destructive">{proofError}</p> : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="manage-payment-note">Note</Label>
                <Textarea
                  id="manage-payment-note"
                  rows={2}
                  placeholder="Optional payment reference or snapshot note..."
                  value={values.note}
                  onChange={(e) => setValues((prev) => ({ ...prev, note: e.target.value }))}
                  disabled={isPending}
                />
                {errors.note ? <p className="text-xs text-destructive">{errors.note}</p> : null}
              </div>

              <DialogFooter className="pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onOpenChange(false)}
                  disabled={isPending}
                >
                  Close
                </Button>
                <Button type="submit" disabled={isPending}>
                  {isPending ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      {uploading ? 'Uploading proof...' : 'Saving...'}
                    </>
                  ) : (
                    'Save payment'
                  )}
                </Button>
              </DialogFooter>
            </form>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
