import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex max-w-full items-center gap-1.5 whitespace-nowrap rounded-full border align-middle leading-4 transition-colors [&_svg]:size-3 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default: 'border-primary bg-primary text-primary-foreground',
        secondary: 'border-border bg-card text-muted-foreground',
        outline: 'border-border bg-card text-foreground',
        brand: 'border-foreground bg-card text-foreground',
        success: 'border-success-border bg-success-subtle text-success-foreground',
        warning: 'border-dashed border-warning-border kos-hatch-warning text-warning-foreground',
        info: 'border-dashed border-info-border kos-hatch-info text-info-foreground',
        neutral: 'border-border bg-card text-neutral-foreground',
        destructive: 'border-destructive bg-destructive text-destructive-foreground',
        'destructive-soft': 'border-destructive-border bg-destructive-subtle text-destructive-ink',
      },
      size: {
        default: 'px-2.5 py-[3px] text-xs',
        xs: 'px-2 py-px text-xs',
      },
      font: {
        sans: '',
        mono: 'font-mono',
      },
      weight: {
        medium: 'font-medium',
        normal: 'font-normal',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
      font: 'sans',
      weight: 'medium',
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, size, font, weight, ...props }: BadgeProps) {
  return (
    <span
      data-slot="badge"
      className={cn(badgeVariants({ variant, size, font, weight }), className)}
      {...props}
    />
  );
}

/** Status dot shown before a badge label; never squashes when space is tight. */
export function BadgeDot() {
  return <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-current" />;
}

export { badgeVariants };
