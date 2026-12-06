import { Building2 } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface LoadingScreenProps {
  label?: string;
  className?: string;
}

export function LoadingScreen({ label = 'Loading...', className }: LoadingScreenProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'kos-item-enter flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-4',
        className
      )}
    >
      <div className="kos-brand-pulse flex size-12 items-center justify-center rounded-xl border border-primary bg-primary text-primary-foreground kos-paper-shadow">
        <Building2 className="size-6" />
      </div>
      <p className="text-sm text-muted-foreground">{label}</p>
      <div className="h-1.5 w-32 overflow-hidden rounded-full border border-border bg-card">
        <div className="kos-loading-bar h-full rounded-full bg-primary" />
      </div>
    </div>
  );
}
