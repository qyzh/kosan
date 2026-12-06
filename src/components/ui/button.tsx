import * as React from 'react';
import { Slot } from 'radix-ui';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-all duration-150 ease-out active:scale-[0.97] active:shadow-none disabled:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 disabled:pointer-events-none disabled:opacity-50 cursor-pointer [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default:
          'border border-primary bg-primary text-primary-foreground kos-paper-shadow hover:bg-primary/90',
        destructive:
          'border border-destructive bg-destructive text-destructive-foreground kos-paper-shadow hover:bg-destructive/90',
        outline:
          'border border-input bg-card text-foreground kos-paper-shadow hover:border-foreground hover:bg-accent/20',
        'outline-destructive':
          'border border-dashed border-foreground bg-card text-foreground hover:bg-primary hover:text-primary-foreground',
        secondary:
          'border border-border bg-card text-foreground hover:border-foreground hover:bg-accent/20',
        ghost: 'text-foreground hover:bg-accent/20',
        'ghost-muted': 'text-muted-foreground hover:bg-accent/20 hover:text-foreground',
        'ghost-destructive':
          'text-muted-foreground hover:bg-primary hover:text-primary-foreground',
        'ghost-brand': 'text-foreground hover:bg-accent/20',
        link: 'text-foreground underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-9 px-4 py-2',
        sm: 'h-8 rounded-md px-3 text-xs',
        xs: 'h-7 rounded-md px-2 text-xs',
        lg: 'h-10 rounded-md px-5',
        icon: 'h-9 w-9 shrink-0',
        'icon-sm': 'h-8 w-8 shrink-0',
      },
      // Opt-in 40px minimum hit area on touch (coarse-pointer) devices; the
      // desktop look is unchanged. Used by file/image action buttons.
      touch: {
        true: 'pointer-coarse:min-h-10',
        false: '',
      },
    },
    compoundVariants: [
      { touch: true, size: ['icon', 'icon-sm'], className: 'pointer-coarse:min-w-10' },
    ],
    defaultVariants: {
      variant: 'default',
      size: 'default',
      touch: false,
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export function Button({
  className,
  variant,
  size,
  touch,
  asChild = false,
  ...props
}: ButtonProps) {
  const Comp = asChild ? Slot.Root : 'button';
  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, touch, className }))}
      {...props}
    />
  );
}

export { buttonVariants };
