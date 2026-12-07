'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  DoorOpen,
  Loader2,
  RotateCcw,
  UserRound,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/components/providers/auth-provider';
import { useMyBill, usePayment, useTenantBills } from '@/hooks/use-payments';
import { useRooms } from '@/hooks/use-rooms';
import { useTenants } from '@/hooks/use-tenants';
import {
  useTicket,
  useTicketMessages,
  useUpdateTicket,
} from '@/hooks/use-tickets';
import { getAppwriteErrorMessage } from '@/lib/utils';
import { resolveBillChange, toBillSummary } from '@/lib/bills';
import { parseAppError } from '@/lib/errors';
import { formatDateTime } from '@/lib/format';
import { ticketManageSchema, type TicketManageFormValues } from '@/lib/schemas';
import {
  extractRoomLabel,
  extractTenantData,
  extractTenantId,
  isTicketWaitingOnAdmin,
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  type RoomRow,
  type TenantRow,
  type TicketRow,
} from '@/lib/types';
import {
  TICKET_PRIORITY_LABELS,
  TICKET_STATUS_LABELS,
} from '@/lib/format';
import { FormErrorAlert } from '@/components/shared/form-error-alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CalloutIcon } from '@/components/ui/callout';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import {
  TicketCategoryBadge,
  TicketPriorityBadge,
  TicketStatusBadge,
} from './ticket-badges';
import { TicketAttachmentPreview } from './ticket-attachment-preview';
import { TicketConversation } from './ticket-conversation';
import { BillPicker, TicketBillCard } from './ticket-bill';
import { PaymentDetailDialog } from '@/components/payments/payment-detail-dialog';

interface TicketDetailProps {
  ticketId: string;
  mode: 'operator' | 'resident';
}

function toFormValues(ticket: TicketRow): TicketManageFormValues {
  return {
    status: ticket.status,
    priority: ticket.priority,
    adminNotes: ticket.adminNotes ?? '',
    paymentId: ticket.paymentId ?? '',
  };
}

