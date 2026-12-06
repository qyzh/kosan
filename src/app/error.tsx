'use client';

import Link from 'next/link';
import { AlertTriangle, Home, RefreshCw } from 'lucide-react';
import { parseAppError } from '@/lib/errors';
import { Button } from '@/components/ui/button';
import { CalloutIcon } from '@/components/ui/callout';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

export default function AppErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const info = parseAppError(error, {
    fallback: 'Something went wrong while loading this page.',
  });

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card tone="destructive" className="w-full max-w-md">
        <CardHeader>
          <CalloutIcon variant="destructive">
            <AlertTriangle className="size-5" />
          </CalloutIcon>
          <CardTitle>{info.title}</CardTitle>
          <CardDescription>{info.message}</CardDescription>
        </CardHeader>

        {info.actionHint || error.digest ? (
          <CardContent className="space-y-2 text-xs">
            {info.actionHint ? <p className="text-muted-foreground">{info.actionHint}</p> : null}
            {error.digest ? (
              <p className="font-mono text-muted-foreground">Error ID: {error.digest}</p>
            ) : null}
          </CardContent>
        ) : null}

        <CardFooter className="flex justify-end gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link href="/">
              <Home className="size-3.5" />
              Overview
            </Link>
          </Button>
          <Button size="sm" onClick={() => reset()}>
            <RefreshCw className="size-3.5" />
            Try again
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
