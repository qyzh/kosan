'use client';

import * as React from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useUpdateTicket } from '@/hooks/use-tickets';
import { ticketManageSchema, type TicketManageFormValues } from '@/lib/schemas';
import {
  extractRoomLabel,
  extractTenantData,
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  type RoomRow,
  type TenantRow,
  type TicketRow,
} from '@/lib/types';
import {
  formatDateTime,
  TICKET_PRIORITY_LABELS,
  TICKET_STATUS_LABELS,
} from '@/lib/format';
import { getAppwriteErrorMessage } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import {
  TicketCategoryBadge,
  TicketPriorityBadge,
  TicketStatusBadge,
} from './ticket-badges';
import { TicketAttachmentPreview } from './ticket-attachment-preview';

interface TicketManageDialogProps {
  ticket: TicketRow | null;
  onOpenChange: (open: boolean) => void;
  roomsById: Map<string, RoomRow>;
  tenantsById: Map<string, TenantRow>;
}

function toFormValues(ticket: TicketRow | null): TicketManageFormValues {
  return {
    status: ticket?.status ?? 'open',
    priority: ticket?.priority ?? 'medium',
    adminNotes: ticket?.adminNotes ?? '',
  };
}

export function TicketManageDialog({
  ticket,
  onOpenChange,
  roomsById,
  tenantsById,
}: TicketManageDialogProps) {
  const updateTicket = useUpdateTicket();
  const [values, setValues] = React.useState<TicketManageFormValues>(() => toFormValues(ticket));
  const [errors, setErrors] = React.useState<Partial<Record<keyof TicketManageFormValues, string>>>({});
  const [submitError, setSubmitError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (ticket) {
      setValues(toFormValues(ticket));
      setErrors({});
      setSubmitError(null);
    }
  }, [ticket]);

  const tenantData = ticket ? extractTenantData(ticket.tenant, tenantsById) : null;
  const roomFromTicket = ticket ? extractRoomLabel(ticket.room, roomsById) : null;
  const roomFromTenant = tenantData ? extractRoomLabel(tenantData.room, roomsById) : null;
  const roomLabel =
    roomFromTicket?.number ??
    roomFromTenant?.number ??
    ticket?.roomNumberSnapshot ??
    tenantData?.roomNumberSnapshot ??
    null;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ticket) return;
    setSubmitError(null);

    const parsed = ticketManageSchema.safeParse(values);
    if (!parsed.success) {
      const nextErrors: Partial<Record<keyof TicketManageFormValues, string>> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof TicketManageFormValues | undefined;
        if (key && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setErrors(nextErrors);
      return;
    }

    setErrors({});

    const isDoneStatus =
      parsed.data.status === 'resolved' || parsed.data.status === 'closed';
    const nextResolvedAt = isDoneStatus
      ? ticket.resolvedAt || new Date().toISOString()
      : null;

    try {
      await updateTicket.mutateAsync({
        rowId: ticket.$id,
        input: {
          status: parsed.data.status,
          priority: parsed.data.priority,
          adminNotes: parsed.data.adminNotes === '' ? null : parsed.data.adminNotes,
          resolvedAt: nextResolvedAt,
        },
      });
      toast.success('Ticket updated.');
      onOpenChange(false);
    } catch (error) {
      setSubmitError(getAppwriteErrorMessage(error, 'Failed to update ticket.'));
    }
  }

  return (
    <Dialog open={Boolean(ticket)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2 pr-6">
            {ticket ? <TicketCategoryBadge category={ticket.category} /> : null}
            {ticket ? <TicketStatusBadge status={ticket.status} /> : null}
            {ticket ? <TicketPriorityBadge priority={ticket.priority} /> : null}
          </div>
          <DialogTitle className="mt-1">{ticket?.title}</DialogTitle>
          <DialogDescription>
            {roomLabel ? `Room ${roomLabel}` : 'No room linked'}
            {tenantData ? ` · ${tenantData.name} (${tenantData.phone})` : ''}
            {ticket?.$createdAt ? ` · Reported ${formatDateTime(ticket.$createdAt)}` : ''}
          </DialogDescription>
        </DialogHeader>

        {ticket ? (
          <div className="space-y-4">
            <div className="rounded-lg border border-border bg-muted/40 p-3.5 text-sm text-foreground whitespace-pre-wrap">
              {ticket.description}
            </div>

            {ticket.attachmentFileId ? (
              <TicketAttachmentPreview fileId={ticket.attachmentFileId} />
            ) : null}

            {ticket.resolvedAt ? (
              <div className="text-xs text-muted-foreground">
                Resolved at:{' '}
                <span className="font-mono text-foreground">
                  {formatDateTime(ticket.resolvedAt)}
                </span>
              </div>
            ) : null}

            {submitError ? (
              <div
                role="alert"
                className="rounded-lg border border-destructive-border bg-destructive-subtle px-3 py-2.5 text-xs text-destructive"
              >
                {submitError}
              </div>
            ) : null}

            <form onSubmit={handleSubmit} className="space-y-4 border-t border-border pt-4" noValidate>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="manage-ticket-status">Status *</Label>
                  <Select
                    value={values.status}
                    onValueChange={(val) =>
                      setValues((prev) => ({
                        ...prev,
                        status: val as TicketManageFormValues['status'],
                      }))
                    }
                    disabled={updateTicket.isPending}
                  >
                    <SelectTrigger id="manage-ticket-status">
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
                  <Label htmlFor="manage-ticket-priority">Priority *</Label>
                  <Select
                    value={values.priority}
                    onValueChange={(val) =>
                      setValues((prev) => ({
                        ...prev,
                        priority: val as TicketManageFormValues['priority'],
                      }))
                    }
                    disabled={updateTicket.isPending}
                  >
                    <SelectTrigger id="manage-ticket-priority">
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

              <div className="space-y-1.5">
                <Label htmlFor="manage-ticket-notes">Admin Response Notes</Label>
                <Textarea
                  id="manage-ticket-notes"
                  rows={3}
                  placeholder="Share technician schedule, replacement ETA, or key pickup instructions (visible to the resident)..."
                  value={values.adminNotes}
                  onChange={(e) =>
                    setValues((prev) => ({ ...prev, adminNotes: e.target.value }))
                  }
                  disabled={updateTicket.isPending}
                />
                {errors.adminNotes ? (
                  <p className="text-xs text-destructive">{errors.adminNotes}</p>
                ) : null}
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onOpenChange(false)}
                  disabled={updateTicket.isPending}
                >
                  Close
                </Button>
                <Button type="submit" disabled={updateTicket.isPending}>
                  {updateTicket.isPending ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    'Save ticket update'
                  )}
                </Button>
              </DialogFooter>
            </form>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
