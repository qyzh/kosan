'use client';

import * as React from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useDeletePayment } from '@/hooks/use-payments';
import { deleteKosFile } from '@/lib/api/storage';
import { formatIDR } from '@/lib/format';
import { extractTenantData, type PaymentRow, type TenantRow } from '@/lib/types';
import { getAppwriteErrorMessage } from '@/lib/utils';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

interface DeletePaymentDialogProps {
  payment: PaymentRow | null;
  onOpenChange: (open: boolean) => void;
  tenantsById: Map<string, TenantRow>;
}

export function DeletePaymentDialog({
  payment,
  onOpenChange,
  tenantsById,
}: DeletePaymentDialogProps) {
  const deletePayment = useDeletePayment();
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (payment) setErrorMsg(null);
  }, [payment]);

  const tenantData = payment ? extractTenantData(payment.tenant, tenantsById) : null;

  async function handleConfirm(event: React.MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    if (!payment) return;
    setErrorMsg(null);

    try {
      await deletePayment.mutateAsync(payment.$id);
      if (payment.proofFileId) {
        void deleteKosFile(payment.proofFileId).catch(() => undefined);
      }
      toast.success(`Bill for ${tenantData?.name ?? 'tenant'} (${payment.period}) deleted.`);
      onOpenChange(false);
    } catch (error) {
      setErrorMsg(getAppwriteErrorMessage(error, 'Failed to delete payment record.'));
    }
  }

  return (
    <AlertDialog open={Boolean(payment)} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete bill for {payment?.period}?</AlertDialogTitle>
          <AlertDialogDescription>
            This permanently deletes the{' '}
            <span className="font-mono font-medium text-foreground">
              {payment ? formatIDR(payment.amount) : ''}
            </span>{' '}
            payment record for{' '}
            <strong className="text-foreground">{tenantData?.name ?? 'this tenant'}</strong>
            {payment?.proofFileId ? ' and its uploaded transfer proof' : ''}.
          </AlertDialogDescription>
        </AlertDialogHeader>

        {errorMsg ? (
          <div
            role="alert"
            className="rounded-lg border border-destructive-border bg-destructive-subtle px-3 py-2 text-xs text-destructive"
          >
            {errorMsg}
          </div>
        ) : null}

        <AlertDialogFooter>
          <AlertDialogCancel disabled={deletePayment.isPending}>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={handleConfirm} disabled={deletePayment.isPending}>
            {deletePayment.isPending ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Deleting...
              </>
            ) : (
              'Delete bill'
            )}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
