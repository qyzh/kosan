'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Loader2, RefreshCw } from 'lucide-react';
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
import { UnlinkedAccountScreen } from './unlinked-account-screen';

export function PortalGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { status, errorMessage, refreshAuth } = useAuth();

  React.useEffect(() => {
    if (status === 'unauthenticated') {
      router.replace('/login');
    } else if (status === 'authorized' || status === 'staff') {
      router.replace('/');
    }
  }, [status, router]);

  if (
    status === 'loading' ||
    status === 'unauthenticated' ||
    status === 'authorized' ||
    status === 'staff'
  ) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background px-4">
        <Loader2 className="size-6 animate-spin text-brand" />
        <p className="text-sm text-muted-foreground">
          {status === 'loading'
            ? 'Loading resident portal...'
            : status === 'authorized' || status === 'staff'
              ? 'Redirecting to operations dashboard...'
              : 'Redirecting to sign in...'}
        </p>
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
            <CardDescription>
              {errorMessage || 'Could not verify your Appwrite session.'}
            </CardDescription>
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
