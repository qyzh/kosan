'use client';

import Link from 'next/link';
import { Loader2, MessageSquareWarning, Ticket } from 'lucide-react';
import { useTicketsForPayment } from '@/hooks/use-tickets';
import { formatDateTime } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { TicketStatusBadge } from '@/components/tickets/ticket-badges';

interface PaymentLinkedTicketsProps {
  paymentId: string;
  /** Opens the ticket create dialog prefilled for this bill. */
  onReportIssue?: () => void;
}

/** Tickets whose related bill is this payment, newest first. */
export function PaymentLinkedTickets({ paymentId, onReportIssue }: PaymentLinkedTicketsProps) {
  const ticketsQuery = useTicketsForPayment(paymentId);
  const tickets = ticketsQuery.data ?? [];

  return (
    <section aria-label="Tickets about this bill" className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          <Ticket className="size-3.5" />
          Tickets about this bill
        </p>
        {onReportIssue ? (
          <Button type="button" variant="outline" size="xs" onClick={onReportIssue}>
            <MessageSquareWarning className="size-3.5" />
            Report issue
          </Button>
        ) : null}
      </div>

      {ticketsQuery.isLoading ? (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Loader2 className="size-3 animate-spin" />
          Loading tickets…
        </p>
      ) : ticketsQuery.isError ? (
        <p className="text-xs text-destructive">Could not load linked tickets.</p>
      ) : tickets.length === 0 ? (
        <p className="text-xs text-muted-foreground">No tickets about this bill.</p>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border bg-card">
          {tickets.map((ticket) => (
            <li key={ticket.$id} className="flex items-center justify-between gap-3 px-3 py-2">
              <div className="min-w-0 space-y-0.5">
                <Link
                  href={`/tickets/${ticket.$id}`}
                  className="block truncate text-sm font-medium text-foreground hover:underline"
                >
                  {ticket.title}
                </Link>
                <span className="block text-xs text-muted-foreground">
                  {formatDateTime(ticket.$createdAt)}
                </span>
              </div>
              <TicketStatusBadge status={ticket.status} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
