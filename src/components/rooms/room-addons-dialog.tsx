'use client';

import * as React from 'react';
import Link from 'next/link';
import { Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  useCreateRoomAddon,
  useDeleteRoomAddon,
  useUpdateRoomAddon,
} from '@/hooks/use-room-addons';
import { roomAddonFormSchema, type RoomAddonFormValues } from '@/lib/schemas';
import { computeRoomMonthlyPricing, type ResolvedRoomAddonItem } from '@/lib/pricing';
import type { AddonRow, RoomAddonRow, RoomRow } from '@/lib/types';
import { formatIDR } from '@/lib/format';
import { getAppwriteErrorMessage } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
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
import { Separator } from '@/components/ui/separator';

interface RoomAddonsDialogProps {
  room: RoomRow | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  addons: AddonRow[];
  addonsById: Map<string, AddonRow>;
  roomAddonsForRoom: RoomAddonRow[];
}

const EMPTY_FORM: RoomAddonFormValues = {
  addon: '',
  customPricePerMonth: '',
  notes: '',
  isActive: true,
};

export function RoomAddonsDialog({
  room,
  open,
  onOpenChange,
  addons,
  addonsById,
  roomAddonsForRoom,
}: RoomAddonsDialogProps) {
  const createRoomAddon = useCreateRoomAddon();
  const updateRoomAddon = useUpdateRoomAddon();
  const deleteRoomAddon = useDeleteRoomAddon();

  const [values, setValues] = React.useState<RoomAddonFormValues>(EMPTY_FORM);
  const [errors, setErrors] = React.useState<Partial<Record<keyof RoomAddonFormValues, string>>>({});
  const [submitError, setSubmitError] = React.useState<string | null>(null);

  const [editingItemId, setEditingItemId] = React.useState<string | null>(null);
  const [editCustomPrice, setEditCustomPrice] = React.useState('');
  const [editNotes, setEditNotes] = React.useState('');
  const [editError, setEditError] = React.useState<string | null>(null);
  const [busyRowId, setBusyRowId] = React.useState<string | null>(null);

  const pricing = React.useMemo(() => {
    if (!room) return null;
    return computeRoomMonthlyPricing(room, roomAddonsForRoom, addonsById);
  }, [room, roomAddonsForRoom, addonsById]);

  const assignedAddonIds = React.useMemo(() => {
    const ids = new Set<string>();
    if (pricing) {
      for (const item of pricing.allAddons) {
        ids.add(item.addonId);
      }
    }
    return ids;
  }, [pricing]);

  const availableAddons = React.useMemo(
    () => addons.filter((a) => a.isActive !== false && !assignedAddonIds.has(a.$id)),
    [addons, assignedAddonIds]
  );

  React.useEffect(() => {
    if (open) {
      setValues({
        ...EMPTY_FORM,
        addon: availableAddons[0]?.$id ?? '',
      });
      setErrors({});
      setSubmitError(null);
      setEditingItemId(null);
      setEditError(null);
    }
  }, [open, room?.$id]); // reset form cleanly when opening or switching rooms

  React.useEffect(() => {
    if (open && !values.addon && availableAddons.length > 0) {
      setValues((prev) => ({ ...prev, addon: availableAddons[0].$id }));
    } else if (open && values.addon && assignedAddonIds.has(values.addon)) {
      setValues((prev) => ({ ...prev, addon: availableAddons[0]?.$id ?? '' }));
    }
  }, [open, values.addon, availableAddons, assignedAddonIds]);

  if (!room || !pricing) return null;

  const selectedCatalogAddon = values.addon ? addonsById.get(values.addon) : undefined;

  async function handleAssignSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!room) return;
    setSubmitError(null);

    const parsed = roomAddonFormSchema.safeParse(values);
    if (!parsed.success) {
      const nextErrors: Partial<Record<keyof RoomAddonFormValues, string>> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof RoomAddonFormValues | undefined;
        if (key && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    try {
      await createRoomAddon.mutateAsync({
        room: room.$id,
        addon: parsed.data.addon,
        isActive: parsed.data.isActive,
        customPricePerMonth:
          parsed.data.customPricePerMonth === '' ? null : Number(parsed.data.customPricePerMonth),
        notes: parsed.data.notes === '' ? null : parsed.data.notes,
      });
      const addedName = addonsById.get(parsed.data.addon)?.name ?? 'Add-on';
      toast.success(`${addedName} assigned to Room ${room.number}.`);
      setValues({
        ...EMPTY_FORM,
        addon: '',
      });
    } catch (error) {
      setSubmitError(getAppwriteErrorMessage(error, 'Failed to assign add-on.'));
    }
  }

  async function handleToggleAssignment(item: ResolvedRoomAddonItem) {
    if (!room) return;
    setBusyRowId(item.assignment.$id);
    try {
      await updateRoomAddon.mutateAsync({
        rowId: item.assignment.$id,
        input: {
          isActive: !item.isAssignmentActive,
          customPricePerMonth: item.assignment.customPricePerMonth ?? null,
          notes: item.assignment.notes ?? null,
        },
      });
      toast.success(
        `${item.name} ${!item.isAssignmentActive ? 'activated' : 'paused'} for Room ${room.number}.`
      );
    } catch (error) {
      toast.error(getAppwriteErrorMessage(error, 'Failed to update room add-on.'));
    } finally {
      setBusyRowId(null);
    }
  }

  function startInlineEdit(item: ResolvedRoomAddonItem) {
    setEditingItemId(item.assignment.$id);
    setEditCustomPrice(
      item.assignment.customPricePerMonth != null ? String(item.assignment.customPricePerMonth) : ''
    );
    setEditNotes(item.assignment.notes ?? '');
    setEditError(null);
  }

  async function handleSaveInlineEdit(item: ResolvedRoomAddonItem) {
    const trimmedPrice = editCustomPrice.trim();
    if (trimmedPrice !== '' && !/^\d+$/.test(trimmedPrice)) {
      setEditError('Custom price must be a non-negative whole number.');
      return;
    }
    const trimmedNotes = editNotes.trim();
    if (trimmedNotes.length > 1000) {
      setEditError('Notes must be 1000 characters or fewer.');
      return;
    }

    setEditError(null);
    setBusyRowId(item.assignment.$id);
    try {
      await updateRoomAddon.mutateAsync({
        rowId: item.assignment.$id,
        input: {
          isActive: item.isAssignmentActive,
          customPricePerMonth: trimmedPrice === '' ? null : Number(trimmedPrice),
          notes: trimmedNotes === '' ? null : trimmedNotes,
        },
      });
      toast.success(`Updated ${item.name} for Room ${room?.number}.`);
      setEditingItemId(null);
    } catch (error) {
      setEditError(getAppwriteErrorMessage(error, 'Failed to update assignment.'));
    } finally {
      setBusyRowId(null);
    }
  }

  async function handleRemoveAssignment(item: ResolvedRoomAddonItem) {
    if (!room) return;
    setBusyRowId(item.assignment.$id);
    try {
      await deleteRoomAddon.mutateAsync(item.assignment.$id);
      toast.success(`Removed ${item.name} from Room ${room.number}.`);
      if (editingItemId === item.assignment.$id) {
        setEditingItemId(null);
      }
    } catch (error) {
      toast.error(getAppwriteErrorMessage(error, 'Failed to remove add-on from room.'));
    } finally {
      setBusyRowId(null);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Manage Add-ons · Room {room.number}</DialogTitle>
          <DialogDescription>
            Assign monthly catalog add-ons, toggle active status, or set a custom per-room price.
          </DialogDescription>
        </DialogHeader>

        {/* Live rent breakdown */}
        <div className="grid grid-cols-3 gap-2 rounded-lg border border-border bg-stone-50/90 p-3 text-xs">
          <div>
            <div className="text-muted-foreground">Base rent</div>
            <div className="mt-0.5 font-mono font-medium tabular-nums text-foreground">
              {formatIDR(pricing.basePrice)}
            </div>
          </div>
          <div>
            <div className="text-muted-foreground">Active add-ons</div>
            <div className="mt-0.5 font-mono font-medium tabular-nums text-teal-800">
              + {formatIDR(pricing.addonsTotal)}
            </div>
          </div>
          <div>
            <div className="text-muted-foreground">Total monthly</div>
            <div className="mt-0.5 font-mono font-semibold tabular-nums text-foreground">
              {formatIDR(pricing.totalMonthlyPrice)}
            </div>
          </div>
        </div>

        {/* Existing assignments */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Assigned Add-ons ({pricing.allAddons.length})
            </h3>
          </div>

          {pricing.allAddons.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border px-4 py-5 text-center text-xs text-muted-foreground">
              No add-ons assigned to Room {room.number} yet.
            </div>
          ) : (
            <div className="space-y-2">
              {pricing.allAddons.map((item) => {
                const isBusy = busyRowId === item.assignment.$id;
                const isEditingRow = editingItemId === item.assignment.$id;

                return (
                  <div
                    key={item.assignment.$id}
                    className="rounded-lg border border-border bg-card px-3 py-2.5 text-sm"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-medium text-foreground">{item.name}</span>
                          <Badge variant={item.isEffectivelyActive ? 'success' : 'neutral'}>
                            {item.isEffectivelyActive
                              ? 'Active'
                              : !item.isCatalogActive
                                ? 'Catalog disabled'
                                : 'Paused'}
                          </Badge>
                          {item.isCustomPrice ? (
                            <Badge variant="outline" className="text-[11px]">
                              Custom price
                            </Badge>
                          ) : null}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          <span className="font-mono font-medium tabular-nums text-foreground">
                            {formatIDR(item.unitPrice)}/mo
                          </span>
                          {item.isCustomPrice && item.addon ? (
                            <span className="font-mono text-[11px]">
                              (Catalog: {formatIDR(item.addon.pricePerMonth)})
                            </span>
                          ) : null}
                          {item.assignment.notes ? (
                            <span className="truncate">· {item.assignment.notes}</span>
                          ) : null}
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-7 px-2 text-xs"
                          disabled={isBusy}
                          onClick={() => void handleToggleAssignment(item)}
                        >
                          {isBusy ? (
                            <Loader2 className="size-3 animate-spin" />
                          ) : item.isAssignmentActive ? (
                            'Pause'
                          ) : (
                            'Activate'
                          )}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-stone-600 hover:text-stone-900"
                          disabled={isBusy}
                          onClick={() =>
                            isEditingRow ? setEditingItemId(null) : startInlineEdit(item)
                          }
                          aria-label={`Edit ${item.name} override`}
                        >
                          <Pencil className="size-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-stone-500 hover:bg-red-50 hover:text-red-700"
                          disabled={isBusy}
                          onClick={() => void handleRemoveAssignment(item)}
                          aria-label={`Remove ${item.name}`}
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    </div>

                    {isEditingRow ? (
                      <div className="mt-3 space-y-2.5 border-t border-border pt-2.5">
                        {editError ? (
                          <p className="text-xs text-destructive">{editError}</p>
                        ) : null}
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <div className="space-y-1">
                            <Label
                              htmlFor={`edit-price-${item.assignment.$id}`}
                              className="text-xs"
                            >
                              Custom Price (IDR)
                            </Label>
                            <Input
                              id={`edit-price-${item.assignment.$id}`}
                              type="number"
                              inputMode="numeric"
                              min={0}
                              step={10000}
                              placeholder={
                                item.addon
                                  ? `Catalog (${item.addon.pricePerMonth})`
                                  : 'Leave blank for catalog'
                              }
                              value={editCustomPrice}
                              onChange={(e) => setEditCustomPrice(e.target.value)}
                              disabled={isBusy}
                              className="h-8 text-xs"
                            />
                          </div>
                          <div className="space-y-1">
                            <Label
                              htmlFor={`edit-notes-${item.assignment.$id}`}
                              className="text-xs"
                            >
                              Notes
                            </Label>
                            <Input
                              id={`edit-notes-${item.assignment.$id}`}
                              placeholder="Optional note"
                              value={editNotes}
                              onChange={(e) => setEditNotes(e.target.value)}
                              disabled={isBusy}
                              className="h-8 text-xs"
                            />
                          </div>
                        </div>
                        <div className="flex justify-end gap-1.5">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 text-xs"
                            onClick={() => setEditingItemId(null)}
                            disabled={isBusy}
                          >
                            Cancel
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            className="h-7 text-xs"
                            onClick={() => void handleSaveInlineEdit(item)}
                            disabled={isBusy}
                          >
                            Save
                          </Button>
                        </div>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <Separator />

        {/* Assign new add-on */}
        <form onSubmit={handleAssignSubmit} className="space-y-3" noValidate>
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Assign New Add-on
            </h3>
            <Link
              href="/addons"
              className="text-xs font-medium text-teal-800 hover:underline"
              onClick={() => onOpenChange(false)}
            >
              Manage catalog
            </Link>
          </div>

          {submitError ? (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
            >
              {submitError}
            </div>
          ) : null}

          {availableAddons.length === 0 ? (
            <p className="rounded-lg border border-border bg-stone-50/70 px-3 py-2.5 text-xs text-muted-foreground">
              {addons.length === 0
                ? 'No add-ons exist in the catalog yet. Create one on the Add-ons page first.'
                : 'All active catalog add-ons are already assigned to this room.'}
            </p>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="assign-addon-select">Catalog Add-on *</Label>
                  <Select
                    value={values.addon}
                    onValueChange={(val) => setValues((prev) => ({ ...prev, addon: val }))}
                    disabled={createRoomAddon.isPending}
                  >
                    <SelectTrigger id="assign-addon-select">
                      <SelectValue placeholder="Select an add-on" />
                    </SelectTrigger>
                    <SelectContent>
                      {availableAddons.map((addon) => (
                        <SelectItem key={addon.$id} value={addon.$id}>
                          {addon.name} ({formatIDR(addon.pricePerMonth)})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {errors.addon ? <p className="text-xs text-destructive">{errors.addon}</p> : null}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="assign-custom-price">Custom Price Override (IDR)</Label>
                  <Input
                    id="assign-custom-price"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={10000}
                    placeholder={
                      selectedCatalogAddon
                        ? `Default ${selectedCatalogAddon.pricePerMonth}`
                        : 'Optional override'
                    }
                    value={values.customPricePerMonth}
                    onChange={(e) =>
                      setValues((prev) => ({ ...prev, customPricePerMonth: e.target.value }))
                    }
                    disabled={createRoomAddon.isPending}
                  />
                  {errors.customPricePerMonth ? (
                    <p className="text-xs text-destructive">{errors.customPricePerMonth}</p>
                  ) : null}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end">
                <div className="space-y-1.5">
                  <Label htmlFor="assign-notes">Notes</Label>
                  <Input
                    id="assign-notes"
                    placeholder="Optional room-specific note"
                    value={values.notes}
                    onChange={(e) => setValues((prev) => ({ ...prev, notes: e.target.value }))}
                    disabled={createRoomAddon.isPending}
                  />
                  {errors.notes ? <p className="text-xs text-destructive">{errors.notes}</p> : null}
                </div>

                <label className="flex h-9 items-center gap-2 rounded-md border border-border bg-stone-50/70 px-3 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={values.isActive}
                    onChange={(e) =>
                      setValues((prev) => ({ ...prev, isActive: e.target.checked }))
                    }
                    disabled={createRoomAddon.isPending}
                    className="size-4 rounded border-input accent-primary cursor-pointer"
                  />
                  <span className="font-medium text-foreground">Active immediately</span>
                </label>
              </div>

              <div className="flex justify-end">
                <Button type="submit" size="sm" disabled={createRoomAddon.isPending}>
                  {createRoomAddon.isPending ? (
                    <>
                      <Loader2 className="size-3.5 animate-spin" />
                      Assigning...
                    </>
                  ) : (
                    <>
                      <Plus className="size-3.5" />
                      Assign add-on
                    </>
                  )}
                </Button>
              </div>
            </>
          )}
        </form>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
