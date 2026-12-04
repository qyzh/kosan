'use client';

import { AlertCircle, ShieldAlert } from 'lucide-react';
import type { AppErrorInfo } from '@/lib/errors';

interface FormErrorAlertProps {
  error: AppErrorInfo | string | null;
}

export function FormErrorAlert({ error }: FormErrorAlertProps) {
  if (!error) return null;

  const info: AppErrorInfo =
    typeof error === 'string'
      ? {
          kind: 'UNKNOWN',
          title: 'Could not save',
          message: error,
          isNoAccess: false,
        }
      : error;

  const Icon = info.isNoAccess ? ShieldAlert : AlertCircle;

  return (
    <div
      role="alert"
      className="kos-item-enter flex items-start gap-2.5 rounded-lg border border-primary bg-primary px-3 py-2.5 text-xs text-primary-foreground kos-paper-shadow"
    >
      <Icon className="mt-0.5 size-4 shrink-0" />
      <div className="space-y-0.5">
        <div className="font-semibold">{info.title}</div>
        <div>{info.message}</div>
        {info.actionHint ? <div className="opacity-90">{info.actionHint}</div> : null}
      </div>
    </div>
  );
}
