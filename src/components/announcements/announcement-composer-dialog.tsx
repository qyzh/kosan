'use client';

import * as React from 'react';
import { Loader2, Pin } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/components/providers/auth-provider';
import { useCreateAnnouncement, useUpdateAnnouncement } from '@/hooks/use-announcements';
import { announcementFormSchema, type AnnouncementFormValues } from '@/lib/schemas';
import {
  ANNOUNCEMENT_CATEGORIES,
  ANNOUNCEMENT_SERVICES,
  type AnnouncementRow,
  type AnnouncementService,
  type AnnouncementStatus,
  type RoomRow,
} from '@/lib/types';
import {
  ANNOUNCEMENT_CATEGORY_LABELS,
  ANNOUNCEMENT_SERVICE_LABELS,
  formatAnnouncementWindow,
} from '@/lib/format';
import { parseAppError, type AppErrorInfo } from '@/lib/errors';
import { FormErrorAlert } from '@/components/shared/form-error-alert';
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
import { NoticeBarItem, NoticeBoardNote } from '@/components/ui/notice';
import { Textarea } from '@/components/ui/textarea';
import {
  AnnouncementCategoryBadge,
  AnnouncementCategoryIcon,
  AnnouncementServiceBadge,
} from './announcement-badges';

export type ComposerMode = 'create' | 'edit' | 'reuse';

interface AnnouncementComposerDialogProps {
  open: boolean;
  mode: ComposerMode;
  announcement: AnnouncementRow | null;
  rooms: RoomRow[];
  onOpenChange: (open: boolean) => void;
}

