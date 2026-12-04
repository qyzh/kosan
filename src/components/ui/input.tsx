import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const inputVariants = cva(
  'flex w-full rounded-md border border-input bg-card px-3 py-1 text-foreground shadow-xs transition-all duration-150 hover:border-muted-foreground/40 file:mr-2 file:rounded file:border-0 file:bg-muted file:px-2.5 file:py-1 file:text-xs file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:border-ring aria-invalid:border-destructive aria-invalid:ring-destructive/20 disabled:cursor-not-allowed disabled:opacity-50',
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
