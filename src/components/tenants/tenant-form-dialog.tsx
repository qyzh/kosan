'use client';

import * as React from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useCreateTenant, useUpdateTenant } from '@/hooks/use-tenants';
import { tenantFormSchema, type TenantFormValues } from '@/lib/schemas';
import {
  extractRoomId,
  TENANT_STATUSES,
  type RoomRow,
  type TenantRow,
} from '@/lib/types';
import {
  ROOM_STATUS_LABELS,
  ROOM_TYPE_LABELS,
  TENANT_STATUS_LABELS,
  toDateInputValue,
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

const UNASSIGNED_ROOM = '__unassigned__';

interface TenantFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tenant: TenantRow | null;
  rooms: RoomRow[];
}

function getTodayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function toFormValues(tenant: TenantRow | null): TenantFormValues {
  if (!tenant) {
    return {
      name: '',
      phone: '',
      idNumber: '',
      origin: '',
      moveInDate: getTodayDateString(),
      moveOutDate: '',
      dueDay: '5',
      status: 'active',
      room: '',
      userId: '',
    };
  }

  return {
    name: tenant.name,
    phone: tenant.phone,
    idNumber: tenant.idNumber,
    origin: tenant.origin ?? '',
    moveInDate: toDateInputValue(tenant.moveInDate),
    moveOutDate: toDateInputValue(tenant.moveOutDate),
    dueDay: String(tenant.dueDay),
    status: tenant.status,
    room: extractRoomId(tenant.room) ?? '',
    userId: tenant.userId ?? '',
  };
}

