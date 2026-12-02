'use client';

import * as React from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useDeleteAddon } from '@/hooks/use-addons';
import type { AddonRow } from '@/lib/types';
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

interface DeleteAddonDialogProps {
  addon: AddonRow | null;
  assignedRoomNumbers: string[];
  onOpenChange: (open: boolean) => void;
}

export function DeleteAddonDialog({
  addon,
  assignedRoomNumbers,
  onOpenChange,
}: DeleteAddonDialogProps) {
  const deleteAddon = useDeleteAddon();
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (addon) setErrorMsg(null);
  }, [addon]);

  const isAssigned = assignedRoomNumbers.length > 0;

  async function handleConfirm(event: React.MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    if (!addon) return;
    setErrorMsg(null);

    try {
      await deleteAddon.mutateAsync(addon.$id);
      toast.success(`Add-on "${addon.name}" deleted.`);
      onOpenChange(false);
    } catch (error) {
      setErrorMsg(
        getAppwriteErrorMessage(
          error,
          'Could not delete add-on. Unassign it from all rooms first.'
        )
      );
    }
  }

  return (
    <AlertDialog open={Boolean(addon)} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete add-on &ldquo;{addon?.name}&rdquo;?</AlertDialogTitle>
          <AlertDialogDescription>
            This permanently removes{' '}
            <strong className="text-foreground">{addon?.name}</strong> from the{' '}
            <code className="font-mono text-xs">addons</code> catalog. Add-ons currently assigned
            to rooms cannot be deleted (<code className="font-mono text-xs">restrict</code>{' '}
            relationship).
          </AlertDialogDescription>
        </AlertDialogHeader>

        {isAssigned ? (
          <div
            role="alert"
            className="rounded-lg border border-warning-border bg-warning-subtle px-3 py-2.5 text-xs text-warning-foreground"
          >
            Currently assigned to {assignedRoomNumbers.length} room
            {assignedRoomNumbers.length === 1 ? '' : 's'} ({assignedRoomNumbers.join(', ')}).
            Remove this add-on from those rooms on the Rooms page first, or deactivate it instead.
          </div>
        ) : null}

        {errorMsg ? (
          <div
            role="alert"
            className="rounded-lg border border-destructive-border bg-destructive-subtle px-3 py-2 text-xs text-destructive"
          >
            {errorMsg}
          </div>
        ) : null}

        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleteAddon.isPending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={handleConfirm}
            disabled={deleteAddon.isPending || isAssigned}
          >
            {deleteAddon.isPending ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Deleting...
              </>
            ) : (
              'Delete add-on'
            )}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
