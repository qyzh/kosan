'use client';

import * as React from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useDeleteTicket } from '@/hooks/use-tickets';
import { deleteTicketAttachment } from '@/lib/api/storage';
import { parseAppError, type AppErrorInfo } from '@/lib/errors';
import type { TicketRow } from '@/lib/types';
import { FormErrorAlert } from '@/components/shared/form-error-alert';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';

interface DeleteTicketDialogProps {
  ticket: TicketRow | null;
  onOpenChange: (open: boolean) => void;
}

export function DeleteTicketDialog({ ticket, onOpenChange }: DeleteTicketDialogProps) {
  const deleteTicket = useDeleteTicket();
  const [errorMsg, setErrorMsg] = React.useState<AppErrorInfo | null>(null);

  React.useEffect(() => {
    if (ticket) setErrorMsg(null);
  }, [ticket]);

  async function handleConfirmDelete() {
    if (!ticket) return;
    setErrorMsg(null);
    try {
      await deleteTicket.mutateAsync(ticket.$id);
      if (ticket.attachmentFileId) {
        try {
          await deleteTicketAttachment(ticket.attachmentFileId);
        } catch {
          // Best-effort cleanup of attachment; ticket row is already deleted.
        }
      }
      toast.success(`Ticket "${ticket.title}" deleted.`);
      onOpenChange(false);
    } catch (error) {
      setErrorMsg(
        parseAppError(error, {
          context: 'ticket',
          fallback: 'Failed to delete ticket.',
        })
      );
    }
  }

  return (
    <AlertDialog open={Boolean(ticket)} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete ticket?</AlertDialogTitle>
          <AlertDialogDescription>
            This permanently removes{' '}
            <span className="font-medium text-foreground">{ticket?.title}</span>
            {ticket?.attachmentFileId ? ' and its attachment file' : ''}. This action cannot be
            undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <FormErrorAlert error={errorMsg} />
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleteTicket.isPending}>Cancel</AlertDialogCancel>
          <Button
            variant="destructive"
            onClick={handleConfirmDelete}
            disabled={deleteTicket.isPending}
          >
            {deleteTicket.isPending ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Deleting...
              </>
            ) : (
              'Delete ticket'
            )}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
