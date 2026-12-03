import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

const TICKETS = [0, 1, 2, 3];

export default function Loading() {
  return (
    <div className="kos-page-enter min-h-screen space-y-6 bg-background px-4 py-6 sm:px-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-9 w-28" />
      </div>

      {/* Summary */}
      <Card>
        <CardContent className="space-y-3 p-5">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-4 w-72" />
          <div className="flex gap-4">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-4 w-24" />
          </div>
        </CardContent>
      </Card>

      {/* Ticket list */}
      <Card>
        <CardHeader bordered>
          <Skeleton className="h-5 w-28" />
        </CardHeader>
        <CardContent className="space-y-3 p-4">
          {TICKETS.map((ticket) => (
            <Skeleton key={ticket} className="h-24 w-full" />
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
