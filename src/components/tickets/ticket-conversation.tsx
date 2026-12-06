'use client';

import * as React from 'react';
import {
  Loader2,
  LockKeyhole,
  MessageSquareText,
  Paperclip,
  Send,
  ShieldCheck,
  StickyNote,
  UserRound,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  useSendOperatorTicketMessage,
  useSendPortalTicketMessage,
} from '@/hooks/use-tickets';
import {
  deleteKosFile,
  formatByteSize,
  formatOptimizationNote,
  TICKET_ATTACHMENT_ACCEPT,
  uploadTicketChatAttachment,
  validateTicketAttachment,
} from '@/lib/api/storage';
import { parseAppError, type AppErrorInfo } from '@/lib/errors';
import { formatDateTime } from '@/lib/format';
import { ticketMessageCreateSchema } from '@/lib/schemas';
import type { TicketMessageRow, TicketSenderRole } from '@/lib/types';
import { cn } from '@/lib/utils';
import { FormErrorAlert } from '@/components/shared/form-error-alert';
import { PrivateFilePreview } from '@/components/shared/private-file-preview';
import { SketchIllustration } from '@/components/shared/sketch-illustration';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';

const ROLE_LABELS: Record<TicketSenderRole, string> = {
  tenant: 'Resident',
  admin: 'Admin',
  staff: 'Penjaga Kos',
};

interface TicketConversationProps {
  ticketId: string;
  residentUserId: string;
  messages: TicketMessageRow[];
  mode: 'operator' | 'resident';
  isLoading: boolean;
  isClosed: boolean;
}

