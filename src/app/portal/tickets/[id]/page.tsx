'use client';

import { useParams } from 'next/navigation';
import { Building2 } from 'lucide-react';
import { PortalGuard } from '@/components/auth/portal-guard';
import { TicketDetail } from '@/components/tickets/ticket-detail';

export default function ResidentTicketDetailPage() {
  const params = useParams<{ id: string }>();
  const ticketId = typeof params?.id === 'string' ? params.id : '';

  return (
    <PortalGuard>
      <div className="min-h-screen bg-background">
        <header className="sticky top-0 z-20 border-b border-border bg-background/90 backdrop-blur-sm">
          <div className="mx-auto flex h-14 max-w-5xl items-center gap-2.5 px-4 sm:px-6">
            <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Building2 className="size-4" />
            </div>
            <span className="font-serif text-base font-medium tracking-tight text-foreground">
              Kosan Desk
            </span>
            <span className="rounded-full border border-foreground bg-card px-2 py-0.5 text-xs font-medium text-foreground">
              Resident Portal
            </span>
          </div>
        </header>
        <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
          <TicketDetail ticketId={ticketId} mode="resident" />
        </main>
      </div>
    </PortalGuard>
  );
}
