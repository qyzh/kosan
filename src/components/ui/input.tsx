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
      // Native file pickers ignore flex centring: the "Choose file" button sits
      // on the input's inner line box. Size the box explicitly instead: 40px
      // tall (touch target) = 1px border + 5px padding + 28px (h-7) button +
      // 5px padding + 1px border, so the button has equal space above/below.
      file: {
        true: 'h-10 cursor-pointer py-[5px] pl-1.5 pr-3 text-xs file:mr-3 file:h-7 file:cursor-pointer file:py-0 file:leading-[26px]',
        false: '',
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
      file: false,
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
      className={cn(inputVariants({ inputSize, file: type === 'file', font, leadingIcon }), className)}
      {...props}
    />
  );
}
