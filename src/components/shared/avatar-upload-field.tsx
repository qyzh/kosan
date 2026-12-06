'use client';

import * as React from 'react';
import { Loader2, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/components/providers/auth-provider';
import { AccountAvatar } from '@/components/shared/account-avatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { readPrefsAvatarFileId, updateAccountAvatar } from '@/lib/api/profile';
import {
  AVATAR_ACCEPT,
  deleteAccountAvatar,
  formatOptimizationNote,
  uploadAccountAvatar,
  validateAvatarFile,
} from '@/lib/api/storage';
import { parseAppError } from '@/lib/errors';

export interface AvatarUploadFieldProps {
  avatarFileId?: string | null;
  name?: string | null;
  email?: string | null;
  onSaved?: (fileId: string | null, warning?: string) => void | Promise<void>;
}

/** Upload, replace, or remove the signed-in user's avatar from `kos-files`. */
export function AvatarUploadField({
  avatarFileId,
  name,
  email,
  onSaved,
}: AvatarUploadFieldProps) {
  const { user, userHandle } = useAuth();
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const [fileId, setFileId] = React.useState<string | null | undefined>(avatarFileId);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [optimizationNote, setOptimizationNote] = React.useState<string | null>(null);

  React.useEffect(() => {
    setFileId(avatarFileId);
  }, [avatarFileId]);

  const effectiveFileId =
    fileId !== undefined
      ? fileId
      : (userHandle?.avatarFileId ?? readPrefsAvatarFileId(user?.prefs));

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setError(null);

    const validationError = validateAvatarFile(file);
    if (validationError) {
      setError(validationError);
      event.target.value = '';
      return;
    }
    if (!user?.$id) {
      setError('You must be signed in to change your avatar.');
      event.target.value = '';
      return;
    }

    setBusy(true);
    setOptimizationNote(null);
    let uploadedFileId: string | null = null;
    let optimizationSummary: string | null = null;
    try {
      const uploaded = await uploadAccountAvatar(file, user.$id, {
        onOptimized: (result) => {
          optimizationSummary = formatOptimizationNote(result);
        },
      });
      uploadedFileId = uploaded.$id;
      const result = await updateAccountAvatar(uploaded.$id);
      setFileId(uploaded.$id);
      if (optimizationSummary) {
        setOptimizationNote(optimizationSummary);
      }
      if (effectiveFileId && effectiveFileId !== uploaded.$id) {
        try {
          await deleteAccountAvatar(effectiveFileId, user.$id);
        } catch {
          // Old file cleanup is best effort; the pointer has already moved.
        }
      }
      toast.success(
        optimizationSummary ? `Avatar updated (${optimizationSummary}).` : 'Avatar updated.'
      );
      if (result.warning) toast.warning(result.warning);
      await onSaved?.(uploaded.$id, result.warning);
    } catch (caught) {
      if (uploadedFileId) {
        try {
          await deleteAccountAvatar(uploadedFileId, user.$id);
        } catch {
          // Best-effort rollback when updating the avatar pointer fails.
        }
      }
      setError(
        parseAppError(caught, {
          context: 'storage',
          fallback: 'Failed to upload avatar.',
        }).message
      );
    } finally {
      setBusy(false);
      event.target.value = '';
    }
  }

  async function handleRemove() {
    if (!effectiveFileId || !user?.$id) return;
    setBusy(true);
    setError(null);
    setOptimizationNote(null);
    const removedId = effectiveFileId;
    try {
      await updateAccountAvatar(null);
      try {
        await deleteAccountAvatar(removedId, user.$id);
      } catch {
        // Removal from storage is best effort; the pointer is already cleared.
      }
      setFileId(null);
      toast.success('Avatar removed.');
      await onSaved?.(null);
    } catch (caught) {
      setError(
        parseAppError(caught, {
          context: 'storage',
          fallback: 'Failed to remove avatar.',
        }).message
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3 rounded-lg border border-border bg-muted/40 p-3">
      <div className="flex items-center gap-3">
        <AccountAvatar
          avatarFileId={effectiveFileId}
          name={name}
          email={email}
          size="lg"
        />
        <div className="min-w-0 space-y-1">
          <div className="text-sm font-medium text-foreground">Profile photo</div>
          <div className="text-xs text-muted-foreground">
            JPG, PNG, or WEBP up to 2 MB (auto-optimized to 512px WebP). Visible to signed-in Kosan
            Desk users.
          </div>
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="account-avatar-file">Upload or change avatar</Label>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            ref={inputRef}
            id="account-avatar-file"
            type="file"
            accept={AVATAR_ACCEPT}
            onChange={handleFileChange}
            disabled={busy}
            inputSize="sm"
          />
          {effectiveFileId ? (
            <Button
              type="button"
              variant="outline-destructive"
              size="sm"
              touch
              onClick={handleRemove}
              disabled={busy}
            >
              {busy ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Trash2 className="size-3.5" />
              )}
              Remove
            </Button>
          ) : null}
        </div>
        {busy ? (
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Loader2 className="size-3 animate-spin" />
            Saving avatar...
          </p>
        ) : optimizationNote ? (
          <p className="text-xs text-muted-foreground">Last upload {optimizationNote}.</p>
        ) : null}
        {error ? <p className="text-xs text-destructive">{error}</p> : null}
      </div>
    </div>
  );
}
