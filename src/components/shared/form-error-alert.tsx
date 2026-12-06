'use client';

import { AlertCircle, ShieldAlert } from 'lucide-react';
import type { AppErrorInfo } from '@/lib/errors';
import { Callout } from '@/components/ui/callout';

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
    <Callout variant="destructive" role="alert" layout="row" raised enter>
      <Icon className="mt-0.5 size-4 shrink-0" />
      <div className="space-y-0.5">
        <div className="font-semibold">{info.title}</div>
        <div>{info.message}</div>
        {info.actionHint ? <div>{info.actionHint}</div> : null}
      </div>
    </Callout>
  );
}
