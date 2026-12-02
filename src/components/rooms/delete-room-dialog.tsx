'use client';

import * as React from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useDeleteRoom } from '@/hooks/use-rooms';
import type { RoomRow } from '@/lib/types';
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

interface DeleteRoomDialogProps {
  room: RoomRow | null;
  onOpenChange: (open: boolean) => void;
}

export function DeleteRoomDialog({ room, onOpenChange }: DeleteRoomDialogProps) {
  const deleteRoom = useDeleteRoom();
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (room) setErrorMsg(null);
  }, [room]);

  async function handleConfirm(event: React.MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    if (!room) return;
    setErrorMsg(null);

    try {
      await deleteRoom.mutateAsync(room.$id);
      toast.success(`Room ${room.number} deleted.`);
      onOpenChange(false);
    } catch (error) {
      setErrorMsg(
        getAppwriteErrorMessage(
          error,
          'Could not delete room. Make sure no tenant is still linked to this room.'
        )
      );
    }
  }

  return (
    <AlertDialog open={Boolean(room)} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete room {room?.number}?</AlertDialogTitle>
          <AlertDialogDescription>
            This permanently removes room <strong className="text-foreground">{room?.number}</strong>{' '}
            from the <code className="font-mono text-xs">rooms</code> table. Rooms still assigned to
            a tenant cannot be deleted until the tenant is reassigned or detached.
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
          <AlertDialogCancel disabled={deleteRoom.isPending}>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={handleConfirm} disabled={deleteRoom.isPending}>
            {deleteRoom.isPending ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Deleting...
              </>
            ) : (
              'Delete room'
            )}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
