'use client';

import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, ExternalLink, FileText, ImageIcon, Loader2, Trash2 } from 'lucide-react';
import { getKosFile, getKosFileDownloadUrl, getKosFileViewUrl } from '@/lib/api/storage';
import { Button } from '@/components/ui/button';

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export interface PrivateFilePreviewProps {
  fileId: string;
  fallbackLabel?: string;
  alt?: string;
  onRemove?: () => void;
  removeLabel?: string;
  removing?: boolean;
}

export function PrivateFilePreview({
  fileId,
  fallbackLabel = 'Attachment',
  alt = 'Private file preview',
  onRemove,
  removeLabel = 'Remove',
  removing = false,
}: PrivateFilePreviewProps) {
  const [imageError, setImageError] = React.useState(false);

  const fileQuery = useQuery({
    queryKey: ['kos-files', fileId],
    queryFn: () => getKosFile(fileId),
    retry: false,
  });

  const viewUrl = getKosFileViewUrl(fileId);
  const downloadUrl = getKosFileDownloadUrl(fileId);
  const fileMeta = fileQuery.data;
  const isImage = fileMeta?.mimeType?.startsWith('image/') ?? false;

  React.useEffect(() => {
    setImageError(false);
  }, [fileId]);

  return (
    <div className="space-y-2.5 rounded-lg border border-border bg-stone-50/70 p-3">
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
            {fileMeta?.name ?? `${fallbackLabel} (${fileId})`}
          </span>
          {fileMeta?.sizeOriginal ? (
            <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
              {formatFileSize(fileMeta.sizeOriginal)}
            </span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button variant="outline" size="sm" className="h-7 bg-card px-2.5 text-xs" asChild>
            <a href={viewUrl} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="size-3" />
              Open
            </a>
          </Button>
          <Button variant="outline" size="sm" className="h-7 bg-card px-2.5 text-xs" asChild>
            <a href={downloadUrl} target="_blank" rel="noopener noreferrer">
              <Download className="size-3" />
              Download
            </a>
          </Button>
          {onRemove ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 bg-card px-2.5 text-xs text-red-700 hover:bg-red-50 hover:text-red-800"
              onClick={onRemove}
              disabled={removing}
            >
              <Trash2 className="size-3" />
              {removeLabel}
            </Button>
          ) : null}
        </div>
      </div>

      {fileQuery.isError ? (
        <p className="text-[11px] text-amber-800">
          File metadata could not be loaded from <code className="font-mono">kos-files</code> (it may
          have been removed).
        </p>
      ) : null}

      {isImage && !imageError ? (
        <div className="overflow-hidden rounded-md border border-border bg-card">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={viewUrl}
            alt={fileMeta?.name || alt}
            className="max-h-64 w-full bg-stone-100 object-contain"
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
