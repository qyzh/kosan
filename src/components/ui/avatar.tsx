'use client';

import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Avatar as AvatarPrimitive } from 'radix-ui';
import { cn } from '@/lib/utils';

export function Avatar({
  className,
  ...props
}: React.ComponentProps<typeof AvatarPrimitive.Root>) {
  return (
    <AvatarPrimitive.Root
      data-slot="avatar"
      className={cn(
        'relative flex size-8 shrink-0 overflow-hidden rounded-full',
        className
      )}
      {...props}
    />
  );
}

export function AvatarImage({
  className,
  ...props
}: React.ComponentProps<typeof AvatarPrimitive.Image>) {
  return (
    <AvatarPrimitive.Image
      data-slot="avatar-image"
      className={cn('aspect-square size-full object-cover', className)}
      {...props}
    />
  );
}

const avatarFallbackVariants = cva(
  'flex size-full items-center justify-center rounded-full text-xs font-semibold',
  {
    variants: {
      tone: {
        default: 'border border-border bg-card text-foreground',
        ink: 'border border-primary bg-primary text-primary-foreground',
        paper: 'border border-foreground bg-card text-foreground',
        graphite: 'border border-muted-foreground bg-muted-foreground text-primary-foreground',
        hatched: 'border border-border kos-hatch text-foreground',
      },
    },
    defaultVariants: {
      tone: 'default',
    },
  }
);

export interface AvatarFallbackProps
  extends React.ComponentProps<typeof AvatarPrimitive.Fallback>,
    VariantProps<typeof avatarFallbackVariants> {}

export function AvatarFallback({
  className,
  tone,
  ...props
}: AvatarFallbackProps) {
  return (
    <AvatarPrimitive.Fallback
      data-slot="avatar-fallback"
      className={cn(avatarFallbackVariants({ tone }), className)}
      {...props}
    />
  );
}
