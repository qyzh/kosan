'use client';

import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, ExternalLink, FileText, ImageIcon, Loader2 } from 'lucide-react';
import {
  getTicketAttachmentDownloadUrl,
  getTicketAttachmentFile,
  getTicketAttachmentViewUrl,
} from '@/lib/api/storage';
import { Button } from '@/components/ui/button';

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function TicketAttachmentPreview({ fileId }: { fileId: string }) {
  const [imageError, setImageError] = React.useState(false);

  const fileQuery = useQuery({
    queryKey: ['kos-files', fileId],
    queryFn: () => getTicketAttachmentFile(fileId),
    retry: false,
  });

  const viewUrl = getTicketAttachmentViewUrl(fileId);
  const downloadUrl = getTicketAttachmentDownloadUrl(fileId);
  const fileMeta = fileQuery.data;
  const isImage = fileMeta?.mimeType?.startsWith('image/') ?? false;

  React.useEffect(() => {
    setImageError(false);
  }, [fileId]);

  return (
    <div className="rounded-lg border border-border bg-stone-50/70 p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2 text-xs">
          {fileQuery.isLoading ? (
            <Loader2 className="size-3.5 animate-spin text-muted-foreground" />
          ) : isImage ? (
            <ImageIcon className="size-3.5 shrink-0 text-teal-700" />
          ) : (
            <FileText className="size-3.5 shrink-0 text-teal-700" />
          )}
          <span className="truncate font-medium text-foreground">
            {fileMeta?.name ?? `Attachment (${fileId})`}
          </span>
          {fileMeta?.sizeOriginal ? (
            <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
              {formatFileSize(fileMeta.sizeOriginal)}
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-1.5">
          <Button variant="outline" size="sm" className="h-7 px-2.5 text-xs bg-card" asChild>
            <a href={viewUrl} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="size-3" />
              Open
            </a>
          </Button>
          <Button variant="outline" size="sm" className="h-7 px-2.5 text-xs bg-card" asChild>
            <a href={downloadUrl} target="_blank" rel="noopener noreferrer">
              <Download className="size-3" />
              Download
            </a>
          </Button>
        </div>
      </div>

      {isImage && !imageError ? (
        <div className="overflow-hidden rounded-md border border-border bg-card">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={viewUrl}
            alt={fileMeta?.name || 'Ticket attachment'}
            className="max-h-64 w-full object-contain bg-stone-100"
            onError={() => setImageError(true)}
          />
        </div>
      ) : imageError ? (
        <p className="text-[11px] text-muted-foreground">
          Inline preview could not be loaded (use Open or Download above).
        </p>
      ) : null}
    </div>
  );
}