export function TenantFormDialog({ open, onOpenChange, tenant, rooms }: TenantFormDialogProps) {
  const isEditing = Boolean(tenant);
  const createTenant = useCreateTenant();
  const updateTenant = useUpdateTenant();

  const [values, setValues] = React.useState<TenantFormValues>(() => toFormValues(tenant));
  const [errors, setErrors] = React.useState<Partial<Record<keyof TenantFormValues, string>>>({});
  const [submitError, setSubmitError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setValues(toFormValues(tenant));
      setErrors({});
      setSubmitError(null);
    }
  }, [open, tenant]);

  const isPending = createTenant.isPending || updateTenant.isPending;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError(null);

    const parsed = tenantFormSchema.safeParse(values);
    if (!parsed.success) {
      const nextErrors: Partial<Record<keyof TenantFormValues, string>> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof TenantFormValues | undefined;
        if (key && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    const roomId = parsed.data.room === '' ? null : parsed.data.room;
    const selectedRoom = roomId ? rooms.find((room) => room.$id === roomId) ?? null : null;
    const payload = {
      name: parsed.data.name,
      phone: parsed.data.phone,
      idNumber: parsed.data.idNumber,
      origin: parsed.data.origin === '' ? null : parsed.data.origin,
      moveInDate: parsed.data.moveInDate,
      moveOutDate: parsed.data.moveOutDate === '' ? null : parsed.data.moveOutDate,
      dueDay: Number(parsed.data.dueDay),
      status: parsed.data.status,
      room: roomId,
      userId: parsed.data.userId === '' ? null : parsed.data.userId,
      roomNumberSnapshot: selectedRoom ? selectedRoom.number : null,
    };

    try {
      if (tenant) {
        await updateTenant.mutateAsync({ rowId: tenant.$id, input: payload });
        toast.success(`Tenant ${payload.name} updated.`);
      } else {
        await createTenant.mutateAsync(payload);
        toast.success(`Tenant ${payload.name} added.`);
      }
      onOpenChange(false);
    } catch (error) {
      setSubmitError(getAppwriteErrorMessage(error, 'Failed to save tenant record.'));
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{isEditing ? `Edit ${tenant?.name}` : 'Add New Tenant'}</DialogTitle>
          <DialogDescription>
            {isEditing
              ? 'Update tenant contact details, room assignment, or stay status.'
              : 'Register a tenant and assign them to a boarding-house room.'}
          </DialogDescription>
        </DialogHeader>

        {submitError ? (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800"
          >
            {submitError}
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="tenant-name">Full Name *</Label>
              <Input
                id="tenant-name"
                placeholder="e.g. Budi Santoso"
                value={values.name}
                onChange={(e) => setValues((prev) => ({ ...prev, name: e.target.value }))}
                disabled={isPending}
              />
              {errors.name ? <p className="text-xs text-destructive">{errors.name}</p> : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="tenant-phone">Phone / WhatsApp *</Label>
              <Input
                id="tenant-phone"
                type="tel"
                placeholder="e.g. 081234567890"
                value={values.phone}
                onChange={(e) => setValues((prev) => ({ ...prev, phone: e.target.value }))}
                disabled={isPending}
              />
              {errors.phone ? <p className="text-xs text-destructive">{errors.phone}</p> : null}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="tenant-id-number">ID Number (NIK / KTP) *</Label>
              <Input
                id="tenant-id-number"
                placeholder="16-digit ID number"
                value={values.idNumber}
                onChange={(e) => setValues((prev) => ({ ...prev, idNumber: e.target.value }))}
                disabled={isPending}
              />
              {errors.idNumber ? (
                <p className="text-xs text-destructive">{errors.idNumber}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="tenant-origin">City of Origin</Label>
              <Input
                id="tenant-origin"
                placeholder="e.g. Bandung"
                value={values.origin}
                onChange={(e) => setValues((prev) => ({ ...prev, origin: e.target.value }))}
                disabled={isPending}
              />
              {errors.origin ? <p className="text-xs text-destructive">{errors.origin}</p> : null}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="tenant-room">Assigned Room</Label>
              <Select
                value={values.room || UNASSIGNED_ROOM}
                onValueChange={(val) =>
                  setValues((prev) => ({
                    ...prev,
                    room: val === UNASSIGNED_ROOM ? '' : val,
                  }))
                }
                disabled={isPending}
              >
                <SelectTrigger id="tenant-room">
                  <SelectValue placeholder="Select a room" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={UNASSIGNED_ROOM}>Unassigned</SelectItem>
                  {rooms.map((room) => (
                    <SelectItem key={room.$id} value={room.$id}>
                      Room {room.number} · {ROOM_TYPE_LABELS[room.type]} ({ROOM_STATUS_LABELS[room.status]})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-[11px] text-muted-foreground">
                Links via <code className="font-mono">tenants.room → rooms</code>.
              </p>
              {errors.room ? <p className="text-xs text-destructive">{errors.room}</p> : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="tenant-status">Status *</Label>
              <Select
                value={values.status}
                onValueChange={(val) =>
                  setValues((prev) => ({ ...prev, status: val as TenantFormValues['status'] }))
                }
                disabled={isPending}
              >
                <SelectTrigger id="tenant-status">
                  <SelectValue placeholder="Select status" />
                </SelectTrigger>
                <SelectContent>
                  {TENANT_STATUSES.map((status) => (
                    <SelectItem key={status} value={status}>
                      {TENANT_STATUS_LABELS[status]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.status ? <p className="text-xs text-destructive">{errors.status}</p> : null}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="tenant-move-in">Move-in Date *</Label>
              <Input
                id="tenant-move-in"
                type="date"
                value={values.moveInDate}
                onChange={(e) => setValues((prev) => ({ ...prev, moveInDate: e.target.value }))}
                disabled={isPending}
              />
              {errors.moveInDate ? (
                <p className="text-xs text-destructive">{errors.moveInDate}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="tenant-move-out">Move-out Date</Label>
              <Input
                id="tenant-move-out"
                type="date"
                value={values.moveOutDate}
                onChange={(e) => setValues((prev) => ({ ...prev, moveOutDate: e.target.value }))}
                disabled={isPending}
              />
              {errors.moveOutDate ? (
                <p className="text-xs text-destructive">{errors.moveOutDate}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="tenant-due-day">Monthly Due Day *</Label>
              <Input
                id="tenant-due-day"
                type="number"
                inputMode="numeric"
                min={1}
                max={28}
                placeholder="1–28"
                value={values.dueDay}
                onChange={(e) => setValues((prev) => ({ ...prev, dueDay: e.target.value }))}
                disabled={isPending}
              />
              {errors.dueDay ? <p className="text-xs text-destructive">{errors.dueDay}</p> : null}
            </div>
          </div>

          <div className="space-y-1.5 rounded-lg border border-border bg-stone-50/70 p-3.5">
            <Label htmlFor="tenant-user-id">Appwrite User ID (Portal Access)</Label>
            <Input
              id="tenant-user-id"
              className="bg-card font-mono text-xs"
              placeholder="Optional — paste user $id from Auth > Users or tenant's unlinked screen"
              value={values.userId}
              onChange={(e) => setValues((prev) => ({ ...prev, userId: e.target.value }))}
              disabled={isPending}
            />
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              When set, grants <code className="font-mono">Role.user(userId)</code> read access to
              this row so the resident can sign into <code className="font-mono">/portal</code> and
              submit tickets for their room.
            </p>
            {errors.userId ? <p className="text-xs text-destructive">{errors.userId}</p> : null}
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
                  Saving...
                </>
              ) : isEditing ? (
                'Save changes'
              ) : (
                'Create tenant'
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
