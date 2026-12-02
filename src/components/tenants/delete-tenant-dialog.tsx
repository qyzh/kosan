'use client';

import * as React from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useDeleteTenant } from '@/hooks/use-tenants';
import { deleteKosFile } from '@/lib/api/storage';
import type { TenantRow } from '@/lib/types';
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

interface DeleteTenantDialogProps {
  tenant: TenantRow | null;
  onOpenChange: (open: boolean) => void;
}

export function DeleteTenantDialog({ tenant, onOpenChange }: DeleteTenantDialogProps) {
  const deleteTenant = useDeleteTenant();
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (tenant) setErrorMsg(null);
  }, [tenant]);

  async function handleConfirm(event: React.MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    if (!tenant) return;
    setErrorMsg(null);

    try {
      await deleteTenant.mutateAsync(tenant.$id);
      if (tenant.idScanFileId) {
        void deleteKosFile(tenant.idScanFileId).catch(() => undefined);
      }
      toast.success(`Tenant ${tenant.name} deleted.`);
      onOpenChange(false);
    } catch (error) {
      setErrorMsg(
        getAppwriteErrorMessage(
          error,
          'Could not delete tenant. Tenants with existing payment records cannot be deleted — mark them as Moved Out instead.'
        )
      );
    }
  }

  return (
    <AlertDialog open={Boolean(tenant)} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete tenant {tenant?.name}?</AlertDialogTitle>
          <AlertDialogDescription>
            This permanently deletes <strong className="text-foreground">{tenant?.name}</strong> from
            the <code className="font-mono text-xs">tenants</code> table. If this tenant already has
            payment records, Appwrite restricts deletion — edit their status to{' '}
            <strong className="text-foreground">Moved Out</strong> to preserve billing history.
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
          <AlertDialogCancel disabled={deleteTenant.isPending}>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={handleConfirm} disabled={deleteTenant.isPending}>
            {deleteTenant.isPending ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Deleting...
              </>
            ) : (
              'Delete tenant'
            )}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
