'use client';

import * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  KeyRound,
  Loader2,
  Paperclip,
  ShieldCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useCreateTenant, useUpdateTenant } from '@/hooks/use-tenants';
import { USER_HANDLES_QUERY_KEY, useAdminSetUserHandle } from '@/hooks/use-user-handles';
import { createResidentAuthUser, verifyResidentAuthUser } from '@/lib/api/resident-users';
import type { VerifiedResidentUser } from '@/lib/resident-user-validation';
import {
  deleteKosFile,
  formatByteSize,
  formatOptimizationNote,
  KOS_FILE_ACCEPT,
  uploadAdminPrivateFile,
  validateKosFile,
} from '@/lib/api/storage';
import { parseAppError, type AppErrorInfo } from '@/lib/errors';
import { tenantFormSchema, type TenantFormValues } from '@/lib/schemas';
import {
  extractRoomId,
  TENANT_STATUSES,
  type RoomRow,
  type TenantRow,
  type UserHandleRow,
} from '@/lib/types';
import {
  ROOM_STATUS_LABELS,
  ROOM_TYPE_LABELS,
  TENANT_STATUS_LABELS,
  toDateInputValue,
} from '@/lib/format';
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
import { FormErrorAlert } from '@/components/shared/form-error-alert';
import { PrivateFilePreview } from '@/components/shared/private-file-preview';

const UNASSIGNED_ROOM = '__unassigned__';

interface TenantFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tenant: TenantRow | null;
  rooms: RoomRow[];
  userHandlesByAuthId?: Map<string, UserHandleRow>;
}

function getTodayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function toFormValues(
  tenant: TenantRow | null,
  userHandlesByAuthId?: Map<string, UserHandleRow>
): TenantFormValues {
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
      loginId: '',
    };
  }

  const existingHandle = tenant.userId ? userHandlesByAuthId?.get(tenant.userId) : undefined;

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
    loginId: existingHandle?.loginId ?? '',
  };
}