function toLocalDateTimeValue(isoValue: string | null | undefined): string {
  if (!isoValue) return '';
  const date = new Date(isoValue);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function currentLocalDateTimeValue(): string {
  return toLocalDateTimeValue(new Date().toISOString());
}

function buildInitialValues(
  mode: ComposerMode,
  announcement: AnnouncementRow | null
): AnnouncementFormValues {
  if (!announcement || mode === 'create') {
    return {
      title: '',
      body: '',
      category: 'general',
      service: '',
      startsAt: currentLocalDateTimeValue(),
      endsAt: '',
      pinned: false,
      audience: 'all',
      roomIds: [],
      status: 'published',
    };
  }

  return {
    title: announcement.title,
    body: announcement.body,
    category: announcement.category,
    service: announcement.service ?? '',
    startsAt:
      mode === 'reuse'
        ? currentLocalDateTimeValue()
        : toLocalDateTimeValue(announcement.startsAt) || currentLocalDateTimeValue(),
    endsAt: mode === 'reuse' ? '' : toLocalDateTimeValue(announcement.endsAt),
    pinned: Boolean(announcement.pinned),
    audience: announcement.audience,
    roomIds: announcement.roomIds ?? [],
    status: mode === 'reuse' ? 'published' : announcement.status,
  };
}

export function AnnouncementComposerDialog({
  open,
  mode,
  announcement,
  rooms,
  onOpenChange,
}: AnnouncementComposerDialogProps) {
  const { user, capabilities } = useAuth();
  const createAnnouncement = useCreateAnnouncement();
  const updateAnnouncement = useUpdateAnnouncement();

  const [values, setValues] = React.useState<AnnouncementFormValues>(() =>
    buildInitialValues(mode, announcement)
  );
  const [errors, setErrors] = React.useState<
    Partial<Record<keyof AnnouncementFormValues, string>>
  >({});
  const [submitError, setSubmitError] = React.useState<AppErrorInfo | null>(null);

  React.useEffect(() => {
    if (open) {
      setValues(buildInitialValues(mode, announcement));
      setErrors({});
      setSubmitError(null);
    }
  }, [open, mode, announcement]);

  const sortedRooms = React.useMemo(
    () => [...rooms].sort((a, b) => a.number.localeCompare(b.number, undefined, { numeric: true })),
    [rooms]
  );

  const roomsById = React.useMemo(
    () => new Map(rooms.map((room) => [room.$id, room.number])),
    [rooms]
  );

  const isPending = createAnnouncement.isPending || updateAnnouncement.isPending;

  const authorName = user?.name?.trim() || user?.email?.split('@')[0] || 'Management';
  const authorRoleLabel = capabilities.isStaff ? 'Staff' : 'Admin';

  const previewTitle = values.title.trim() || 'Untitled announcement';
  const previewBody = values.body.trim() || 'Announcement details appear here...';
  const previewStartsIso = values.startsAt ? new Date(values.startsAt).toISOString() : null;
  const previewEndsIso = values.endsAt ? new Date(values.endsAt).toISOString() : null;
  const previewWindow = formatAnnouncementWindow(previewStartsIso, previewEndsIso);

  const previewAudienceLabel = React.useMemo(() => {
    if (values.audience === 'all') return 'All residents';
    if (values.roomIds.length === 0) return 'No rooms selected';
    const names = values.roomIds
      .map((id) => roomsById.get(id) ?? id)
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    return `Rooms: ${names.join(', ')}`;
  }, [values.audience, values.roomIds, roomsById]);

  function toggleRoomSelection(roomId: string) {
    setValues((prev) => {
      const exists = prev.roomIds.includes(roomId);
      const nextRoomIds = exists
        ? prev.roomIds.filter((id) => id !== roomId)
        : [...prev.roomIds, roomId];
      return { ...prev, roomIds: nextRoomIds };
    });
    if (errors.roomIds) setErrors((prev) => ({ ...prev, roomIds: undefined }));
  }

  async function handleSave(targetStatus: AnnouncementStatus) {
    setSubmitError(null);

    const parsed = announcementFormSchema.safeParse({
      ...values,
      status: targetStatus,
      roomIds: values.audience === 'rooms' ? values.roomIds : [],
    });

    if (!parsed.success) {
      const nextErrors: Partial<Record<keyof AnnouncementFormValues, string>> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof AnnouncementFormValues | undefined;
        if (key && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setErrors(nextErrors);
      return;
    }

    setErrors({});

    const startsAtIso = parsed.data.startsAt
      ? new Date(parsed.data.startsAt).toISOString()
      : new Date().toISOString();
    const endsAtIso = parsed.data.endsAt ? new Date(parsed.data.endsAt).toISOString() : null;

    const payload = {
      title: parsed.data.title,
      body: parsed.data.body,
      category: parsed.data.category,
      service: (parsed.data.service || null) as AnnouncementService | null,
      startsAt: startsAtIso,
      endsAt: endsAtIso,
      pinned: parsed.data.pinned,
      audience: parsed.data.audience,
      roomIds: parsed.data.audience === 'rooms' ? parsed.data.roomIds : [],
      status: targetStatus,
    };

    try {
      if (mode === 'edit' && announcement) {
        await updateAnnouncement.mutateAsync({ rowId: announcement.$id, input: payload });
        toast.success(
          targetStatus === 'draft'
            ? 'Announcement saved as draft.'
            : targetStatus === 'archived'
              ? 'Announcement archived.'
              : 'Announcement updated.'
        );
      } else {
        await createAnnouncement.mutateAsync(payload);
        toast.success(
          targetStatus === 'draft'
            ? 'Announcement saved as draft.'
            : 'Announcement published to resident portal.'
        );
      }
      onOpenChange(false);
    } catch (error) {
      setSubmitError(
        parseAppError(error, {
          context: 'announcement',
          fallback: 'Failed to save announcement.',
        })
      );
    }
  }

  const dialogTitle =
    mode === 'edit'
      ? 'Edit Announcement'
      : mode === 'reuse'
        ? 'Reuse Announcement'
        : 'New Announcement';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="xl">
        <DialogHeader>
          <DialogTitle>{dialogTitle}</DialogTitle>
          <DialogDescription>
            Broadcast a notice to residents on /portal. Notices automatically go live at the start
            time and expire after the end window.
          </DialogDescription>
        </DialogHeader>

        <FormErrorAlert error={submitError} />

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left: Form Controls */}
          <div className="space-y-3.5 lg:col-span-7">
            <div className="space-y-1.5">
              <Label htmlFor="announcement-title">Title *</Label>
              <Input
                id="announcement-title"
                placeholder="e.g. Wi-Fi router upgrade — Sat 14:00–16:00"
                maxLength={120}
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
              <Label htmlFor="announcement-body">Message *</Label>
              <Textarea
                id="announcement-body"
                rows={3}
                maxLength={2000}
                placeholder="Share clear details, affected floors, and any preparation residents need..."
                aria-invalid={Boolean(errors.body)}
                value={values.body}
                onChange={(e) => {
                  setValues((prev) => ({ ...prev, body: e.target.value }));
                  if (errors.body) setErrors((prev) => ({ ...prev, body: undefined }));
                }}
                disabled={isPending}
              />
              {errors.body ? <p className="text-xs text-destructive">{errors.body}</p> : null}
            </div>

            <div className="space-y-1.5">
              <Label>Category *</Label>
              <div className="flex flex-wrap gap-1.5">
                {ANNOUNCEMENT_CATEGORIES.map((category) => (
                  <Button
                    key={category}
                    type="button"
                    size="xs"
                    variant={values.category === category ? 'default' : 'outline'}
                    onClick={() => setValues((prev) => ({ ...prev, category }))}
                    disabled={isPending}
                  >
                    {ANNOUNCEMENT_CATEGORY_LABELS[category]}
                  </Button>
                ))}
              </div>
              {errors.category ? (
                <p className="text-xs text-destructive">{errors.category}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label>Affected Service (optional)</Label>
              <div className="flex flex-wrap gap-1.5">
                <Button
                  type="button"
                  size="xs"
                  variant={values.service === '' ? 'default' : 'outline'}
                  onClick={() => setValues((prev) => ({ ...prev, service: '' }))}
                  disabled={isPending}
                >
                  None
                </Button>
                {ANNOUNCEMENT_SERVICES.map((service) => (
                  <Button
                    key={service}
                    type="button"
                    size="xs"
                    variant={values.service === service ? 'default' : 'outline'}
                    onClick={() => setValues((prev) => ({ ...prev, service }))}
                    disabled={isPending}
                  >
                    {ANNOUNCEMENT_SERVICE_LABELS[service]}
                  </Button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="announcement-starts-at">Starts at</Label>
                <Input
                  id="announcement-starts-at"
                  type="datetime-local"
                  aria-invalid={Boolean(errors.startsAt)}
                  value={values.startsAt}
                  onChange={(e) => {
                    setValues((prev) => ({ ...prev, startsAt: e.target.value }));
                    if (errors.startsAt) setErrors((prev) => ({ ...prev, startsAt: undefined }));
                  }}
                  disabled={isPending}
                />
                {errors.startsAt ? (
                  <p className="text-xs text-destructive">{errors.startsAt}</p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="announcement-ends-at">Ends at (auto-expires)</Label>
                  {values.endsAt ? (
                    <Button
                      type="button"
                      variant="link"
                      size="xs"
                      onClick={() => setValues((prev) => ({ ...prev, endsAt: '' }))}
                      disabled={isPending}
                    >
                      Clear
                    </Button>
                  ) : null}
                </div>
                <Input
                  id="announcement-ends-at"
                  type="datetime-local"
                  aria-invalid={Boolean(errors.endsAt)}
                  value={values.endsAt}
                  onChange={(e) => {
                    setValues((prev) => ({ ...prev, endsAt: e.target.value }));
                    if (errors.endsAt) setErrors((prev) => ({ ...prev, endsAt: undefined }));
                  }}
                  disabled={isPending}
                />
                {errors.endsAt ? (
                  <p className="text-xs text-destructive">{errors.endsAt}</p>
                ) : null}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card px-3 py-2.5">
              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-foreground">
                <input
                  type="checkbox"
                  checked={values.pinned}
                  onChange={(e) => setValues((prev) => ({ ...prev, pinned: e.target.checked }))}
                  disabled={isPending}
                  className="size-4 accent-primary"
                />
                <Pin className="size-3.5 text-muted-foreground" />
                Pin to top of portal
              </label>

              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  size="xs"
                  variant={values.audience === 'all' ? 'default' : 'outline'}
                  onClick={() => {
                    setValues((prev) => ({ ...prev, audience: 'all' }));
                    if (errors.roomIds) setErrors((prev) => ({ ...prev, roomIds: undefined }));
                  }}
                  disabled={isPending}
                >
                  All residents
                </Button>
                <Button
                  type="button"
                  size="xs"
                  variant={values.audience === 'rooms' ? 'default' : 'outline'}
                  onClick={() => setValues((prev) => ({ ...prev, audience: 'rooms' }))}
                  disabled={isPending}
                >
                  Selected rooms
                </Button>
              </div>
            </div>

            {values.audience === 'rooms' ? (
              <div className="space-y-2 rounded-lg border border-dashed border-border p-3">
                <div className="text-xs font-medium text-neutral-foreground">Target rooms:</div>
                {sortedRooms.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No rooms available yet.</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {sortedRooms.map((room) => {
                      const selected = values.roomIds.includes(room.$id);
                      return (
                        <Button
                          key={room.$id}
                          type="button"
                          size="xs"
                          variant={selected ? 'default' : 'outline'}
                          onClick={() => toggleRoomSelection(room.$id)}
                          disabled={isPending}
                        >
                          <span className="font-mono">{room.number}</span>
                        </Button>
                      );
                    })}
                  </div>
                )}
                {errors.roomIds ? (
                  <p className="text-xs text-destructive">{errors.roomIds}</p>
                ) : null}
              </div>
            ) : null}
          </div>

          {/* Right: Live Resident Preview */}
          <div className="flex flex-col justify-between gap-4 rounded-lg border border-dashed border-border bg-background p-4 lg:col-span-5">
            <div className="space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold uppercase tracking-wider text-neutral-foreground">
                  Live Resident Preview
                </span>
                <Badge variant="neutral" size="xs">
                  {previewAudienceLabel}
                </Badge>
              </div>

              <div className="space-y-1.5">
                <div className="text-xs text-neutral-foreground">
                  Pinned Bar View (Urgent &amp; active Maintenance):
                </div>
                <NoticeBarItem category={values.category} surface="preview">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                      <AnnouncementCategoryIcon category={values.category} />
                      <AnnouncementCategoryBadge category={values.category} />
                      <span className="truncate text-xs font-semibold">{previewTitle}</span>
                    </div>
                    <Badge
                      variant={values.category === 'urgent' ? 'destructive-soft' : 'neutral'}
                      size="xs"
                      font="mono"
                    >
                      {previewWindow}
                    </Badge>
                  </div>
                </NoticeBarItem>
                {values.category === 'general' || values.category === 'info' ? (
                  <p className="text-xs text-muted-foreground">
                    Info &amp; General notices appear in the Notice Board card below.
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <div className="text-xs text-neutral-foreground">
                  Notice Board Card View (Concept B):
                </div>
                <NoticeBoardNote category={values.category}>
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <AnnouncementCategoryBadge category={values.category} />
                      {values.service ? (
                        <AnnouncementServiceBadge service={values.service} />
                      ) : null}
                    </div>
                    <span className="font-mono text-xs text-neutral-foreground">
                      {values.pinned ? 'Pinned · Just now' : 'Just now'}
                    </span>
                  </div>
                  <div className="mb-1 text-sm font-semibold text-foreground">{previewTitle}</div>
                  <p className="mb-2.5 whitespace-pre-wrap text-xs leading-relaxed text-neutral-foreground">
                    {previewBody}
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-border pt-2 text-xs text-neutral-foreground">
                    <span>
                      Posted by <strong className="text-foreground">{authorName}</strong> (
                      {authorRoleLabel})
                    </span>
                    <span className="font-mono">{previewWindow}</span>
                  </div>
                </NoticeBoardNote>
              </div>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={isPending}
          >
            Cancel
          </Button>
          {mode === 'edit' && announcement?.status !== 'archived' ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => void handleSave('archived')}
              disabled={isPending}
            >
              Archive
            </Button>
          ) : null}
          <Button
            type="button"
            variant="outline"
            onClick={() => void handleSave('draft')}
            disabled={isPending}
          >
            {isPending ? <Loader2 className="size-4 animate-spin" /> : null}
            Save draft
          </Button>
          <Button
            type="button"
            onClick={() => void handleSave('published')}
            disabled={isPending}
          >
            {isPending ? <Loader2 className="size-4 animate-spin" /> : null}
            {mode === 'edit' && announcement?.status === 'published'
              ? 'Save changes'
              : 'Publish announcement'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
