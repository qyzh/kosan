'use client';

import * as React from 'react';
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { toast } from 'sonner';
import { parseAppError } from '@/lib/errors';

export const SESSION_EXPIRED_EVENT = 'kosan:session-expired';

export function QueryProvider({ children }: { children: React.ReactNode }) {
  const lastAuthNoticeRef = React.useRef(0);

  const handleGlobalError = React.useCallback((error: unknown, meta?: Record<string, unknown>) => {
    // Queries with an inline error UI can opt out of the global no-access toast.
    if (meta?.suppressGlobalError === true) return;

    const info = parseAppError(error);
    if (!info.isNoAccess) return;

    const now = Date.now();
    if (now - lastAuthNoticeRef.current < 4000) return;
    lastAuthNoticeRef.current = now;

    if (info.kind === 'SESSION_EXPIRED') {
      toast.error(`${info.title}: ${info.message}`);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT));
      }
      return;
    }

    if (info.kind === 'NO_ACCESS') {
      toast.error(`${info.title}: ${info.message}`);
    }
  }, []);

  const [queryClient] = React.useState(
    () =>
      new QueryClient({
        queryCache: new QueryCache({
          onError: (error, query) => handleGlobalError(error, query.meta),
        }),
        mutationCache: new MutationCache({
          onError: (error) => handleGlobalError(error),
        }),
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      })
  );

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