function MessageBubble({ message, mode }: { message: TicketMessageRow; mode: TicketConversationProps['mode'] }) {
  const isTenant = message.senderRole === 'tenant';
  const isInternal = Boolean(message.isInternal);

  return (
    <div className={cn('flex w-full', isTenant ? 'justify-start' : 'justify-end')}>
      <div className={cn('max-w-[88%] space-y-2 sm:max-w-[75%]')}>
        <div className={cn('flex flex-wrap items-center gap-1.5', isTenant ? '' : 'justify-end')}>
          {isInternal ? (
            <LockKeyhole className="size-3.5 text-foreground" />
          ) : isTenant ? (
            <UserRound className="size-3.5 text-muted-foreground" />
          ) : (
            <ShieldCheck className="size-3.5 text-foreground" />
          )}
          <span className="text-xs font-semibold text-foreground">
            {message.senderName || ROLE_LABELS[message.senderRole]}
          </span>
          <Badge variant={isInternal ? 'neutral' : isTenant ? 'outline' : 'default'} size="xs">
            {isInternal ? 'Internal note' : ROLE_LABELS[message.senderRole]}
          </Badge>
          <span className="text-xs text-muted-foreground">
            {formatDateTime(message.$createdAt)}
          </span>
        </div>
        <div
          className={cn(
            'rounded-lg border p-3 text-sm whitespace-pre-wrap break-words kos-paper-shadow',
            isInternal
              ? 'border-dashed border-foreground kos-hatch-subtle text-foreground'
              : isTenant
                ? 'border-foreground bg-card text-foreground'
                : 'border-primary bg-primary text-primary-foreground'
          )}
        >
          {message.body ? <p>{message.body}</p> : null}
          {message.attachmentFileId ? (
            <div className={cn(message.body ? 'mt-3' : '')}>
              <PrivateFilePreview
                fileId={message.attachmentFileId}
                fallbackLabel="Chat attachment"
                alt="Ticket chat attachment"
              />
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function TicketConversation({
  ticketId,
  residentUserId,
  messages,
  mode,
  isLoading,
  isClosed,
}: TicketConversationProps) {
  const isOperator = mode === 'operator';
  const sendPortalMessage = useSendPortalTicketMessage(ticketId);
  const sendOperatorMessage = useSendOperatorTicketMessage(ticketId);
  const sendMessage = isOperator ? sendOperatorMessage : sendPortalMessage;

  const [body, setBody] = React.useState('');
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [composerMode, setComposerMode] = React.useState<'reply' | 'internal'>('reply');
  const [errors, setErrors] = React.useState<{ body?: string; attachment?: string }>({});
  const [submitError, setSubmitError] = React.useState<AppErrorInfo | null>(null);
  const [uploading, setUploading] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const bottomRef = React.useRef<HTMLDivElement | null>(null);

  const visibleMessages = React.useMemo(() => {
    const sorted = [...messages].sort((a, b) => a.$createdAt.localeCompare(b.$createdAt));
    return isOperator ? sorted : sorted.filter((message) => !message.isInternal);
  }, [messages, isOperator]);

  React.useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [visibleMessages.length]);

  function clearSelectedFile() {
    setSelectedFile(null);
    setErrors((prev) => ({ ...prev, attachment: undefined }));
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    if (!file) {
      clearSelectedFile();
      return;
    }
    const validationError = validateTicketAttachment(file);
    if (validationError) {
      setSelectedFile(null);
      setErrors((prev) => ({ ...prev, attachment: validationError }));
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    setSelectedFile(file);
    setErrors((prev) => ({ ...prev, attachment: undefined }));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError(null);

    const isInternal = isOperator && composerMode === 'internal';
    const parsed = ticketMessageCreateSchema.safeParse({
      body,
      attachmentFileId: selectedFile ? 'pending' : null,
      isInternal,
    });
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      setErrors({
        body: issue?.path[0] === 'body' ? issue.message : undefined,
      });
      return;
    }
    setErrors({});

    let attachmentFileId: string | null = null;
    let optimizationSummary: string | null = null;
    if (selectedFile) {
      setUploading(true);
      try {
        const uploaded = await uploadTicketChatAttachment(selectedFile, residentUserId, {
          onOptimized: (result) => {
            optimizationSummary = formatOptimizationNote(result);
          },
        });
        attachmentFileId = uploaded.$id;
      } catch (error) {
        setUploading(false);
        setSubmitError(
          parseAppError(error, {
            context: 'storage',
            fallback: 'Failed to upload the attachment. Try a smaller image or PDF.',
          })
        );
        return;
      }
      setUploading(false);
    }

    try {
      await sendMessage.mutateAsync({
        body: parsed.data.body,
        attachmentFileId,
        isInternal,
      });
      setBody('');
      clearSelectedFile();
      const baseToast = isInternal ? 'Internal note added' : 'Reply sent';
      toast.success(
        optimizationSummary ? `${baseToast} (${optimizationSummary}).` : `${baseToast}.`
      );
    } catch (error) {
      if (attachmentFileId) {
        void deleteKosFile(attachmentFileId).catch(() => undefined);
      }
      setSubmitError(
        parseAppError(error, {
          context: 'ticket',
          fallback: 'Failed to send your reply. Please try again.',
        })
      );
    }
  }

  const isBusy = uploading || sendMessage.isPending;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MessageSquareText className="size-4 text-foreground" />
          <h2 className="font-serif text-lg font-medium text-foreground">Conversation</h2>
        </div>
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span className="size-1.5 rounded-full bg-foreground kos-brand-pulse" />
          Live updates
        </div>
      </div>

      <div className="space-y-4 rounded-lg border border-border bg-card p-4">
        {isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-16 w-3/4" />
            <Skeleton className="h-16 w-2/3" />
          </div>
        ) : visibleMessages.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-8 text-center">
            <SketchIllustration
              name="empty-tickets"
              alt="Graphite sketch of an open notebook and pencil"
              size="sm"
            />
            <p className="font-serif text-base font-medium text-foreground">No messages yet</p>
            <p className="max-w-sm text-xs text-muted-foreground">
              {isOperator
                ? 'Reply to the resident or leave an internal note to start the conversation.'
                : 'Send a reply below if you need to add more detail to your request.'}
            </p>
          </div>
        ) : (
          visibleMessages.map((message) => (
            <MessageBubble key={message.$id} message={message} mode={mode} />
          ))
        )}
        <div ref={bottomRef} />
      </div>

      {!isOperator && isClosed ? (
        <div className="rounded-lg border border-dashed border-foreground kos-hatch-subtle p-4 text-sm text-foreground">
          <div className="flex items-center gap-2 font-semibold">
            <LockKeyhole className="size-4" />
            This ticket is closed
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Replies are disabled. Contact the kos admin if you need this ticket reopened.
          </p>
        </div>
      ) : null}

      {isOperator ? (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant={composerMode === 'reply' ? 'default' : 'outline'}
            onClick={() => setComposerMode('reply')}
            disabled={isBusy}
          >
            <Send className="size-3.5" />
            Reply to tenant
          </Button>
          <Button
            type="button"
            size="sm"
            variant={composerMode === 'internal' ? 'default' : 'outline'}
            onClick={() => setComposerMode('internal')}
            disabled={isBusy}
          >
            <StickyNote className="size-3.5" />
            Internal note
          </Button>
          {composerMode === 'internal' ? (
            <span className="text-xs text-muted-foreground">
              Only admin and staff can see internal notes.
            </span>
          ) : null}
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-3" noValidate>
        <FormErrorAlert error={submitError} />

        {isOperator && composerMode === 'internal' ? (
          <p className="rounded-md border border-dashed border-foreground kos-hatch-subtle px-3 py-2 text-xs text-foreground">
            Internal notes are hidden from residents and do not mark the ticket as awaiting admin
            action.
          </p>
        ) : null}

        <div className="space-y-1.5">
          <Label htmlFor="ticket-reply-body">
            {isOperator && composerMode === 'internal' ? 'Internal note' : 'Your message'}
          </Label>
          <Textarea
            id="ticket-reply-body"
            rows={3}
            placeholder={
              isOperator && composerMode === 'internal'
                ? 'Note for the team (not visible to the resident)...'
                : 'Write a reply...'
            }
            value={body}
            onChange={(event) => {
              setBody(event.target.value);
              if (errors.body) setErrors((prev) => ({ ...prev, body: undefined }));
            }}
            disabled={!isOperator && isClosed}
            aria-invalid={Boolean(errors.body)}
          />
          {errors.body ? <p className="text-xs text-destructive">{errors.body}</p> : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="ticket-reply-file">Photo / file (optional)</Label>
          <div className="flex items-center gap-2">
            <Input
              ref={fileInputRef}
              id="ticket-reply-file"
              type="file"
              accept={TICKET_ATTACHMENT_ACCEPT}
              onChange={handleFileChange}
              disabled={(!isOperator && isClosed) || isBusy}
              inputSize="sm"
            />
            {selectedFile ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                touch
                onClick={clearSelectedFile}
                disabled={isBusy}
                aria-label="Remove attachment"
              >
                <X className="size-4" />
              </Button>
            ) : null}
          </div>
          {selectedFile ? (
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Paperclip className="size-3" />
              {selectedFile.name} ({formatByteSize(selectedFile.size)})
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">
              JPG, PNG, WEBP, GIF, or PDF (max 5 MB). Photos are auto-optimized to HD; you can
              attach a file without writing text.
            </p>
          )}
          {errors.attachment ? (
            <p className="text-xs text-destructive">{errors.attachment}</p>
          ) : null}
        </div>

        <div className="flex justify-end">
          <Button type="submit" disabled={isBusy || (!isOperator && isClosed)}>
            {isBusy ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                {uploading ? 'Uploading...' : 'Sending...'}
              </>
            ) : isOperator && composerMode === 'internal' ? (
              <>
                <StickyNote className="size-4" />
                Save internal note
              </>
            ) : (
              <>
                <Send className="size-4" />
                Send reply
              </>
            )}
          </Button>
        </div>
      </form>
    </div>
  );
}
