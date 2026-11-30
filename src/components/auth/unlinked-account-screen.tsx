'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Check, Copy, Link2Off, LogOut, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/components/providers/auth-provider';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { getAppwriteErrorMessage } from '@/lib/utils';

export function UnlinkedAccountScreen() {
  const router = useRouter();
  const { user, logout, refreshAuth } = useAuth();
  const [copied, setCopied] = React.useState(false);
  const [rechecking, setRechecking] = React.useState(false);
  const [signingOut, setSigningOut] = React.useState(false);

  async function handleCopyUserId() {
    if (!user?.$id) return;
    try {
      await navigator.clipboard.writeText(user.$id);
      setCopied(true);
      toast.success('User ID copied to clipboard.');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Unable to copy automatically. Please copy the ID manually.');
    }
  }

  async function handleRecheck() {
    setRechecking(true);
    try {
      const nextStatus = await refreshAuth();
      if (nextStatus === 'authorized') {
        router.replace('/');
      } else if (nextStatus === 'tenant') {
        router.replace('/portal');
      } else if (nextStatus === 'unlinked') {
        toast.info('Your account is still not linked to a tenant room.');
      }
    } finally {
      setRechecking(false);
    }
  }

  async function handleLogout() {
    setSigningOut(true);
    try {
      await logout();
      router.replace('/login');
    } catch (error) {
      toast.error(getAppwriteErrorMessage(error, 'Failed to sign out.'));
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md border-amber-200/80">
        <CardHeader>
          <div className="mb-2 flex size-10 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
            <Link2Off className="size-5" />
          </div>
          <CardTitle>Account Not Linked Yet</CardTitle>
          <CardDescription>
            Account not linked to a room yet — contact your kos admin so they can link your
            User ID to your tenant record.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4 text-sm text-muted-foreground">
          <div className="rounded-lg border border-border bg-stone-50 px-3.5 py-2.5">
            <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
              Signed in as
            </div>
            <div className="mt-0.5 font-medium text-foreground">
              {user?.name || 'Resident User'}
            </div>
            <div className="font-mono text-xs text-muted-foreground">{user?.email}</div>
          </div>

          <div className="rounded-lg border border-border bg-card p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-foreground">Your Appwrite User ID</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 px-2.5 text-xs"
                onClick={handleCopyUserId}
                disabled={!user?.$id}
              >
                {copied ? (
                  <>
                    <Check className="size-3.5 text-emerald-700" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="size-3.5" />
                    Copy ID
                  </>
                )}
              </Button>
            </div>
            <div className="mt-2 select-all break-all rounded-md bg-stone-100 px-2.5 py-2 font-mono text-xs text-foreground">
              {user?.$id ?? '—'}
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
              Share this ID with your kos admin. Once linked in the Tenants dashboard, click{' '}
              <span className="font-medium text-foreground">Re-check access</span>.
            </p>
          </div>
        </CardContent>

        <CardFooter className="flex justify-between gap-2">
          <Button variant="outline" size="sm" onClick={handleRecheck} disabled={rechecking}>
            <RefreshCw className={`size-3.5 ${rechecking ? 'animate-spin' : ''}`} />
            {rechecking ? 'Checking...' : 'Re-check access'}
          </Button>
          <Button variant="default" size="sm" onClick={handleLogout} disabled={signingOut}>
            <LogOut className="size-3.5" />
            {signingOut ? 'Signing out...' : 'Sign out'}
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
