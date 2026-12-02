import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full border transition-colors',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-primary text-primary-foreground',
        secondary: 'border-transparent bg-secondary text-secondary-foreground',
        outline: 'border-border bg-card text-foreground',
        brand: 'border-brand-border bg-brand-subtle text-brand-foreground',
        success: 'border-success-border bg-success-subtle text-success-foreground',
        warning: 'border-warning-border bg-warning-subtle text-warning-foreground',
        info: 'border-info-border bg-info-subtle text-info-foreground',
        neutral: 'border-border bg-muted text-secondary-foreground',
        destructive: 'border-destructive-border bg-destructive-subtle text-destructive',
      },
      size: {
        default: 'px-2.5 py-0.5 text-xs',
        xs: 'px-1.5 py-0 text-xs',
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

export { badgeVariants };
