'use client';

import * as React from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useCreateAddon, useUpdateAddon } from '@/hooks/use-addons';
import { parseAppError, type AppErrorInfo } from '@/lib/errors';
import { addonFormSchema, type AddonFormValues } from '@/lib/schemas';
import type { AddonRow } from '@/lib/types';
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

interface AddonFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  addon: AddonRow | null;
}

const EMPTY_FORM: AddonFormValues = {
  name: '',
  description: '',
  pricePerMonth: '',
  isActive: true,
};

function toFormValues(addon: AddonRow | null): AddonFormValues {
  if (!addon) return EMPTY_FORM;
  return {
    name: addon.name,
    description: addon.description ?? '',
    pricePerMonth: String(addon.pricePerMonth),
    isActive: addon.isActive !== false,
  };
}

export function AddonFormDialog({ open, onOpenChange, addon }: AddonFormDialogProps) {
  const isEditing = Boolean(addon);
  const createAddon = useCreateAddon();
  const updateAddon = useUpdateAddon();

  const [values, setValues] = React.useState<AddonFormValues>(() => toFormValues(addon));
  const [errors, setErrors] = React.useState<Partial<Record<keyof AddonFormValues, string>>>({});
  const [submitError, setSubmitError] = React.useState<AppErrorInfo | null>(null);

  React.useEffect(() => {
    if (open) {
      setValues(toFormValues(addon));
      setErrors({});
      setSubmitError(null);
    }
  }, [open, addon]);

  const isPending = createAddon.isPending || updateAddon.isPending;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError(null);

    const parsed = addonFormSchema.safeParse(values);
    if (!parsed.success) {
      const nextErrors: Partial<Record<keyof AddonFormValues, string>> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof AddonFormValues | undefined;
        if (key && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    const payload = {
      name: parsed.data.name,
      description: parsed.data.description === '' ? null : parsed.data.description,
      pricePerMonth: Number(parsed.data.pricePerMonth),
      isActive: parsed.data.isActive,
    };

    try {
      if (addon) {
        await updateAddon.mutateAsync({ rowId: addon.$id, input: payload });
        toast.success(`Add-on "${payload.name}" updated.`);
      } else {
        await createAddon.mutateAsync(payload);
        toast.success(`Add-on "${payload.name}" created.`);
      }
      onOpenChange(false);
    } catch (error) {
      const info = parseAppError(error, {
        context: 'addon',
        fallback: 'Failed to save add-on.',
      });
      if (info.field === 'name') {
        setErrors((prev) => ({ ...prev, name: info.message }));
      }
      setSubmitError(info);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{isEditing ? `Edit ${addon?.name}` : 'Add New Catalog Add-on'}</DialogTitle>
          <DialogDescription>
            {isEditing
              ? 'Update the default monthly rate, description, or availability for this add-on.'
              : 'Create a reusable monthly add-on that can be assigned to any room.'}
          </DialogDescription>
        </DialogHeader>

        <FormErrorAlert error={submitError} />

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="addon-name">Add-on Name *</Label>
            <Input
              id="addon-name"
              placeholder="e.g. Wi-Fi, Laundry, Parking"
              aria-invalid={Boolean(errors.name)}
              value={values.name}
              onChange={(e) => {
                setValues((prev) => ({ ...prev, name: e.target.value }));
                if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
              }}
              disabled={isPending}
            />
            {errors.name ? <p className="text-xs text-destructive">{errors.name}</p> : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="addon-price">Default Monthly Price (IDR) *</Label>
            <Input
              id="addon-price"
              type="number"
              inputMode="numeric"
              min={0}
              step={10000}
              placeholder="e.g. 100000"
              aria-invalid={Boolean(errors.pricePerMonth)}
              value={values.pricePerMonth}
              onChange={(e) => {
                setValues((prev) => ({ ...prev, pricePerMonth: e.target.value }));
                if (errors.pricePerMonth) {
                  setErrors((prev) => ({ ...prev, pricePerMonth: undefined }));
                }
              }}
              disabled={isPending}
            />
            <p className="text-xs text-muted-foreground">
              Rooms can optionally override this rate per room assignment.
            </p>
            {errors.pricePerMonth ? (
              <p className="text-xs text-destructive">{errors.pricePerMonth}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="addon-description">Description</Label>
            <Textarea
              id="addon-description"
              rows={2}
              placeholder="Optional details about what is included"
              value={values.description}
              onChange={(e) => setValues((prev) => ({ ...prev, description: e.target.value }))}
              disabled={isPending}
            />
            {errors.description ? (
              <p className="text-xs text-destructive">{errors.description}</p>
            ) : null}
          </div>

          <label className="flex items-start gap-3 rounded-lg border border-border bg-muted/40 p-3 cursor-pointer">
            <input
              type="checkbox"
              checked={values.isActive}
              onChange={(e) => setValues((prev) => ({ ...prev, isActive: e.target.checked }))}
              disabled={isPending}
              className="mt-0.5 size-4 rounded border-input accent-primary cursor-pointer"
            />
            <span className="space-y-0.5 text-xs">
              <span className="block font-medium text-foreground">Active in catalog</span>
              <span className="block text-muted-foreground">
                Inactive add-ons are excluded from monthly room rent totals and cannot be newly
                assigned.
              </span>
            </span>
          </label>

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
                'Create add-on'
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
