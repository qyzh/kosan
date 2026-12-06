'use client';

import { PAYMENT_STATUS_LABELS } from '@/lib/format';
import type { PaymentDerivedStatus } from '@/lib/types';
import { Badge } from '@/components/ui/badge';

export function PaymentStatusBadge({
  status,
  daysOverdue = 0,
}: {
  status: PaymentDerivedStatus;
  daysOverdue?: number;
}) {
  const variant =
    status === 'paid' ? 'success' : status === 'overdue' ? 'destructive' : 'warning';

  return (
    <Badge variant={variant}>
      <span className="size-1.5 rounded-full bg-current" />
      {PAYMENT_STATUS_LABELS[status]}
      {status === 'overdue' && daysOverdue > 0 ? ` · ${daysOverdue}d` : ''}
    </Badge>
  );
}
