'use client';

import * as React from 'react';
import { KeyRound, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { changeOwnPassword } from '@/lib/api/profile';
import { parseAppError, type AppErrorInfo } from '@/lib/errors';
import { passwordChangeSchema } from '@/lib/schemas';
import { FormErrorAlert } from '@/components/shared/form-error-alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export function PasswordChangeForm({ onSaved }: { onSaved?: () => void }) {
  const [currentPassword, setCurrentPassword] = React.useState('');
  const [newPassword, setNewPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [error, setError] = React.useState<AppErrorInfo | string | null>(null);
  const [busy, setBusy] = React.useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (newPassword !== confirmPassword) {
      setError('New passwords do not match.');
      return;
    }
    const parsed = passwordChangeSchema.safeParse({ currentPassword, newPassword });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Invalid password.');
      return;
    }

    setBusy(true);
    try {
      await changeOwnPassword(parsed.data.currentPassword, parsed.data.newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast.success('Password changed.');
      onSaved?.();
    } catch (caught) {
      setError(
        parseAppError(caught, {
          context: 'auth',
          fallback: 'Failed to change password.',
        })
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3" noValidate>
      <div className="flex items-center gap-2 text-sm font-medium text-foreground">
        <KeyRound className="size-4 text-brand" />
        Change password
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="account-current-password">Current password</Label>
        <Input
          id="account-current-password"
          type="password"
          autoComplete="current-password"
          value={currentPassword}
          onChange={(event) => setCurrentPassword(event.target.value)}
          disabled={busy}
          required
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="account-new-password">New password</Label>
          <Input
            id="account-new-password"
            type="password"
            autoComplete="new-password"
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            disabled={busy}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="account-confirm-password">Confirm new password</Label>
          <Input
            id="account-confirm-password"
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            disabled={busy}
            required
          />
        </div>
      </div>
      {typeof error === 'string' ? (
        <p className="text-xs text-destructive">{error}</p>
      ) : (
        <FormErrorAlert error={error} />
      )}
      <Button type="submit" size="sm" disabled={busy}>
        {busy ? (
          <>
            <Loader2 className="size-3.5 animate-spin" />
            Changing...
          </>
        ) : (
          'Change password'
        )}
      </Button>
    </form>
  );
}
