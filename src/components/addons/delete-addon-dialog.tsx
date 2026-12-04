'use client';

import * as React from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useDeleteAddon } from '@/hooks/use-addons';
import { parseAppError, type AppErrorInfo } from '@/lib/errors';
import type { AddonRow } from '@/lib/types';
import { FormErrorAlert } from '@/components/shared/form-error-alert';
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
  const [errorMsg, setErrorMsg] = React.useState<AppErrorInfo | null>(null);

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
        parseAppError(error, {
          context: 'addon-delete',
          fallback: 'Could not delete add-on. Unassign it from all rooms first.',
        })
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
            className="rounded-lg border border-dashed border-foreground kos-hatch-subtle px-3 py-2.5 text-xs text-foreground"
          >
            Currently assigned to {assignedRoomNumbers.length} room
            {assignedRoomNumbers.length === 1 ? '' : 's'} ({assignedRoomNumbers.join(', ')}).
            Remove this add-on from those rooms on the Rooms page first, or deactivate it instead.
          </div>
        ) : null}

        <FormErrorAlert error={errorMsg} />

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