function ManagementPanel({ ticket }: { ticket: TicketRow }) {
  const updateTicket = useUpdateTicket();
  const ticketTenantId = extractTenantId(ticket.tenant);
  const tenantBills = useTenantBills(ticketTenantId);
  const [values, setValues] = React.useState<TicketManageFormValues>(() => toFormValues(ticket));
  const [errors, setErrors] = React.useState<Partial<Record<keyof TicketManageFormValues, string>>>({});
  const [submitError, setSubmitError] = React.useState<ReturnType<typeof parseAppError> | null>(null);

  React.useEffect(() => {
    setValues(toFormValues(ticket));
    setErrors({});
    setSubmitError(null);
  }, [ticket]);

  async function save(input: TicketManageFormValues & { resolvedAt?: string | null }) {
    const isDone = input.status === 'resolved' || input.status === 'closed';
    await updateTicket.mutateAsync({
      rowId: ticket.$id,
      input: {
        status: input.status,
        priority: input.priority,
        adminNotes: input.adminNotes.trim() === '' ? null : input.adminNotes.trim(),
        resolvedAt: isDone ? ticket.resolvedAt || new Date().toISOString() : null,
        bill: resolveBillChange(ticket.paymentId, input.paymentId, tenantBills.bills),
      },
    });
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError(null);
    const parsed = ticketManageSchema.safeParse(values);
    if (!parsed.success) {
      const nextErrors: Partial<Record<keyof TicketManageFormValues, string>> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof TicketManageFormValues | undefined;
        if (key && !nextErrors[key]) nextErrors[key] = issue.message;
      }
      setErrors(nextErrors);
      return;
    }
    setErrors({});
    try {
      await save(parsed.data);
      toast.success('Ticket updated.');
    } catch (error) {
      setSubmitError(
        parseAppError(error, { context: 'ticket', fallback: 'Failed to update ticket.' })
      );
    }
  }

  async function handleQuickAction(status: 'open' | 'resolved') {
    setSubmitError(null);
    try {
      await save({ ...toFormValues(ticket), status });
      toast.success(status === 'resolved' ? 'Ticket marked resolved.' : 'Ticket reopened.');
    } catch (error) {
      setSubmitError(
        parseAppError(error, { context: 'ticket', fallback: 'Failed to update ticket.' })
      );
    }
  }

  return (
    <Card className="h-fit">
      <CardHeader>
        <CardTitle className="font-serif text-lg font-medium">Management</CardTitle>
        <CardDescription>
          Triage the queue, record staff-only context, and track resolution.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-1.5">
          {isTicketWaitingOnAdmin(ticket) ? (
            <Badge variant="warning">Waiting on admin</Badge>
          ) : null}
          {ticket.resolvedAt ? (
            <Badge variant="success">
              Resolved {formatDateTime(ticket.resolvedAt)}
            </Badge>
          ) : null}
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void handleQuickAction('open')}
            disabled={updateTicket.isPending}
          >
            <RotateCcw className="size-3.5" />
            Reopen
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void handleQuickAction('resolved')}
            disabled={updateTicket.isPending}
          >
            <CheckCircle2 className="size-3.5" />
            Mark resolved
          </Button>
        </div>

        <FormErrorAlert error={submitError} />

        <form onSubmit={handleSubmit} className="space-y-3 border-t border-border pt-4" noValidate>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="focus-ticket-status">Status *</Label>
              <Select
                value={values.status}
                onValueChange={(value) =>
                  setValues((prev) => ({
                    ...prev,
                    status: value as TicketManageFormValues['status'],
                  }))
                }
                disabled={updateTicket.isPending}
              >
                <SelectTrigger id="focus-ticket-status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TICKET_STATUSES.map((status) => (
                    <SelectItem key={status} value={status}>
                      {TICKET_STATUS_LABELS[status]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.status ? (
                <p className="text-xs text-destructive">{errors.status}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="focus-ticket-priority">Priority *</Label>
              <Select
                value={values.priority}
                onValueChange={(value) =>
                  setValues((prev) => ({
                    ...prev,
                    priority: value as TicketManageFormValues['priority'],
                  }))
                }
                disabled={updateTicket.isPending}
              >
                <SelectTrigger id="focus-ticket-priority">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TICKET_PRIORITIES.map((priority) => (
                    <SelectItem key={priority} value={priority}>
                      {TICKET_PRIORITY_LABELS[priority]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.priority ? (
                <p className="text-xs text-destructive">{errors.priority}</p>
              ) : null}
            </div>
          </div>

          {ticketTenantId ? (
            <BillPicker
              id="focus-ticket-bill"
              label="Related bill"
              bills={tenantBills.bills}
              value={values.paymentId}
              onChange={(paymentId) => setValues((prev) => ({ ...prev, paymentId }))}
              disabled={updateTicket.isPending}
              isLoading={tenantBills.isLoading}
              error={tenantBills.isError ? 'Could not load this tenant’s bills.' : null}
              selectedFallbackPeriod={ticket.paymentPeriodSnapshot}
              emptyText="This tenant has no bills yet."
              fieldError={errors.paymentId}
            />
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="focus-ticket-notes">Admin notes</Label>
            <Textarea
              id="focus-ticket-notes"
              rows={4}
              placeholder="Internal triage context, technician schedule, or resolution summary..."
              value={values.adminNotes}
              onChange={(event) =>
                setValues((prev) => ({ ...prev, adminNotes: event.target.value }))
              }
              disabled={updateTicket.isPending}
            />
            {errors.adminNotes ? (
              <p className="text-xs text-destructive">{errors.adminNotes}</p>
            ) : null}
          </div>

          <Button type="submit" className="w-full" disabled={updateTicket.isPending}>
            {updateTicket.isPending ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Saving...
              </>
            ) : (
              'Save changes'
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function ResidentSummary({ ticket }: { ticket: TicketRow }) {
  return (
    <Card className="h-fit">
      <CardHeader>
        <CardTitle className="font-serif text-lg font-medium">Ticket summary</CardTitle>
        <CardDescription>Live status of your request.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <div className="flex flex-wrap items-center gap-1.5">
          <TicketStatusBadge status={ticket.status} />
          <TicketPriorityBadge priority={ticket.priority} />
          {isTicketWaitingOnAdmin(ticket) ? (
            <Badge variant="warning">Awaiting admin reply</Badge>
          ) : null}
        </div>
        <div className="flex items-start gap-2 text-xs text-muted-foreground">
          <Calendar className="mt-0.5 size-3.5 shrink-0" />
          <span>Submitted {formatDateTime(ticket.$createdAt)}</span>
        </div>
        <div className="flex items-start gap-2 text-xs text-muted-foreground">
          <DoorOpen className="mt-0.5 size-3.5 shrink-0" />
          <span>{ticket.roomNumberSnapshot ? `Room ${ticket.roomNumberSnapshot}` : 'No room on file'}</span>
        </div>
        {ticket.lastMessageAt ? (
          <div className="flex items-start gap-2 text-xs text-muted-foreground">
            <UserRound className="mt-0.5 size-3.5 shrink-0" />
            <span>Last activity {formatDateTime(ticket.lastMessageAt)}</span>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function TicketDetail({ ticketId, mode }: TicketDetailProps) {
  const isOperator = mode === 'operator';
  const { user, tenantProfile } = useAuth();
  const ticketQuery = useTicket(ticketId);
  const messagesQuery = useTicketMessages(ticketId);
  // Residents cannot read the rooms/tenants tables; firing either list query
  // returns 401 user_unauthorized and the global error toast. Only operators
  // need these lookups, and residents already have their own tenant row.
  const roomsQuery = useRooms(isOperator);
  const tenantsQuery = useTenants(isOperator);

  const ticket = ticketQuery.data;
  const rooms = roomsQuery.data ?? [];

  // The pinned bill: operators read `payments` directly; residents go through
  // the portal route, which only returns their own bill.
  const linkedPaymentId = ticket?.paymentId ?? null;
  const operatorBillQuery = usePayment(linkedPaymentId, isOperator);
  const residentBillQuery = useMyBill(linkedPaymentId, !isOperator);
  const billQuery = isOperator ? operatorBillQuery : residentBillQuery;
  const operatorBillRow = operatorBillQuery.data ?? null;
  const linkedBill = React.useMemo(
    () =>
      isOperator
        ? operatorBillRow
          ? toBillSummary(operatorBillRow)
          : null
        : (residentBillQuery.data ?? null),
    [isOperator, operatorBillRow, residentBillQuery.data]
  );
  const [billDialogOpen, setBillDialogOpen] = React.useState(false);
  const tenants = React.useMemo(
    () => (isOperator ? (tenantsQuery.data ?? []) : tenantProfile ? [tenantProfile] : []),
    [isOperator, tenantsQuery.data, tenantProfile]
  );

  const roomsById = React.useMemo(
    () => new Map<string, RoomRow>(rooms.map((room) => [room.$id, room])),
    [rooms]
  );
  const tenantsById = React.useMemo(
    () => new Map<string, TenantRow>(tenants.map((tenant) => [tenant.$id, tenant])),
    [tenants]
  );

  if (ticketQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (ticketQuery.isError || !ticket) {
    return (
      <Card tone="warning">
        <CardHeader>
          <CalloutIcon variant="warning">
            <AlertTriangle className="size-5" />
          </CalloutIcon>
          <CardTitle>Ticket unavailable</CardTitle>
          <CardDescription>
            {ticketQuery.isError
              ? getAppwriteErrorMessage(ticketQuery.error, 'Could not load this ticket.')
              : 'This ticket does not exist or you no longer have access to it.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="outline" size="sm" asChild>
            <Link href={isOperator ? '/tickets' : '/portal'}>
              <ArrowLeft className="size-3.5" />
              {isOperator ? 'Back to tickets' : 'Back to portal'}
            </Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  const tenantData = extractTenantData(ticket.tenant, tenantsById);
  const roomFromTicket = extractRoomLabel(ticket.room, roomsById);
  const roomFromTenant = tenantData ? extractRoomLabel(tenantData.room, roomsById) : null;
  // Residents have no rooms list to expand relationship IDs with, so the
  // snapshots on the ticket/tenant row are the reliable room label in the portal.
  const roomNumber = isOperator
    ? roomFromTicket?.number ??
      roomFromTenant?.number ??
      ticket.roomNumberSnapshot ??
      tenantData?.roomNumberSnapshot ??
      null
    : ticket.roomNumberSnapshot ??
      tenantData?.roomNumberSnapshot ??
      roomFromTicket?.number ??
      roomFromTenant?.number ??
      null;

  return (
    <div className="kos-page-enter space-y-6">
      <nav className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground" aria-label="Breadcrumb">
        <Button variant="link" size="xs" asChild>
          <Link href={isOperator ? '/tickets' : '/portal'}>
            <ArrowLeft className="size-3.5" />
            {isOperator ? 'Tickets' : 'Resident Portal'}
          </Link>
        </Button>
        <span>/</span>
        <span className="font-medium text-foreground">Ticket detail</span>
      </nav>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center gap-1.5">
                <TicketCategoryBadge category={ticket.category} />
                <TicketStatusBadge status={ticket.status} />
                <TicketPriorityBadge priority={ticket.priority} />
              </div>
              <CardTitle className="mt-2 font-serif text-2xl font-medium">{ticket.title}</CardTitle>
              <CardDescription>
                Reported {formatDateTime(ticket.$createdAt)}
                {roomNumber ? ` · Room ${roomNumber}` : ''}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap gap-x-6 gap-y-2 rounded-lg border border-border bg-card px-4 py-3 text-xs">
                <div className="flex items-center gap-1.5">
                  <DoorOpen className="size-3.5 text-muted-foreground" />
                  <span className="text-muted-foreground">Room</span>
                  <span className="font-semibold text-foreground">{roomNumber ?? 'Unassigned'}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <UserRound className="size-3.5 text-muted-foreground" />
                  <span className="text-muted-foreground">Reporter</span>
                  <span className="font-semibold text-foreground">
                    {tenantData?.name ?? (isOperator ? 'Staff / General' : user?.name ?? 'Resident')}
                  </span>
                </div>
              </div>

              <TicketBillCard
                paymentId={ticket.paymentId}
                paymentPeriodSnapshot={ticket.paymentPeriodSnapshot}
                bill={linkedBill}
                isLoading={billQuery.isLoading}
                isError={billQuery.isError}
                onOpenBill={isOperator ? () => setBillDialogOpen(true) : undefined}
              />

              <div className="space-y-1.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Original issue
                </p>
                <p className="rounded-lg border border-border bg-card p-3.5 text-sm whitespace-pre-wrap text-foreground">
                  {ticket.description}
                </p>
              </div>

              {ticket.attachmentFileId ? (
                <TicketAttachmentPreview fileId={ticket.attachmentFileId} />
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4 sm:p-5">
              <TicketConversation
                ticketId={ticket.$id}
                residentUserId={ticket.reporterUserId}
                messages={messagesQuery.data ?? []}
                mode={mode}
                isLoading={messagesQuery.isLoading}
                isClosed={ticket.status === 'closed'}
              />
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          {isOperator ? (
            <ManagementPanel ticket={ticket} />
          ) : (
            <ResidentSummary ticket={ticket} />
          )}
        </div>
      </div>

      {isOperator ? (
        <PaymentDetailDialog
          payment={billDialogOpen ? operatorBillRow : null}
          onOpenChange={(open) => {
            if (!open) setBillDialogOpen(false);
          }}
          tenantsById={tenantsById}
          roomsById={roomsById}
        />
      ) : null}
    </div>
  );
}
