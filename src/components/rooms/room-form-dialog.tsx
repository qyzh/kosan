'use client';

import * as React from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useCreateRoom, useUpdateRoom } from '@/hooks/use-rooms';
import { parseAppError, type AppErrorInfo } from '@/lib/errors';
import { roomFormSchema, type RoomFormValues } from '@/lib/schemas';
import { ROOM_STATUSES, ROOM_TYPES, type RoomRow } from '@/lib/types';
import { ROOM_STATUS_LABELS, ROOM_TYPE_LABELS } from '@/lib/format';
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
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface RoomFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  room: RoomRow | null;
  operationalOnly?: boolean;
}

const EMPTY_FORM: RoomFormValues = {
  number: '',
  floor: '1',
  type: 'studio',
  pricePerMonth: '',
  status: 'empty',
  facilities: '',
  note: '',
};

function toFormValues(room: RoomRow | null): RoomFormValues {
  if (!room) return EMPTY_FORM;
  return {
    number: room.number,
    floor: room.floor != null ? String(room.floor) : '',
    type: room.type,
    pricePerMonth: String(room.pricePerMonth),
    status: room.status,
    facilities: room.facilities ?? '',
    note: room.note ?? '',
  };
}

export function RoomFormDialog({
  open,
  onOpenChange,
  room,
  operationalOnly = false,
}: RoomFormDialogProps) {
  const isEditing = Boolean(room);
  const lockSpecs = isEditing && operationalOnly;
  const createRoom = useCreateRoom();
  const updateRoom = useUpdateRoom();

  const [values, setValues] = React.useState<RoomFormValues>(() => toFormValues(room));
  const [errors, setErrors] = React.useState<Partial<Record<keyof RoomFormValues, string>>>({});
  const [submitError, setSubmitError] = React.useState<AppErrorInfo | null>(null);

  React.useEffect(() => {
    if (open) {
      setValues(toFormValues(room));
      setErrors({});
      setSubmitError(null);
    }
  }, [open, room]);

  const isPending = createRoom.isPending || updateRoom.isPending;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError(null);

    const parsed = roomFormSchema.safeParse(values);
    if (!parsed.success) {
      const nextErrors: Partial<Record<keyof RoomFormValues, string>> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof RoomFormValues | undefined;
        if (key && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    const payload = {
      number: parsed.data.number,
      floor: parsed.data.floor === '' ? null : Number(parsed.data.floor),
      type: parsed.data.type,
      pricePerMonth: Number(parsed.data.pricePerMonth),
      status: parsed.data.status,
      facilities: parsed.data.facilities === '' ? null : parsed.data.facilities,
      note: parsed.data.note === '' ? null : parsed.data.note,
    };

    try {
      if (room) {
        await updateRoom.mutateAsync({
          rowId: room.$id,
          input: lockSpecs
            ? { status: payload.status, note: payload.note }
            : payload,
        });
        toast.success(`Room ${payload.number} updated.`);
      } else {
        await createRoom.mutateAsync(payload);
        toast.success(`Room ${payload.number} created.`);
      }
      onOpenChange(false);
    } catch (error) {
      const info = parseAppError(error, {
        context: 'room',
        fallback: 'Failed to save room.',
      });
      if (info.field === 'number') {
        setErrors((prev) => ({ ...prev, number: info.message }));
      }
      setSubmitError(info);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {lockSpecs
              ? `Update Room ${room?.number} Status`
              : isEditing
                ? `Edit Room ${room?.number}`
                : 'Add New Room'}
          </DialogTitle>
          <DialogDescription>
            {lockSpecs
              ? 'Update occupancy status or site maintenance notes for this room.'
              : isEditing
                ? 'Update room specifications, pricing, or occupancy status.'
                : 'Register a boarding-house room in Appwrite TablesDB.'}
          </DialogDescription>
        </DialogHeader>

        {lockSpecs ? (
          <div className="rounded-lg border border-border bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
            Penjaga Kos mode: only status and internal note can be updated.
          </div>
        ) : null}

        <FormErrorAlert error={submitError} />

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="room-number">Room Number *</Label>
              <Input
                id="room-number"
                placeholder="e.g. A1, B2"
                aria-invalid={Boolean(errors.number)}
                value={values.number}
                onChange={(e) => {
                  setValues((prev) => ({ ...prev, number: e.target.value }));
                  if (errors.number) setErrors((prev) => ({ ...prev, number: undefined }));
                }}
                disabled={isPending || lockSpecs}
              />
              {errors.number ? <p className="text-xs text-destructive">{errors.number}</p> : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="room-floor">Floor</Label>
              <Input
                id="room-floor"
                type="number"
                inputMode="numeric"
                min={0}
                max={99}
                placeholder="e.g. 1"
                aria-invalid={Boolean(errors.floor)}
                value={values.floor}
                onChange={(e) => {
                  setValues((prev) => ({ ...prev, floor: e.target.value }));
                  if (errors.floor) setErrors((prev) => ({ ...prev, floor: undefined }));
                }}
                disabled={isPending || lockSpecs}
              />
              {errors.floor ? <p className="text-xs text-destructive">{errors.floor}</p> : null}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="room-type">Room Type *</Label>
              <Select
                value={values.type}
                onValueChange={(val) =>
                  setValues((prev) => ({ ...prev, type: val as RoomFormValues['type'] }))
                }
                disabled={isPending || lockSpecs}
              >
                <SelectTrigger id="room-type">
                  <SelectValue placeholder="Select room type" />
                </SelectTrigger>
                <SelectContent>
                  {ROOM_TYPES.map((type) => (
                    <SelectItem key={type} value={type}>
                      {ROOM_TYPE_LABELS[type]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.type ? <p className="text-xs text-destructive">{errors.type}</p> : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="room-status">Status *</Label>
              <Select
                value={values.status}
                onValueChange={(val) =>
                  setValues((prev) => ({ ...prev, status: val as RoomFormValues['status'] }))
                }
                disabled={isPending}
              >
                <SelectTrigger id="room-status">
                  <SelectValue placeholder="Select status" />
                </SelectTrigger>
                <SelectContent>
                  {ROOM_STATUSES.map((status) => (
                    <SelectItem key={status} value={status}>
                      {ROOM_STATUS_LABELS[status]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.status ? <p className="text-xs text-destructive">{errors.status}</p> : null}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="room-price">Monthly Rent (IDR) *</Label>
            <Input
              id="room-price"
              type="number"
              inputMode="numeric"
              min={1}
              step={50000}
              placeholder="e.g. 1500000"
              aria-invalid={Boolean(errors.pricePerMonth)}
              value={values.pricePerMonth}
              onChange={(e) => {
                setValues((prev) => ({ ...prev, pricePerMonth: e.target.value }));
                if (errors.pricePerMonth) {
                  setErrors((prev) => ({ ...prev, pricePerMonth: undefined }));
                }
              }}
              disabled={isPending || lockSpecs}
            />
            <p className="text-xs text-muted-foreground">
              Base monthly rate. Existing payment records keep their original billed snapshot.
            </p>
            {errors.pricePerMonth ? (
              <p className="text-xs text-destructive">{errors.pricePerMonth}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="room-facilities">Facilities</Label>
            <Input
              id="room-facilities"
              placeholder="e.g. AC, en-suite bathroom, Wi-Fi"
              value={values.facilities}
              onChange={(e) => setValues((prev) => ({ ...prev, facilities: e.target.value }))}
              disabled={isPending || lockSpecs}
            />
            {errors.facilities ? (
              <p className="text-xs text-destructive">{errors.facilities}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="room-note">Internal Note</Label>
            <Textarea
              id="room-note"
              rows={2}
              placeholder="Optional maintenance or room notes"
              value={values.note}
              onChange={(e) => setValues((prev) => ({ ...prev, note: e.target.value }))}
              disabled={isPending}
            />
            {errors.note ? <p className="text-xs text-destructive">{errors.note}</p> : null}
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
                'Create room'
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
