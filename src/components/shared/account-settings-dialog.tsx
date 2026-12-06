'use client';

import * as React from 'react';
import { Loader2, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/components/providers/auth-provider';
import { AvatarUploadField } from '@/components/shared/avatar-upload-field';
import { PasswordChangeForm } from '@/components/shared/password-change-form';
import { UserHandleSelfServiceForm } from '@/components/shared/user-handle-self-service';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { account } from '@/lib/appwrite';
import { parseAppError, type AppErrorInfo } from '@/lib/errors';

/** Account self-service for admin and penjaga_kos accounts. */
export function AccountSettingsDialog({
  triggerLabel = 'Account & Avatar',
}: {
  triggerLabel?: string;
}) {
  const { user, userHandle, refreshAuth, refreshUserHandle } = useAuth();
  const [open, setOpen] = React.useState(false);
  const [name, setName] = React.useState(user?.name ?? '');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<AppErrorInfo | string | null>(null);

  React.useEffect(() => {
    if (open) {
      setName(user?.name ?? '');
      setError(null);
    }
  }, [open, user?.name]);

  async function handleNameSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Display name is required.');
      return;
    }
    setBusy(true);
    try {
      await account.updateName(trimmed);
      await refreshAuth();
      toast.success('Display name updated.');
    } catch (caught) {
      setError(
        parseAppError(caught, {
          context: 'auth',
          fallback: 'Failed to update display name.',
        })
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleAvatarSaved() {
    await Promise.all([refreshAuth(), refreshUserHandle()]);
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="ghost" size="sm" className="mt-2 w-full">
          <UserRound className="size-3.5" />
          {triggerLabel}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Account & Profile</DialogTitle>
          <DialogDescription>
            Manage your photo, display name, login ID, and password. Changes apply to your own
            account only.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <AvatarUploadField
            avatarFileId={userHandle?.avatarFileId}
            name={user?.name}
            email={user?.email}
            onSaved={handleAvatarSaved}
          />

          <Separator />

          <form onSubmit={handleNameSubmit} className="space-y-2" noValidate>
            <Label htmlFor="account-display-name">Display name</Label>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                id="account-display-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                disabled={busy}
                maxLength={100}
              />
              <Button type="submit" size="sm" disabled={busy || !name.trim()}>
                {busy ? <Loader2 className="size-3.5 animate-spin" /> : null}
                Save name
              </Button>
            </div>
            {typeof error === 'string' ? (
              <p className="text-xs text-destructive">{error}</p>
            ) : null}
          </form>

          <Separator />

          <UserHandleSelfServiceForm />

          <Separator />

          <PasswordChangeForm />
        </div>
      </DialogContent>
    </Dialog>
  );
}
