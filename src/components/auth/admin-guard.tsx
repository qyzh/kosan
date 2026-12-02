'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Loader2, LogOut, RefreshCw, ShieldAlert } from 'lucide-react';
import { useAuth } from '@/components/providers/auth-provider';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { UnlinkedAccountScreen } from './unlinked-account-screen';

export function AdminGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { status, user, errorMessage, refreshAuth, logout } = useAuth();
  const [signingOut, setSigningOut] = React.useState(false);

  React.useEffect(() => {
    if (status === 'unauthenticated') {
      router.replace('/login');
    }
  }, [status, router]);

  async function handleSwitchAccount() {
    setSigningOut(true);
    try {
      await logout();
      router.replace('/login');
    } finally {
      setSigningOut(false);
    }
  }

  if (status === 'loading' || status === 'unauthenticated') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background px-4">
        <Loader2 className="size-6 animate-spin text-brand" />
        <p className="text-sm text-muted-foreground">
          {status === 'loading' ? 'Verifying session and access...' : 'Redirecting to sign in...'}
        </p>
      </div>
    );
  }

  if (status === 'tenant') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <Card tone="warning" className="w-full max-w-md">
          <CardHeader>
            <div className="mb-2 flex size-10 items-center justify-center rounded-lg bg-warning-subtle text-warning-foreground">
              <ShieldAlert className="size-5" />
            </div>
            <CardTitle>No Access to Admin Dashboard</CardTitle>
            <CardDescription>
              You are signed in as a resident ({user?.email || user?.name || 'tenant account'}).
              Only members of the <code className="font-mono text-xs">kos-admin</code> or{' '}
              <code className="font-mono text-xs">kos-staff</code> team can open the operations
              dashboard.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-xs">
            <p className="text-muted-foreground">
              If you are an admin or Penjaga Kos, sign out and sign in with your staff account, or
              ask a team owner to add your account to <code className="font-mono">kos-admin</code>{' '}
              or <code className="font-mono">kos-staff</code>.
            </p>
          </CardContent>
          <CardFooter className="flex justify-between gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => void handleSwitchAccount()}
              disabled={signingOut}
            >
              <LogOut className="size-3.5" />
              {signingOut ? 'Signing out...' : 'Sign out'}
            </Button>
            <Button size="sm" onClick={() => router.replace('/portal')}>
              Go to Resident Portal
            </Button>
          </CardFooter>
        </Card>
      </div>
    );
  }

  if (status === 'misconfigured') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <Card tone="warning" className="w-full max-w-md">
          <CardHeader>
            <div className="mb-2 flex size-10 items-center justify-center rounded-lg bg-warning-subtle text-warning-foreground">
              <AlertTriangle className="size-5" />
            </div>
            <CardTitle>Appwrite Client Not Configured</CardTitle>
            <CardDescription>
              Set <code className="font-mono text-xs">NEXT_PUBLIC_APPWRITE_ENDPOINT</code> and{' '}
              <code className="font-mono text-xs">NEXT_PUBLIC_APPWRITE_PROJECT_ID</code> in your{' '}
              <code className="font-mono text-xs">.env</code> file, then restart the Next.js server.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-xs">
            <p className="text-muted-foreground">
              Refer to <code className="font-mono">.env.example</code> for public browser configuration.
              Never place <code className="font-mono">APPWRITE_API_KEY</code> in client variables.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (status === 'unlinked') {
    return <UnlinkedAccountScreen />;
  }

  if (status === 'error') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <Card className="w-full max-w-md">
          <CardHeader>
            <div className="mb-2 flex size-10 items-center justify-center rounded-lg bg-warning-subtle text-warning-foreground">
              <AlertTriangle className="size-5" />
            </div>
            <CardTitle>Connection Error</CardTitle>
            <CardDescription>{errorMessage || 'Could not verify your Appwrite session.'}</CardDescription>
          </CardHeader>
          <CardFooter className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => router.replace('/login')}>
              Go to Sign In
            </Button>
            <Button onClick={() => void refreshAuth()}>
              <RefreshCw className="size-4" />
              Retry
            </Button>
          </CardFooter>
        </Card>
      </div>
    );
  }

  return <>{children}</>;
}
