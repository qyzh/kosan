import { KeyRound, MessageSquare, ReceiptText, RefreshCw, Wrench } from 'lucide-react';
import { Badge, BadgeDot } from '@/components/ui/badge';
import {
  TICKET_CATEGORY_LABELS,
  TICKET_PRIORITY_LABELS,
  TICKET_STATUS_LABELS,
} from '@/lib/format';
import type { TicketCategory, TicketPriority, TicketStatus } from '@/lib/types';

export function TicketStatusBadge({ status }: { status: TicketStatus }) {
  if (status === 'open') {
    return (
      <Badge variant="warning">
        <BadgeDot />
        {TICKET_STATUS_LABELS[status]}
      </Badge>
    );
  }
  if (status === 'in_progress') {
    return (
      <Badge variant="info">
        <BadgeDot />
        {TICKET_STATUS_LABELS[status]}
      </Badge>
    );
  }
  if (status === 'resolved') {
    return (
      <Badge variant="success">
        <BadgeDot />
        {TICKET_STATUS_LABELS[status]}
      </Badge>
    );
  }
  return (
    <Badge variant="neutral">
      <BadgeDot />
      {TICKET_STATUS_LABELS[status]}
    </Badge>
  );
}

export function TicketPriorityBadge({ priority }: { priority: TicketPriority }) {
  if (priority === 'high') {
    return <Badge variant="destructive">{TICKET_PRIORITY_LABELS[priority]}</Badge>;
  }
  if (priority === 'medium') {
    return <Badge variant="warning">{TICKET_PRIORITY_LABELS[priority]}</Badge>;
  }
  return <Badge variant="neutral">{TICKET_PRIORITY_LABELS[priority]}</Badge>;
}

export function TicketCategoryBadge({ category }: { category: TicketCategory }) {
  const Icon =
    category === 'repair'
      ? Wrench
      : category === 'replacement'
        ? RefreshCw
        : category === 'key_request'
          ? KeyRound
          : category === 'billing'
            ? ReceiptText
            : MessageSquare;

  return (
    <Badge variant="outline" weight="normal">
      <Icon className="size-3 text-muted-foreground" />
      {TICKET_CATEGORY_LABELS[category]}
    </Badge>
  );
}
