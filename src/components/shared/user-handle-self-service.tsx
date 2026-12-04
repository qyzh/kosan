'use client';

import * as React from 'react';
import { AtSign, Check, Copy, Loader2, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/components/providers/auth-provider';
import { useUpdateOwnUserHandle } from '@/hooks/use-user-handles';
import { isValidHandleBase, parseLoginId } from '@/lib/user-handles';
import { parseAppError, type AppErrorInfo } from '@/lib/errors';
import { FormErrorAlert } from '@/components/shared/form-error-alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

function CopyLoginIdButton({ loginId }: { loginId: string }) {
  const [copied, setCopied] = React.useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(loginId);
      setCopied(true);
      toast.success(`Copied ${loginId}`);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error('Unable to copy to clipboard.');
    }
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="xs"
      onClick={handleCopy}
    >
      {copied ? (
        <>
          <Check className="size-3 text-success" />
          Copied
        </>
      ) : (
        <>
          <Copy className="size-3" />
          Copy
        </>
      )}
    </Button>
  );
}

export function UserHandleSelfServiceForm({ onSaved }: { onSaved?: () => void }) {
  const { user, userHandle, refreshUserHandle } = useAuth();
  const updateOwnHandle = useUpdateOwnUserHandle();

  const parsedCurrent = userHandle ? parseLoginId(userHandle.loginId) : null;
  const [handleBase, setHandleBase] = React.useState(parsedCurrent?.handleBase ?? '');
  const [keepTag, setKeepTag] = React.useState(true);
  const [fieldError, setFieldError] = React.useState<AppErrorInfo | string | null>(null);

  React.useEffect(() => {
    setHandleBase(parsedCurrent?.handleBase ?? '');
    setFieldError(null);
  }, [parsedCurrent?.handleBase]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFieldError(null);

    if (!user?.$id) {
      setFieldError('You must be signed in to update your User ID.');
      return;
    }

    const normalizedBase = handleBase.trim().toLowerCase();
    if (!isValidHandleBase(normalizedBase)) {
      setFieldError(
        'Handle must be 2–24 characters using a–z, 0–9, dots, underscores, or hyphens, starting with a letter or number.'
      );
      return;
    }

    try {
      const updated = await updateOwnHandle.mutateAsync({
        authUserId: user.$id,
        handleBase: normalizedBase,
        keepTag,
      });
      await refreshUserHandle();
      toast.success(`User ID updated to ${updated.loginId}`);
      setKeepTag(true);
      onSaved?.();
    } catch (error) {
      setFieldError(
        parseAppError(error, {
          context: 'handle',
          fallback: 'Failed to update User ID.',
        })
      );
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2">
        <div className="min-w-0">
          <div className="text-xs font-medium text-muted-foreground">Current User ID</div>
          <div className="truncate font-mono text-sm font-semibold text-foreground">
            {userHandle?.loginId ?? 'Provisioning after setup...'}
          </div>
        </div>
        {userHandle?.loginId ? <CopyLoginIdButton loginId={userHandle.loginId} /> : null}
      </div>

      <form onSubmit={handleSubmit} className="space-y-3" noValidate>
        <div className="space-y-1.5">
          <Label htmlFor="self-service-handle" className="text-xs">
            Customize Handle
          </Label>
          <div className="flex items-center gap-1.5">
            <Input
              id="self-service-handle"
              inputSize="default"
              font="mono"
              aria-invalid={Boolean(fieldError)}
              placeholder="e.g. budi.kos"
              value={handleBase}
              onChange={(e) => {
                setHandleBase(e.target.value);
                if (fieldError) setFieldError(null);
              }}
              disabled={updateOwnHandle.isPending}
            />
            <span className="shrink-0 rounded-md border border-border bg-muted/50 px-2.5 py-1.5 font-mono text-xs text-muted-foreground">
              #{keepTag && parsedCurrent ? parsedCurrent.tag : '???'}
            </span>
          </div>
          {typeof fieldError === 'string' ? (
            <p className="text-xs text-destructive">{fieldError}</p>
          ) : (
            <FormErrorAlert error={fieldError} />
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              className="size-3.5 rounded border-border accent-primary"
              checked={!keepTag}
              onChange={(e) => setKeepTag(!e.target.checked)}
              disabled={updateOwnHandle.isPending}
            />
            <span className="flex items-center gap-1">
              <RefreshCw className="size-3" />
              New random 3-digit tag
            </span>
          </label>

          <Button type="submit" size="sm" disabled={updateOwnHandle.isPending || !user?.$id}>
            {updateOwnHandle.isPending ? (
              <>
                <Loader2 className="size-3.5 animate-spin" />
                Saving...
              </>
            ) : (
              'Save User ID'
            )}
          </Button>
        </div>
      </form>
    </div>
  );
}

export function MyUserIdCard() {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="font-serif text-lg font-medium">
          <span className="flex items-center gap-2">
            <AtSign className="size-4 text-foreground" />
            My User ID
          </span>
        </CardTitle>
        <CardDescription>
          Use this <code className="font-mono text-xs">handle#123</code> instead of your email on
          the sign-in page.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <UserHandleSelfServiceForm />
      </CardContent>
    </Card>
  );
}

export function AdminUserIdBadgeDialog() {
  const { userHandle } = useAuth();
  const [open, setOpen] = React.useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-2 flex w-full items-center justify-between gap-2 rounded-md border border-border bg-card px-2.5 py-1.5 text-left transition-colors hover:bg-muted cursor-pointer"
        title="View or customize your login User ID"
      >
        <span className="truncate font-mono text-xs font-medium text-foreground">
          {userHandle?.loginId ?? 'Set User ID'}
        </span>
        <Badge variant="neutral" size="xs" className="shrink-0">
          User ID
        </Badge>
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>My Login User ID</DialogTitle>
            <DialogDescription>
              Sign in with your <code className="font-mono text-xs">handle#123</code> or email
              address.
            </DialogDescription>
          </DialogHeader>
          <UserHandleSelfServiceForm onSaved={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  );
}
