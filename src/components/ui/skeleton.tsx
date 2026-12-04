import * as React from 'react';
import { cn } from '@/lib/utils';

export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="skeleton"
      className={cn('kos-shimmer rounded-md border border-border/50 bg-card', className)}
      {...props}
    />
  );
}
