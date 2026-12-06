'use client';

import * as React from 'react';
import { Calendar, DoorOpen, Loader2, Pencil } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/components/providers/auth-provider';
import { AvatarUploadField } from '@/components/shared/avatar-upload-field';
import { PasswordChangeForm } from '@/components/shared/password-change-form';
import { UserHandleSelfServiceForm } from '@/components/shared/user-handle-self-service';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { updateResidentProfile } from '@/lib/api/profile';
import { parseAppError, type AppErrorInfo } from '@/lib/errors';
import { formatDate, TENANT_STATUS_LABELS } from '@/lib/format';
import {
  residentProfileUpdateSchema,
  type ResidentProfileUpdateValues,
} from '@/lib/schemas';
import { extractRoomLabel } from '@/lib/types';

type EditableValues = Pick<ResidentProfileUpdateValues, 'name' | 'phone' | 'origin'>;

export function ResidentProfileDialog({ children }: { children?: React.ReactNode }) {
  const { user, userHandle, tenantProfile, refreshAuth, refreshUserHandle } = useAuth();
  const [open, setOpen] = React.useState(false);
  const [values, setValues] = React.useState<EditableValues>({
    name: tenantProfile?.name ?? '',
    phone: tenantProfile?.phone ?? '',
    origin: tenantProfile?.origin ?? '',
  });
  const [errors, setErrors] = React.useState<Partial<Record<keyof EditableValues, string>>>({});
  const [submitError, setSubmitError] = React.useState<AppErrorInfo | null>(null);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (open) {
      setValues({
        name: tenantProfile?.name ?? '',
        phone: tenantProfile?.phone ?? '',
        origin: tenantProfile?.origin ?? '',
      });
      setErrors({});
      setSubmitError(null);
    }
  }, [open, tenantProfile?.name, tenantProfile?.phone, tenantProfile?.origin]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError(null);

    const parsed = residentProfileUpdateSchema.safeParse(values);
    if (!parsed.success) {
      const nextErrors: Partial<Record<keyof EditableValues, string>> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof EditableValues | undefined;
        if (key && !nextErrors[key]) nextErrors[key] = issue.message;
      }
      setErrors(nextErrors);
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      const result = await updateResidentProfile(parsed.data);
      toast.success('Profile saved.');
      if (result.avatar?.warning) toast.warning(result.avatar.warning);
      await Promise.all([refreshAuth(), refreshUserHandle()]);
    } catch (caught) {
      setSubmitError(
        parseAppError(caught, {
          context: 'tenant',
          fallback: 'Failed to save profile.',
        })
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleAvatarSaved() {
    await Promise.all([refreshAuth(), refreshUserHandle()]);
  }

  const roomNumber = tenantProfile
    ? (extractRoomLabel(tenantProfile.room)?.number ?? tenantProfile.roomNumberSnapshot)
    : null;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm">
          <Pencil className="size-3.5" />
          {children ?? 'Edit profile'}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Account & Profile</DialogTitle>
          <DialogDescription>
            Update your contact details and account settings. Lease and identity details are
            read-only.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <AvatarUploadField
            avatarFileId={userHandle?.avatarFileId}
            name={tenantProfile?.name ?? user?.name}
            email={user?.email}
            onSaved={handleAvatarSaved}
          />

          <form onSubmit={handleSubmit} className="space-y-3" noValidate>
            <div className="text-sm font-medium text-foreground">Contact details</div>
            <div className="space-y-1.5">
              <Label htmlFor="resident-profile-name">Name</Label>
              <Input
                id="resident-profile-name"
                value={values.name}
                onChange={(event) => {
                  setValues((current) => ({ ...current, name: event.target.value }));
                  setErrors((current) => ({ ...current, name: undefined }));
                }}
                aria-invalid={Boolean(errors.name)}
                maxLength={100}
                disabled={saving}
              />
              {errors.name ? <p className="text-xs text-destructive">{errors.name}</p> : null}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="resident-profile-phone">Phone</Label>
                <Input
                  id="resident-profile-phone"
                  value={values.phone}
                  onChange={(event) => {
                    setValues((current) => ({ ...current, phone: event.target.value }));
                    setErrors((current) => ({ ...current, phone: undefined }));
                  }}
                  aria-invalid={Boolean(errors.phone)}
                  maxLength={20}
                  disabled={saving}
                />
                {errors.phone ? (
                  <p className="text-xs text-destructive">{errors.phone}</p>
                ) : null}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="resident-profile-origin">Origin</Label>
                <Input
                  id="resident-profile-origin"
                  value={values.origin}
                  onChange={(event) => {
                    setValues((current) => ({ ...current, origin: event.target.value }));
                    setErrors((current) => ({ ...current, origin: undefined }));
                  }}
                  aria-invalid={Boolean(errors.origin)}
                  maxLength={100}
                  disabled={saving}
                />
                {errors.origin ? (
                  <p className="text-xs text-destructive">{errors.origin}</p>
                ) : null}
              </div>
            </div>
            {submitError ? (
              <p className="text-xs text-destructive" role="alert">
                {submitError.message}
              </p>
            ) : null}
            <Button type="submit" size="sm" disabled={saving}>
              {saving ? <Loader2 className="size-3.5 animate-spin" /> : null}
              Save profile
            </Button>
          </form>

          <Separator />

          <div className="space-y-2">
            <div className="text-sm font-medium text-foreground">Lease details (read-only)</div>
            <dl className="grid gap-3 rounded-lg border border-border bg-muted/40 p-3 sm:grid-cols-2">
              <div>
                <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <DoorOpen className="size-3" />
                  Room
                </dt>
                <dd className="text-sm font-medium text-foreground">{roomNumber ?? '—'}</dd>
              </div>
              <div>
                <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Calendar className="size-3" />
                  Move-in date
                </dt>
                <dd className="text-sm font-medium text-foreground">
                  {tenantProfile ? formatDate(tenantProfile.moveInDate) : '—'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Due day</dt>
                <dd className="font-mono text-sm font-medium text-foreground">
                  {tenantProfile ? `${tenantProfile.dueDay}` : '—'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Status</dt>
                <dd>
                  {tenantProfile ? (
                    <Badge
                      variant={tenantProfile.status === 'active' ? 'success' : 'neutral'}
                      size="xs"
                    >
                      {TENANT_STATUS_LABELS[tenantProfile.status]}
                    </Badge>
                  ) : (
                    <span className="text-sm text-muted-foreground">—</span>
                  )}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs text-muted-foreground">KTP / ID number</dt>
                <dd className="font-mono text-sm font-medium text-foreground">
                  {tenantProfile?.idNumber ?? '—'}
                </dd>
              </div>
            </dl>
          </div>

          <Separator />

          <UserHandleSelfServiceForm />

          <Separator />

          <PasswordChangeForm />
        </div>
      </DialogContent>
    </Dialog>
  );
}
