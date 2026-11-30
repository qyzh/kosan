'use client';

import { PrivateFilePreview } from '@/components/shared/private-file-preview';

export function TicketAttachmentPreview({ fileId }: { fileId: string }) {
  return (
    <PrivateFilePreview
      fileId={fileId}
      fallbackLabel="Attachment"
      alt="Ticket attachment"
    />
  );
}
