'use client';

import * as React from 'react';
import { Loader2, Paperclip, X } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/components/providers/auth-provider';
import { useTenantBills } from '@/hooks/use-payments';
import { useCreateTicket } from '@/hooks/use-tickets';
import {
  deleteKosFile,
  formatByteSize,
  formatOptimizationNote,
  TICKET_ATTACHMENT_ACCEPT,
  uploadTicketAttachment,
  validateTicketAttachment,
} from '@/lib/api/storage';
import { parseAppError, type AppErrorInfo } from '@/lib/errors';
import { ticketCreateSchema, type TicketCreateFormValues } from '@/lib/schemas';
import {
  extractRoomId,
  TICKET_CATEGORIES,
  TICKET_PRIORITIES,
  type RoomRow,
  type TenantRow,
} from '@/lib/types';
import {
  ROOM_TYPE_LABELS,
  TICKET_CATEGORY_LABELS,
  TICKET_PRIORITY_LABELS,
} from '@/lib/format';
import { FormErrorAlert } from '@/components/shared/form-error-alert';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { BillPicker } from './ticket-bill';

const UNSELECTED = '__none__';

interface TicketCreateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  rooms: RoomRow[];
  tenants: TenantRow[];
  /**
   * Prefill applied each time the dialog opens, e.g. the payments "Report
   * issue" action passes the tenant, the bill and category `billing`.
   */
  initialValues?: Partial<TicketCreateFormValues>;
}

const DEFAULT_VALUES: TicketCreateFormValues = {
  category: 'repair',
  title: '',
  description: '',
  priority: 'medium',
  room: '',
  tenant: '',
  paymentId: '',
};

