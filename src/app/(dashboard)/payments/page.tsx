import Link from 'next/link';
import { CalendarClock, CreditCard, FileCheck2, Shield } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export default function PaymentsPlaceholderPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">Payments</h1>
            <Badge variant="neutral">Planned Next</Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            The <code className="font-mono text-xs">payments</code> table is already provisioned in
            Appwrite TablesDB and ready for the billing module.
          </p>
        </div>
        <Button variant="outline" size="sm" asChild>
          <Link href="/tenants">Review active tenants</Link>
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CreditCard className="size-4 text-teal-700" />
            Upcoming Payments Module Architecture
          </CardTitle>
          <CardDescription>
            Designed to stay within Appwrite Cloud Free plan limits (1 database, 1 private storage
            bucket, at most 2 scheduled functions).
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="rounded-lg border border-border bg-stone-50/70 p-4">
            <FileCheck2 className="size-4 text-teal-700" />
            <h3 className="mt-2.5 text-sm font-medium text-foreground">
              Snapshot Billing & Derived Status
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Each payment row preserves <code className="font-mono">amount</code> as a billing-time
              snapshot. Paid, pending, and overdue states are derived from{' '}
              <code className="font-mono">dueDate</code> vs <code className="font-mono">paidDate</code>.
            </p>
          </div>

          <div className="rounded-lg border border-border bg-stone-50/70 p-4">
            <Shield className="size-4 text-teal-700" />
            <h3 className="mt-2.5 text-sm font-medium text-foreground">Private Proof Storage</h3>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              A single private Appwrite Storage bucket scoped to{' '}
              <code className="font-mono">kos-admin</code> will hold transfer receipts and tenant ID
              scans (<code className="font-mono">proofFileId</code>,{' '}
              <code className="font-mono">idScanFileId</code>).
            </p>
          </div>

          <div className="rounded-lg border border-border bg-stone-50/70 p-4">
            <CalendarClock className="size-4 text-teal-700" />
            <h3 className="mt-2.5 text-sm font-medium text-foreground">Scheduled Automation</h3>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Up to two Appwrite Functions: monthly invoice generation on the 1st of each month, and
              due-date reminders (H-3 / H-1) for unpaid bills.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
