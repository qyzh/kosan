import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const noticeBarVariants = cva('transition-colors', {
  variants: {
    category: {
      urgent: 'border-destructive-border bg-destructive-subtle text-destructive-ink',
      maintenance:
        'border-dashed border-warning-border kos-hatch-warning text-warning-foreground',
      info: 'border-dashed border-info-border kos-hatch-info text-info-foreground',
      general: 'border-border bg-card text-foreground',
    },
    surface: {
      banner: 'border-b px-4 py-2.5 sm:px-6 scroll-mt-20',
      preview: 'rounded-md border px-3 py-2.5',
    },
  },
  defaultVariants: {
    category: 'general',
    surface: 'banner',
  },
});

export interface NoticeBarProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof noticeBarVariants> {}

export function NoticeBarItem({
  className,
  category,
  surface,
  ...props
}: NoticeBarProps) {
  return (
    <div
      data-slot="notice-bar-item"
      className={cn(noticeBarVariants({ category, surface }), className)}
      {...props}
    />
  );
}

const noticeNoteVariants = cva(
  'relative overflow-hidden rounded-lg border bg-card p-3.5 pl-4 text-card-foreground scroll-mt-20 transition-shadow duration-300 motion-reduce:transition-none focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
  {
    variants: {
      category: {
        urgent: 'border-destructive-border',
        maintenance: 'border-dashed border-warning-border',
        info: 'border-dashed border-info-border',
        general: 'border-border',
      },
      highlighted: {
        true: 'ring-2 ring-ring ring-offset-2 ring-offset-background',
        false: '',
      },
    },
    defaultVariants: {
      category: 'general',
      highlighted: false,
    },
  }
);

const noticeNoteStripeVariants = cva('absolute inset-y-0 left-0 w-1.5', {
  variants: {
    category: {
      urgent: 'bg-destructive',
      maintenance: 'border-r border-warning-border kos-hatch-warning',
      info: 'border-r border-info-border kos-hatch-info',
      general: 'border-r border-border kos-hatch',
    },
  },
  defaultVariants: {
    category: 'general',
  },
});

export interface NoticeBoardNoteProps
  extends React.HTMLAttributes<HTMLElement>,
    VariantProps<typeof noticeNoteVariants> {}

export function NoticeBoardNote({
  className,
  category,
  highlighted,
  children,
  ...props
}: NoticeBoardNoteProps) {
  return (
    <article
      data-slot="notice-board-note"
      className={cn(noticeNoteVariants({ category, highlighted }), className)}
      {...props}
    >
      <span aria-hidden="true" className={noticeNoteStripeVariants({ category })} />
      {children}
    </article>
  );
}

export { noticeBarVariants, noticeNoteVariants };