export function TicketCreateDialog({
  open,
  onOpenChange,
  rooms,
  tenants,
  initialValues,
}: TicketCreateDialogProps) {
  const { user } = useAuth();
  const createTicket = useCreateTicket();

  const [values, setValues] = React.useState<TicketCreateFormValues>(DEFAULT_VALUES);
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [errors, setErrors] = React.useState<
    Partial<Record<keyof TicketCreateFormValues | 'attachment', string>>
  >({});
  const [submitError, setSubmitError] = React.useState<AppErrorInfo | null>(null);
  const [uploading, setUploading] = React.useState(false);

  React.useEffect(() => {
    if (open) {
      const next = { ...DEFAULT_VALUES, ...initialValues };
      if (next.tenant && !next.room) {
        const prefilledTenant = tenants.find((t) => t.$id === next.tenant);
        next.room = prefilledTenant ? extractRoomId(prefilledTenant.room) ?? '' : '';
      }
      setValues(next);
      setSelectedFile(null);
      setErrors({});
      setSubmitError(null);
    }
    // Prefill is read when the dialog opens; later prop changes must not reset typing.
  }, [open]);

  const isPending = uploading || createTicket.isPending;
  // Staff and admin can read `payments`, so the picker lists the chosen tenant's bills.
  const tenantBills = useTenantBills(values.tenant || null, open);

  function handleRoomChange(nextRoomId: string) {
    const roomId = nextRoomId === UNSELECTED ? '' : nextRoomId;
    setValues((prev) => {
      if (!roomId || prev.tenant) {
        return { ...prev, room: roomId };
      }
      const activeResident = tenants.find(
        (t) => t.status === 'active' && extractRoomId(t.room) === roomId
      );
      return {
        ...prev,
        room: roomId,
        tenant: activeResident ? activeResident.$id : prev.tenant,
      };
    });
  }

  function handleTenantChange(nextTenantId: string) {
    const tenantId = nextTenantId === UNSELECTED ? '' : nextTenantId;
    setValues((prev) => {
      // A bill belongs to one tenant: changing the tenant clears it.
      if (!tenantId) {
        return { ...prev, tenant: '', paymentId: '' };
      }
      const chosen = tenants.find((t) => t.$id === tenantId);
      const residentRoomId = chosen ? extractRoomId(chosen.room) ?? '' : '';
      return {
        ...prev,
        tenant: tenantId,
        room: residentRoomId || prev.room,
        paymentId: tenantId === prev.tenant ? prev.paymentId : '',
      };
    });
  }

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    if (!file) {
      setSelectedFile(null);
      setErrors((prev) => ({ ...prev, attachment: undefined }));
      return;
    }
    const validationError = validateTicketAttachment(file);
    if (validationError) {
      setSelectedFile(null);
      setErrors((prev) => ({ ...prev, attachment: validationError }));
      return;
    }
    setSelectedFile(file);
    setErrors((prev) => ({ ...prev, attachment: undefined }));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError(null);

    const parsed = ticketCreateSchema.safeParse(values);
    if (!parsed.success) {
      const nextErrors: Partial<Record<keyof TicketCreateFormValues, string>> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof TicketCreateFormValues | undefined;
        if (key && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setErrors(nextErrors);
      return;
    }

    if (!user?.$id) {
      setSubmitError({
        kind: 'SESSION_EXPIRED',
        title: 'Session expired',
        message: 'Signed-in session is missing.',
        actionHint: 'Refresh or sign in again to continue.',
        isNoAccess: true,
      });
      return;
    }

    setErrors({});

    const selectedTenant = parsed.data.tenant
      ? tenants.find((t) => t.$id === parsed.data.tenant) ?? null
      : null;
    const selectedRoom = parsed.data.room
      ? rooms.find((r) => r.$id === parsed.data.room) ?? null
      : null;

    // If the tenant has a linked Appwrite userId, assign reporterUserId to them
    // so they can also track the ticket in /portal.
    const reporterUserId = selectedTenant?.userId || user.$id;
    const roomNumberSnapshot =
      selectedRoom?.number ?? selectedTenant?.roomNumberSnapshot ?? null;
    const selectedBill =
      selectedTenant && parsed.data.paymentId
        ? tenantBills.bills.find((bill) => bill.$id === parsed.data.paymentId) ?? null
        : null;

    let attachmentFileId: string | null = null;
    let optimizationSummary: string | null = null;
    if (selectedFile) {
      setUploading(true);
      try {
        const uploaded = await uploadTicketAttachment(selectedFile, reporterUserId, {
          onOptimized: (result) => {
            optimizationSummary = formatOptimizationNote(result);
          },
        });
        attachmentFileId = uploaded.$id;
      } catch (error) {
        setUploading(false);
        setSubmitError(
          parseAppError(error, {
            context: 'storage',
            fallback: 'Failed to upload attachment to kos-files. Ensure the bucket is provisioned.',
          })
        );
        return;
      }
      setUploading(false);
    }

    try {
      await createTicket.mutateAsync({
        room: selectedRoom?.$id ?? null,
        tenant: selectedTenant?.$id ?? null,
        reporterUserId,
        roomNumberSnapshot,
        category: parsed.data.category,
        title: parsed.data.title,
        description: parsed.data.description,
        priority: parsed.data.priority,
        attachmentFileId,
        paymentId: selectedBill?.$id ?? null,
        paymentPeriodSnapshot: selectedBill?.period ?? null,
      });
      toast.success(
        optimizationSummary ? `Ticket created (${optimizationSummary}).` : 'Ticket created.'
      );
      onOpenChange(false);
    } catch (error) {
      if (attachmentFileId) {
        void deleteKosFile(attachmentFileId).catch(() => undefined);
      }
      setSubmitError(
        parseAppError(error, {
          context: 'ticket',
          fallback: 'Failed to create ticket.',
        })
      );
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Log New Ticket</DialogTitle>
          <DialogDescription>
            Record a broken item, replacement request, duplicate key request, or bill issue on
            behalf of a room or resident.
          </DialogDescription>
        </DialogHeader>

        <FormErrorAlert error={submitError} />

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="admin-ticket-room">Room</Label>
              <Select
                value={values.room || UNSELECTED}
                onValueChange={handleRoomChange}
                disabled={isPending}
              >
                <SelectTrigger id="admin-ticket-room">
                  <SelectValue placeholder="Optional room" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={UNSELECTED}>No specific room</SelectItem>
                  {rooms.map((room) => (
                    <SelectItem key={room.$id} value={room.$id}>
                      Room {room.number} · {ROOM_TYPE_LABELS[room.type]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="admin-ticket-tenant">Tenant</Label>
              <Select
                value={values.tenant || UNSELECTED}
                onValueChange={handleTenantChange}
                disabled={isPending}
              >
                <SelectTrigger id="admin-ticket-tenant">
                  <SelectValue placeholder="Optional tenant" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={UNSELECTED}>No specific tenant</SelectItem>
                  {tenants.map((tenant) => (
                    <SelectItem key={tenant.$id} value={tenant.$id}>
                      {tenant.name}
                      {tenant.roomNumberSnapshot ? ` (Room ${tenant.roomNumberSnapshot})` : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="admin-ticket-category">Category *</Label>
              <Select
                value={values.category}
                onValueChange={(val) =>
                  setValues((prev) => ({
                    ...prev,
                    category: val as TicketCreateFormValues['category'],
                  }))
                }
                disabled={isPending}
              >
                <SelectTrigger id="admin-ticket-category">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TICKET_CATEGORIES.map((category) => (
                    <SelectItem key={category} value={category}>
                      {TICKET_CATEGORY_LABELS[category]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.category ? (
                <p className="text-xs text-destructive">{errors.category}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="admin-ticket-priority">Priority *</Label>
              <Select
                value={values.priority}
                onValueChange={(val) =>
                  setValues((prev) => ({
                    ...prev,
                    priority: val as TicketCreateFormValues['priority'],
                  }))
                }
                disabled={isPending}
              >
                <SelectTrigger id="admin-ticket-priority">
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

          {values.tenant ? (
            <BillPicker
              id="admin-ticket-bill"
              bills={tenantBills.bills}
              value={values.paymentId}
              onChange={(paymentId) => setValues((prev) => ({ ...prev, paymentId }))}
              disabled={isPending}
              isLoading={tenantBills.isLoading}
              error={tenantBills.isError ? 'Could not load this tenant’s bills.' : null}
              hint={
                values.category === 'billing'
                  ? 'Pick the bill this ticket is about.'
                  : 'Link a bill if this is about a payment.'
              }
              emptyText="This tenant has no bills yet."
              fieldError={errors.paymentId}
            />
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="admin-ticket-title">Summary Title *</Label>
            <Input
              id="admin-ticket-title"
              placeholder="e.g. AC remote unresponsive or duplicate key request"
              aria-invalid={Boolean(errors.title)}
              value={values.title}
              onChange={(e) => {
                setValues((prev) => ({ ...prev, title: e.target.value }));
                if (errors.title) setErrors((prev) => ({ ...prev, title: undefined }));
              }}
              disabled={isPending}
            />
            {errors.title ? <p className="text-xs text-destructive">{errors.title}</p> : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="admin-ticket-description">Description *</Label>
            <Textarea
              id="admin-ticket-description"
              rows={3}
              placeholder="Include details, location, or requested schedule..."
              aria-invalid={Boolean(errors.description)}
              value={values.description}
              onChange={(e) => {
                setValues((prev) => ({ ...prev, description: e.target.value }));
                if (errors.description) setErrors((prev) => ({ ...prev, description: undefined }));
              }}
              disabled={isPending}
            />
            {errors.description ? (
              <p className="text-xs text-destructive">{errors.description}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="admin-ticket-file">Photo / Attachment (optional)</Label>
            <div className="flex items-center gap-2">
              <Input
                id="admin-ticket-file"
                type="file"
                accept={TICKET_ATTACHMENT_ACCEPT}
                onChange={handleFileChange}
                disabled={isPending}
                inputSize="sm"
              />
              {selectedFile ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  touch
                  onClick={() => setSelectedFile(null)}
                  disabled={isPending}
                  aria-label="Clear selected file"
                >
                  <X className="size-4" />
                </Button>
              ) : null}
            </div>
            {selectedFile ? (
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Paperclip className="size-3" />
                {selectedFile.name} ({formatByteSize(selectedFile.size)})
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">
                JPG, PNG, WEBP, GIF, or PDF up to 5 MB in private bucket{' '}
                <code className="font-mono">kos-files</code>. Photos are auto-optimized to HD.
              </p>
            )}
            {errors.attachment ? (
              <p className="text-xs text-destructive">{errors.attachment}</p>
            ) : null}
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isPending}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  {uploading ? 'Uploading...' : 'Creating...'}
                </>
              ) : (
                'Create ticket'
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
