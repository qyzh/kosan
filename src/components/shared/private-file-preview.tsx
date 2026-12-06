'use client';

import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, ExternalLink, FileText, ImageIcon, Loader2, Trash2 } from 'lucide-react';
import { getKosFile, getKosFileDownloadUrl, getKosFileViewUrl } from '@/lib/api/storage';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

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
  const [imageLoaded, setImageLoaded] = React.useState(false);

  const fileQuery = useQuery({
    queryKey: ['kos-files', fileId],
    queryFn: () => getKosFile(fileId),
    retry: false,
    // Permission and missing-file errors are already explained inline below;
    // suppress the global toast so a private attachment cannot flash
    // "Permission denied" for a resident who can still load the ticket itself.
    meta: { suppressGlobalError: true },
  });

  const viewUrl = getKosFileViewUrl(fileId);
  const downloadUrl = getKosFileDownloadUrl(fileId);
  const fileMeta = fileQuery.data;
  const isImage = fileMeta?.mimeType?.startsWith('image/') ?? false;

  React.useEffect(() => {
    setImageError(false);
    setImageLoaded(false);
  }, [fileId]);

  return (
    <div className="space-y-2.5 rounded-lg border border-border bg-card p-3 text-foreground">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2 text-xs">
          {fileQuery.isLoading ? (
            <Loader2 className="size-3.5 animate-spin text-muted-foreground" />
          ) : isImage ? (
            <ImageIcon className="size-3.5 shrink-0 text-foreground" />
          ) : (
            <FileText className="size-3.5 shrink-0 text-foreground" />
          )}
          <span className="truncate font-medium text-foreground">
            {fileMeta?.name ?? `${fallbackLabel} (${fileId})`}
          </span>
          {fileMeta?.sizeOriginal ? (
            <span className="shrink-0 font-mono text-xs text-muted-foreground">
              {formatFileSize(fileMeta.sizeOriginal)}
            </span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button variant="outline" size="xs" touch asChild>
            <a href={viewUrl} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="size-3" />
              Open
            </a>
          </Button>
          <Button variant="outline" size="xs" touch asChild>
            <a href={downloadUrl} target="_blank" rel="noopener noreferrer">
              <Download className="size-3" />
              Download
            </a>
          </Button>
          {onRemove ? (
            <Button
              type="button"
              variant="outline-destructive"
              size="xs"
              touch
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
        <p className="text-xs text-muted-foreground">
          File metadata could not be loaded from <code className="font-mono">kos-files</code> (it may
          have been removed).
        </p>
      ) : null}

      {isImage && !imageError ? (
        <div className="relative overflow-hidden rounded-md border border-border bg-card">
          {!imageLoaded ? (
            <Skeleton className="absolute inset-0 h-full w-full" />
          ) : null}
          <img
            src={viewUrl}
            alt={fileMeta?.name || alt}
            className={cn(
              'max-h-64 w-full bg-muted object-contain transition-opacity duration-300',
              imageLoaded ? 'opacity-100' : 'opacity-0'
            )}
            onLoad={() => setImageLoaded(true)}
            onError={() => setImageError(true)}
          />
        </div>
      ) : imageError ? (
        <p className="text-xs text-muted-foreground">
          Inline preview could not be loaded (use Open or Download above).
        </p>
      ) : null}
    </div>
  );
}
