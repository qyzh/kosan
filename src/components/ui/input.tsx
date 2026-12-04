import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const inputVariants = cva(
  'flex w-full rounded-md border border-input bg-card px-3 py-1 text-foreground transition-all duration-150 hover:border-muted-foreground file:mr-2 file:rounded file:border file:border-border file:bg-card file:px-2.5 file:py-1 file:text-xs file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/20 focus-visible:border-foreground aria-invalid:border-dashed aria-invalid:border-foreground aria-invalid:ring-ring/20 disabled:cursor-not-allowed disabled:opacity-50',
  {
    variants: {
      inputSize: {
        default: 'h-9 text-sm',
        sm: 'h-8 text-xs',
      },
      font: {
        sans: '',
        mono: 'font-mono',
      },
      leadingIcon: {
        false: '',
        true: 'pl-9',
      },
    },
    defaultVariants: {
      inputSize: 'default',
      font: 'sans',
      leadingIcon: false,
    },
  }
);

export interface InputProps
  extends React.ComponentProps<'input'>,
    VariantProps<typeof inputVariants> {}

export function Input({
  className,
  type,
  inputSize,
  font,
  leadingIcon,
  ...props
}: InputProps) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(inputVariants({ inputSize, font, leadingIcon }), className)}
      {...props}
    />
  );
}
