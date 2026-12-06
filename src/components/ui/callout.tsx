import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

/**
 * Tinted notice surface for inline alerts, notices and status tiles.
 *
 * Colour is never the only cue: warning/info keep the dashed border + hatch
 * (mirrored direction for info), destructive/success are solid-bordered, and
 * callers keep their icon / heading text. `neutral` is the plain graphite
 * hatch for non-status notes.
 */
const calloutVariants = cva('rounded-lg border text-xs', {
  variants: {
    size: {
      sm: 'px-3 py-2',
      md: 'px-3 py-2.5',
      lg: 'p-3',
      tile: 'px-4 py-3',
    },
    layout: {
      block: '',
      stack: 'space-y-2',
      row: 'flex items-start gap-2',
      split: 'flex items-center justify-between gap-2',
    },
    raised: {
      false: '',
      true: 'kos-paper-shadow',
    },
    enter: {
      false: '',
      true: 'kos-item-enter',
    },
    variant: {
      neutral: 'border-dashed border-foreground kos-hatch-subtle text-foreground',
      info: 'border-dashed border-info-border kos-hatch-info text-info-foreground',
      warning: 'border-dashed border-warning-border kos-hatch-warning text-warning-foreground',
      success: 'border-success-border bg-success-subtle text-success-foreground',
      destructive: 'border-destructive-border bg-destructive-subtle text-destructive-ink',
    },
  },
  defaultVariants: {
    variant: 'neutral',
    size: 'md',
    layout: 'block',
    raised: false,
    enter: false,
  },
});

export interface CalloutProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof calloutVariants> {}

export function Callout({
  className,
  variant,
  size,
  layout,
  raised,
  enter,
  ...props
}: CalloutProps) {
  return (
    <div
      data-slot="callout"
      className={cn(calloutVariants({ variant, size, layout, raised, enter }), className)}
      {...props}
    />
  );
}

/** Square icon tile used in guard / error screens, tinted to match its Callout. */
const calloutIconVariants = cva(
  'mb-2 flex size-10 items-center justify-center rounded-lg border',
  {
    variants: {
      variant: {
        neutral: 'border-dashed border-foreground kos-hatch-subtle text-foreground',
        info: 'border-dashed border-info-border kos-hatch-info text-info',
        warning: 'border-dashed border-warning-border kos-hatch-warning text-warning',
        success: 'border-success-border bg-success-subtle text-success',
        destructive: 'border-destructive-border bg-destructive-subtle text-destructive',
      },
    },
    defaultVariants: {
      variant: 'neutral',
    },
  }
);

export interface CalloutIconProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof calloutIconVariants> {}

export function CalloutIcon({ className, variant, ...props }: CalloutIconProps) {
  return (
    <div
      data-slot="callout-icon"
      className={cn(calloutIconVariants({ variant }), className)}
      {...props}
    />
  );
}

export { calloutVariants, calloutIconVariants };
