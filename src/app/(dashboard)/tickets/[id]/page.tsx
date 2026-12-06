'use client';

import { useParams } from 'next/navigation';
import { TicketDetail } from '@/components/tickets/ticket-detail';

export default function OperatorTicketDetailPage() {
  const params = useParams<{ id: string }>();
  const ticketId = typeof params?.id === 'string' ? params.id : '';
  return <TicketDetail ticketId={ticketId} mode="operator" />;
}