export function TenantFormDialog({
  open,
  onOpenChange,
  tenant,
  rooms,
  userHandlesByAuthId,
}: TenantFormDialogProps) {
  const isEditing = Boolean(tenant);
  const createTenant = useCreateTenant();
  const updateTenant = useUpdateTenant();
  const adminSetUserHandle = useAdminSetUserHandle();
  const queryClient = useQueryClient();

  const [verifiedUser, setVerifiedUser] = React.useState<VerifiedResidentUser | null>(null);
  const [verifyError, setVerifyError] = React.useState<string | null>(null);
  const [verifyingUser, setVerifyingUser] = React.useState(false);
  const [createOpen, setCreateOpen] = React.useState(false);
  const [creatingUser, setCreatingUser] = React.useState(false);
  const [createEmail, setCreateEmail] = React.useState('');
  const [createPassword, setCreatePassword] = React.useState('');
  const [createHandle, setCreateHandle] = React.useState('');
  const [createError, setCreateError] = React.useState<string | null>(null);
  const [createdCredentials, setCreatedCredentials] = React.useState<{
    email: string;
    password: string;
    loginId: string | null;
  } | null>(null);

  const [values, setValues] = React.useState<TenantFormValues>(() =>
    toFormValues(tenant, userHandlesByAuthId)
  );
  const [selectedIdFile, setSelectedIdFile] = React.useState<File | null>(null);
  const [removeExistingIdScan, setRemoveExistingIdScan] = React.useState(false);
  const [idScanError, setIdScanError] = React.useState<string | null>(null);
  const [uploadingFile, setUploadingFile] = React.useState(false);
  const [errors, setErrors] = React.useState<Partial<Record<keyof TenantFormValues, string>>>({});
  const [submitError, setSubmitError] = React.useState<AppErrorInfo | null>(null);

  React.useEffect(() => {
    if (open) {
      setValues(toFormValues(tenant, userHandlesByAuthId));
      setSelectedIdFile(null);
      setRemoveExistingIdScan(false);
      setIdScanError(null);
      setErrors({});
      setSubmitError(null);
      setVerifiedUser(null);
      setVerifyError(null);
      setCreateOpen(false);
      setCreateEmail('');
      setCreatePassword('');
      setCreateHandle('');
      setCreateError(null);
      setCreatedCredentials(null);
    }
  }, [open, tenant, userHandlesByAuthId]);

  async function handleVerifyUser() {
    setVerifyError(null);
    setVerifiedUser(null);
    setVerifyingUser(true);
    try {
      const result = await verifyResidentAuthUser(values.userId.trim());
      setVerifiedUser(result);
      setValues((prev) => ({
        ...prev,
        userId: result.$id,
        loginId: result.loginId ?? prev.loginId,
      }));
    } catch (error) {
      setVerifyError(error instanceof Error ? error.message : 'Unable to verify that account.');
    } finally {
      setVerifyingUser(false);
    }
  }

  function handleGeneratePassword() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
    const bytes = new Uint32Array(12);
    crypto.getRandomValues(bytes);
    setCreatePassword(Array.from(bytes, (b) => chars[b % chars.length]).join(''));
  }

  async function handleCreateLogin() {
    setCreateError(null);
    setCreatingUser(true);
    try {
      const created = await createResidentAuthUser({
        name: values.name.trim(),
        email: createEmail.trim(),
        password: createPassword,
        loginId: createHandle.trim() || undefined,
      });
      setVerifiedUser(created);
      setVerifyError(null);
      setValues((prev) => ({
        ...prev,
        userId: created.$id,
        loginId: created.loginId ?? '',
      }));
      setCreatedCredentials({
        email: created.email,
        password: createPassword,
        loginId: created.loginId,
      });
      setCreateOpen(false);
      setCreatePassword('');
      void queryClient.invalidateQueries({ queryKey: USER_HANDLES_QUERY_KEY });
      toast.success('Resident login created and ready to link.');
    } catch (error) {
      setCreateError(error instanceof Error ? error.message : 'Failed to create login account.');
    } finally {
      setCreatingUser(false);
    }
  }

  async function handleCopyCredentials() {
    if (!createdCredentials) return;
    const text = [
      `Email: ${createdCredentials.email}`,
      createdCredentials.loginId ? `User ID: ${createdCredentials.loginId}` : null,
      `Password: ${createdCredentials.password}`,
    ]
      .filter(Boolean)
      .join('\n');
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Login details copied.');
    } catch {
      toast.error('Unable to copy automatically. Please copy the details manually.');
    }
  }

  const isPending =
    creatingUser ||
    verifyingUser ||
    uploadingFile ||
    createTenant.isPending ||
    updateTenant.isPending ||
    adminSetUserHandle.isPending;

  function handleIdFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    if (!file) {
      setSelectedIdFile(null);
      setIdScanError(null);
      return;
    }
    const validationError = validateKosFile(file);
    if (validationError) {
      setSelectedIdFile(null);
      setIdScanError(validationError);
      return;
    }
    setSelectedIdFile(file);
    setRemoveExistingIdScan(false);
    setIdScanError(null);
  }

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
    const existingIdScanFileId = tenant?.idScanFileId ?? null;
    let nextIdScanFileId: string | null = removeExistingIdScan ? null : existingIdScanFileId;
    let uploadedNewFileId: string | null = null;
    let optimizationSummary: string | null = null;

    if (selectedIdFile) {
      setUploadingFile(true);
      try {
        const uploaded = await uploadAdminPrivateFile(selectedIdFile, {
          onOptimized: (result) => {
            optimizationSummary = formatOptimizationNote(result);
          },
        });
        uploadedNewFileId = uploaded.$id;
        nextIdScanFileId = uploaded.$id;
      } catch (error) {
        setUploadingFile(false);
        setSubmitError(
          parseAppError(error, {
            context: 'storage',
            fallback: 'Failed to upload ID scan to private bucket kos-files.',
          })
        );
        return;
      }
      setUploadingFile(false);
    }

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
      idScanFileId: nextIdScanFileId,
      status: parsed.data.status,
      room: roomId,
      userId: parsed.data.userId === '' ? null : parsed.data.userId,
      roomNumberSnapshot: selectedRoom ? selectedRoom.number : null,
    };

    try {
      if (tenant) {
        await updateTenant.mutateAsync({ rowId: tenant.$id, input: payload });
        toast.success(
          optimizationSummary
            ? `Tenant ${payload.name} updated (${optimizationSummary}).`
            : `Tenant ${payload.name} updated.`
        );
      } else {
        await createTenant.mutateAsync(payload);
        toast.success(
          optimizationSummary
            ? `Tenant ${payload.name} added (${optimizationSummary}).`
            : `Tenant ${payload.name} added.`
        );
      }

      if (existingIdScanFileId && existingIdScanFileId !== nextIdScanFileId) {
        void deleteKosFile(existingIdScanFileId).catch(() => undefined);
      }

      const trimmedLoginId = parsed.data.loginId.trim().toLowerCase();
      const existingLoginId = payload.userId
        ? (userHandlesByAuthId?.get(payload.userId)?.loginId ?? '')
        : '';

      if (payload.userId && trimmedLoginId && trimmedLoginId !== existingLoginId) {
        try {
          await adminSetUserHandle.mutateAsync({
            authUserId: payload.userId,
            loginId: trimmedLoginId,
          });
          toast.success(`Login User ID set to ${trimmedLoginId}.`);
        } catch (handleError) {
          const info = parseAppError(handleError, {
            context: 'handle',
            fallback: 'Tenant saved, but failed to update Login User ID.',
          });
          setErrors((prev) => ({ ...prev, loginId: info.message }));
          setSubmitError(info);
          return;
        }
      }

      onOpenChange(false);
    } catch (error) {
      if (uploadedNewFileId) {
        void deleteKosFile(uploadedNewFileId).catch(() => undefined);
      }
      setSubmitError(
        parseAppError(error, {
          context: 'tenant',
          fallback: 'Failed to save tenant record.',
        })
      );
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

        <FormErrorAlert error={submitError} />

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="tenant-name">Full Name *</Label>
              <Input
                id="tenant-name"
                placeholder="e.g. Budi Santoso"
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
              <Label htmlFor="tenant-phone">Phone / WhatsApp *</Label>
              <Input
                id="tenant-phone"
                type="tel"
                placeholder="e.g. 081234567890"
                aria-invalid={Boolean(errors.phone)}
                value={values.phone}
                onChange={(e) => {
                  setValues((prev) => ({ ...prev, phone: e.target.value }));
                  if (errors.phone) setErrors((prev) => ({ ...prev, phone: undefined }));
                }}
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
                aria-invalid={Boolean(errors.idNumber)}
                value={values.idNumber}
                onChange={(e) => {
                  setValues((prev) => ({ ...prev, idNumber: e.target.value }));
                  if (errors.idNumber) setErrors((prev) => ({ ...prev, idNumber: undefined }));
                }}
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
              <p className="text-xs text-muted-foreground">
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
                aria-invalid={Boolean(errors.moveInDate)}
                value={values.moveInDate}
                onChange={(e) => {
                  setValues((prev) => ({ ...prev, moveInDate: e.target.value }));
                  if (errors.moveInDate) setErrors((prev) => ({ ...prev, moveInDate: undefined }));
                }}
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
                aria-invalid={Boolean(errors.moveOutDate)}
                value={values.moveOutDate}
                onChange={(e) => {
                  setValues((prev) => ({ ...prev, moveOutDate: e.target.value }));
                  if (errors.moveOutDate) setErrors((prev) => ({ ...prev, moveOutDate: undefined }));
                }}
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
                aria-invalid={Boolean(errors.dueDay)}
                value={values.dueDay}
                onChange={(e) => {
                  setValues((prev) => ({ ...prev, dueDay: e.target.value }));
                  if (errors.dueDay) setErrors((prev) => ({ ...prev, dueDay: undefined }));
                }}
                disabled={isPending}
              />
              {errors.dueDay ? <p className="text-xs text-destructive">{errors.dueDay}</p> : null}
            </div>
          </div>

          <div className="space-y-2.5 rounded-lg border border-border bg-muted/40 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor="tenant-id-scan">ID Scan (KTP / Passport)</Label>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-brand-foreground">
                <ShieldCheck className="size-3" />
                kos-admin &amp; kos-staff
              </span>
            </div>

            {tenant?.idScanFileId && !removeExistingIdScan && !selectedIdFile ? (
              <PrivateFilePreview
                fileId={tenant.idScanFileId}
                fallbackLabel="ID Scan"
                alt={`${tenant.name} ID scan`}
                onRemove={() => setRemoveExistingIdScan(true)}
                removeLabel="Remove scan"
                removing={isPending}
              />
            ) : null}

            {removeExistingIdScan && !selectedIdFile ? (
              <div className="flex items-center justify-between rounded-md border border-warning-border bg-warning-subtle px-3 py-2 text-xs text-warning-foreground">
                <span>Current ID scan will be removed when you save.</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => setRemoveExistingIdScan(false)}
                  disabled={isPending}
                >
                  Undo
                </Button>
              </div>
            ) : null}

            <div className="flex items-center gap-2">
              <Input
                id="tenant-id-scan"
                type="file"
                accept={KOS_FILE_ACCEPT}
                onChange={handleIdFileChange}
                disabled={isPending}
                inputSize="sm"
              />
              {selectedIdFile ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setSelectedIdFile(null)}
                  disabled={isPending}
                  aria-label="Clear selected ID scan"
                >
                  <X className="size-4" />
                </Button>
              ) : null}
            </div>

            {selectedIdFile ? (
              <p className="flex items-center gap-1.5 text-xs text-brand-foreground">
                <Paperclip className="size-3" />
                Ready to upload: {selectedIdFile.name} ({formatByteSize(selectedIdFile.size)})
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">
                JPG, PNG, WEBP, GIF, or PDF up to 5 MB in private bucket{' '}
                <code className="font-mono">kos-files</code> (never public). Photos are
                auto-optimized to HD.
              </p>
            )}
            {idScanError ? <p className="text-xs text-destructive">{idScanError}</p> : null}
          </div>

          <div className="space-y-1.5 rounded-lg border border-border bg-muted/40 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor="tenant-user-id">Appwrite User ID (Portal Access)</Label>
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => setCreateOpen((prev) => !prev)}
                disabled={isPending}
              >
                <UserPlus className="size-3.5" />
                {createOpen ? 'Hide create form' : 'Create login'}
              </Button>
            </div>
            <div className="flex items-center gap-2">
              <Input
                id="tenant-user-id"
                inputSize="sm"
                font="mono"
                placeholder="Paste User $id or email, then Verify — or create a login"
                value={values.userId}
                onChange={(e) => {
                  setValues((prev) => ({ ...prev, userId: e.target.value }));
                  setVerifiedUser(null);
                  setVerifyError(null);
                }}
                disabled={isPending}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleVerifyUser()}
                disabled={isPending || !values.userId.trim()}
              >
                {verifyingUser ? <Loader2 className="size-3.5 animate-spin" /> : null}
                Verify
              </Button>
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              When set, grants <code className="font-mono">Role.user(userId)</code> read access to
              this row so the resident can sign into <code className="font-mono">/portal</code> and
              submit tickets for their room.
            </p>
            {errors.userId ? <p className="text-xs text-destructive">{errors.userId}</p> : null}
            {verifyError ? <p className="text-xs text-destructive">{verifyError}</p> : null}

            {verifiedUser ? (
              <div className="kos-item-enter mt-2 space-y-2 rounded-md border border-brand-border bg-brand-subtle p-3 text-xs text-brand-foreground">
                <div className="flex flex-wrap items-center gap-2">
                  <CheckCircle2 className="size-4 shrink-0" />
                  <span className="font-medium">{verifiedUser.name || verifiedUser.email}</span>
                  <Badge variant={verifiedUser.status ? 'success' : 'neutral'}>
                    {verifiedUser.status ? 'Active' : 'Disabled'}
                  </Badge>
                </div>
                <div className="font-mono">{verifiedUser.email}</div>
                <div className="font-mono">ID: {verifiedUser.$id}</div>
                {verifiedUser.loginId ? (
                  <div className="font-mono">User ID: {verifiedUser.loginId}</div>
                ) : null}
                {verifiedUser.isAdmin || verifiedUser.isStaff ? (
                  <div className="flex items-start gap-1.5 rounded-md border border-warning-border bg-warning-subtle px-2.5 py-2 text-warning-foreground">
                    <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                    <span>
                      This account belongs to{' '}
                      <code className="font-mono">
                        {verifiedUser.isAdmin ? 'kos-admin' : 'kos-staff'}
                      </code>{' '}
                      and will open the operations dashboard instead of{' '}
                      <code className="font-mono">/portal</code>.
                    </span>
                  </div>
                ) : null}
                {verifiedUser.linkedTenant && verifiedUser.linkedTenant.id !== tenant?.$id ? (
                  <div className="flex items-start gap-1.5 rounded-md border border-warning-border bg-warning-subtle px-2.5 py-2 text-warning-foreground">
                    <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                    <span>
                      Already linked to resident{' '}
                      <span className="font-medium">{verifiedUser.linkedTenant.name}</span>.
                    </span>
                  </div>
                ) : null}
                {createdCredentials ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-brand-border pt-2">
                    <span>
                      Click {isEditing ? 'Save changes' : 'Create tenant'} below to finish
                      linking this account.
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      onClick={() => void handleCopyCredentials()}
                    >
                      <Copy className="size-3.5" />
                      Copy login details
                    </Button>
                  </div>
                ) : null}
              </div>
            ) : null}

            {createOpen ? (
              <div className="kos-item-enter mt-2 space-y-3 rounded-md border border-border bg-background p-3">
                <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                  <KeyRound className="size-3.5" />
                  Create Resident Login
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="create-resident-email">Login Email *</Label>
                  <Input
                    id="create-resident-email"
                    type="email"
                    inputSize="sm"
                    placeholder="resident@example.com"
                    value={createEmail}
                    onChange={(e) => setCreateEmail(e.target.value)}
                    disabled={isPending}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="create-resident-password">Initial Password *</Label>
                  <div className="flex items-center gap-2">
                    <Input
                      id="create-resident-password"
                      inputSize="sm"
                      font="mono"
                      placeholder="At least 8 characters"
                      value={createPassword}
                      onChange={(e) => setCreatePassword(e.target.value)}
                      disabled={isPending}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleGeneratePassword}
                      disabled={isPending}
                    >
                      Generate
                    </Button>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="create-resident-handle">Login User ID (handle#123)</Label>
                  <Input
                    id="create-resident-handle"
                    inputSize="sm"
                    font="mono"
                    placeholder="Optional — e.g. budi#482 (auto-generated if blank)"
                    value={createHandle}
                    onChange={(e) => setCreateHandle(e.target.value)}
                    disabled={isPending}
                  />
                </div>
                {createError ? <p className="text-xs text-destructive">{createError}</p> : null}
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void handleCreateLogin()}
                  disabled={isPending || !createEmail.trim() || !createPassword}
                >
                  {creatingUser ? <Loader2 className="size-3.5 animate-spin" /> : null}
                  Create &amp; link account
                </Button>
              </div>
            ) : null}

            {values.userId.trim() ? (
              <div className="mt-3 space-y-1.5 border-t border-border pt-3">
                <Label htmlFor="tenant-login-id">Login User ID (handle#123)</Label>
                <Input
                  id="tenant-login-id"
                  inputSize="sm"
                  font="mono"
                  aria-invalid={Boolean(errors.loginId)}
                  placeholder="Optional — e.g. budi#482 (override handle and 3-digit tag)"
                  value={values.loginId}
                  onChange={(e) => {
                    setValues((prev) => ({ ...prev, loginId: e.target.value }));
                    if (errors.loginId) setErrors((prev) => ({ ...prev, loginId: undefined }));
                  }}
                  disabled={isPending}
                />
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Optional admin override. Leave blank to keep the user&apos;s auto-generated{' '}
                  <code className="font-mono">handle#123</code>.
                </p>
                {errors.loginId ? (
                  <p className="text-xs text-destructive">{errors.loginId}</p>
                ) : null}
              </div>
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
                  {uploadingFile ? 'Uploading ID scan...' : 'Saving...'}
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
