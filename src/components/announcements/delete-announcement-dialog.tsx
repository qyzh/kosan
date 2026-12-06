'use client';

import * as React from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useDeleteAnnouncement } from '@/hooks/use-announcements';
import { parseAppError, type AppErrorInfo } from '@/lib/errors';
import type { AnnouncementRow } from '@/lib/types';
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

interface DeleteAnnouncementDialogProps {
  announcement: AnnouncementRow | null;
  onOpenChange: (open: boolean) => void;
}

export function DeleteAnnouncementDialog({
  announcement,
  onOpenChange,
}: DeleteAnnouncementDialogProps) {
  const deleteAnnouncement = useDeleteAnnouncement();
  const [errorMsg, setErrorMsg] = React.useState<AppErrorInfo | null>(null);

  React.useEffect(() => {
    if (announcement) setErrorMsg(null);
  }, [announcement]);

  async function handleConfirmDelete() {
    if (!announcement) return;
    setErrorMsg(null);
    try {
      await deleteAnnouncement.mutateAsync(announcement.$id);
      toast.success(`Announcement "${announcement.title}" deleted.`);
      onOpenChange(false);
    } catch (error) {
      setErrorMsg(
        parseAppError(error, {
          context: 'announcement',
          fallback: 'Failed to delete announcement.',
        })
      );
    }
  }

  return (
    <AlertDialog open={Boolean(announcement)} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete announcement?</AlertDialogTitle>
          <AlertDialogDescription>
            This permanently removes{' '}
            <span className="font-medium text-foreground">{announcement?.title}</span> from the
            board and resident portal. This action cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <FormErrorAlert error={errorMsg} />
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleteAnnouncement.isPending}>Cancel</AlertDialogCancel>
          <Button
            variant="destructive"
            onClick={handleConfirmDelete}
            disabled={deleteAnnouncement.isPending}
          >
            {deleteAnnouncement.isPending ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Deleting...
              </>
            ) : (
              'Delete announcement'
            )}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
