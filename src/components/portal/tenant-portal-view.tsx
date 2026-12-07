'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowUpRight,
  Building2,
  Calendar,
  Loader2,
  LogOut,
  MessageSquareText,
  Paperclip,
  Phone,
  Plus,
  RefreshCw,
  Wrench,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/components/providers/auth-provider';
import { usePortalAnnouncements } from '@/hooks/use-announcements';
import { useMyBills } from '@/hooks/use-payments';
import { useCreatePortalTicket, useMyTickets } from '@/hooks/use-tickets';
import { partitionPortalAnnouncements } from '@/lib/announcements';
import {
  deleteKosFile,
  formatByteSize,
  formatOptimizationNote,
  TICKET_ATTACHMENT_ACCEPT,
  uploadTicketAttachment,
  validateTicketAttachment,
} from '@/lib/api/storage';
import { ticketCreateSchema, type TicketCreateFormValues } from '@/lib/schemas';
import type { AnnouncementRow } from '@/lib/types';
import {
  extractRoomId,
  extractRoomLabel,
  TICKET_CATEGORIES,
  TICKET_PRIORITIES,
  TICKET_STATUSES,
} from '@/lib/types';
import {
  formatDate,
  formatDateTime,
  TENANT_STATUS_LABELS,
  TICKET_CATEGORY_LABELS,
  TICKET_PRIORITY_LABELS,
  TICKET_STATUS_LABELS,
} from '@/lib/format';
import { parseAppError, type AppErrorInfo } from '@/lib/errors';
import { FormErrorAlert } from '@/components/shared/form-error-alert';
import { SketchIllustration } from '@/components/shared/sketch-illustration';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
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
} from '@/components/tickets/ticket-badges';
import { TicketAttachmentPreview } from '@/components/tickets/ticket-attachment-preview';
import { BillPicker, TicketBillChip } from '@/components/tickets/ticket-bill';
import { MyUserIdCard } from '@/components/shared/user-handle-self-service';
import { AccountAvatar } from '@/components/shared/account-avatar';
import {
  PortalNoticeBoard,
  type NoticeBoardFocusRequest,
} from '@/components/portal/portal-notice-board';
import {
  PortalPinnedNoticeBar,
  type PinnedBarFocusRequest,
} from '@/components/portal/portal-pinned-notice-bar';
import { ResidentProfileDialog } from '@/components/portal/resident-profile-dialog';
import { useDismissedAnnouncements } from '@/components/portal/use-dismissed-announcements';

const DEFAULT_FORM_VALUES: TicketCreateFormValues = {
  category: 'repair',
  title: '',
  description: '',
  priority: 'medium',
  room: '',
  tenant: '',
  paymentId: '',
};

export function TenantPortalView() {
  const router = useRouter();
  const { user, userHandle, tenantProfile, logout } = useAuth();
  const createPortalTicket = useCreatePortalTicket();
  const myTicketsQuery = useMyTickets(user?.$id);
  const portalAnnouncementsQuery = usePortalAnnouncements(Boolean(user?.$id && tenantProfile));
  // Own bills for the optional "Related bill" picker only (no bills list on the portal).
  const myBillsQuery = useMyBills(Boolean(user?.$id && tenantProfile));

  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const [values, setValues] = React.useState<TicketCreateFormValues>(DEFAULT_FORM_VALUES);
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [errors, setErrors] = React.useState<
    Partial<Record<keyof TicketCreateFormValues | 'attachment', string>>
  >({});
  const [submitError, setSubmitError] = React.useState<AppErrorInfo | null>(null);
  const [uploading, setUploading] = React.useState(false);
  const [signingOut, setSigningOut] = React.useState(false);
  const [statusFilter, setStatusFilter] = React.useState<string>('all');

  const tickets = myTicketsQuery.data ?? [];
  const filteredTickets = React.useMemo(() => {
    if (statusFilter === 'all') return tickets;
    return tickets.filter((ticket) => ticket.status === statusFilter);
  }, [tickets, statusFilter]);

  const roomInfo = tenantProfile ? extractRoomLabel(tenantProfile.room) : null;
  const roomNumber = roomInfo?.number ?? tenantProfile?.roomNumberSnapshot ?? null;
  const roomId = tenantProfile ? extractRoomId(tenantProfile.room) : null;

  const [nowMs, setNowMs] = React.useState(() => Date.now());
  React.useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);

  const { pinnedBar, noticeBoard } = React.useMemo(
    () =>
      partitionPortalAnnouncements(portalAnnouncementsQuery.data ?? [], roomId, nowMs),
    [portalAnnouncementsQuery.data, roomId, nowMs]
  );

  const {
    dismissedKeys,
    ready: dismissalsReady,
    dismissItem,
    restoreItem,
  } = useDismissedAnnouncements(pinnedBar);
  const [focusRequest, setFocusRequest] = React.useState<NoticeBoardFocusRequest | null>(null);
  const [barFocusRequest, setBarFocusRequest] = React.useState<PinnedBarFocusRequest | null>(null);

  const handleViewOnBoard = React.useCallback((item: AnnouncementRow) => {
    setFocusRequest((prev) => ({ id: item.$id, nonce: (prev?.nonce ?? 0) + 1 }));
  }, []);

  const handleRestoreToBar = React.useCallback(
    (item: AnnouncementRow) => {
      restoreItem(item);
      setBarFocusRequest((prev) => ({ id: item.$id, nonce: (prev?.nonce ?? 0) + 1 }));
    },
    [restoreItem]
  );

  const isSubmitting = uploading || createPortalTicket.isPending;
  const isBillingCategory = values.category === 'billing';

  async function handleLogout() {
    setSigningOut(true);
    try {
      await logout();
      toast.success('Signed out.');
      router.replace('/login');
    } catch (error) {
      toast.error(parseAppError(error, { context: 'auth', fallback: 'Failed to sign out.' }).message);
    } finally {
      setSigningOut(false);
    }
  }

  function clearSelectedFile() {
    setSelectedFile(null);
    setErrors((prev) => ({ ...prev, attachment: undefined }));
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    if (!file) {
      clearSelectedFile();
      return;
    }
    const validationError = validateTicketAttachment(file);
    if (validationError) {
      setSelectedFile(null);
      setErrors((prev) => ({ ...prev, attachment: validationError }));
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    setSelectedFile(file);
    setErrors((prev) => ({ ...prev, attachment: undefined }));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError(null);

    if (!user?.$id || !tenantProfile) {
      setSubmitError({
        kind: 'SESSION_EXPIRED',
        title: 'Session expired',
        message: 'Resident session or profile is missing.',
        actionHint: 'Sign in again to continue.',
        isNoAccess: true,
      });
      return;
    }

    const parsed = ticketCreateSchema.safeParse({
      ...values,
      room: roomId ?? '',
      tenant: tenantProfile.$id,
    });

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

    setErrors({});

    let attachmentFileId: string | null = null;
    let optimizationSummary: string | null = null;
    if (selectedFile) {
      setUploading(true);
      try {
        const uploaded = await uploadTicketAttachment(selectedFile, user.$id, {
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
            fallback: 'Failed to upload attachment. You can remove the photo or contact your kos admin.',
          })
        );
        return;
      }
      setUploading(false);
    }

    try {
      await createPortalTicket.mutateAsync({
        category: parsed.data.category,
        title: parsed.data.title,
        description: parsed.data.description,
        priority: parsed.data.priority,
        attachmentFileId,
        paymentId: parsed.data.paymentId || null,
      });
      toast.success(
        optimizationSummary
          ? `Ticket submitted (${optimizationSummary}).`
          : 'Ticket submitted! Our team will review it shortly.'
      );
      setValues(DEFAULT_FORM_VALUES);
      clearSelectedFile();
    } catch (error) {
      if (attachmentFileId) {
        void deleteKosFile(attachmentFileId).catch(() => undefined);
      }
      setSubmitError(
        parseAppError(error, {
          context: 'ticket',
          fallback: 'Failed to submit ticket.',
        })
      );
    }
  }

  const billPicker = (
    <BillPicker
      id="portal-ticket-bill"
      bills={myBillsQuery.data ?? []}
      value={values.paymentId}
      onChange={(paymentId) => {
        setValues((prev) => ({ ...prev, paymentId }));
        if (errors.paymentId) setErrors((prev) => ({ ...prev, paymentId: undefined }));
      }}
      disabled={isSubmitting}
      isLoading={myBillsQuery.isLoading}
      error={
        myBillsQuery.isError ? 'Could not load your bills. You can still submit without one.' : null
      }
      hint={
        isBillingCategory
          ? 'Pick the bill this is about so the office can find it quickly.'
          : 'Link a bill if this is about a payment.'
      }
      emptyText="You have no bills on file yet."
      fieldError={errors.paymentId}
    />
  );

  return (
    <div className="kos-page-enter min-h-screen bg-background">
      <header className="sticky top-0 z-20 border-b border-border bg-background/90 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Building2 className="size-4" />
            </div>
            <div>
              <span className="font-serif text-base font-medium tracking-tight text-foreground">
                Kosan Desk
              </span>
              <span className="ml-2 hidden rounded-full border border-foreground bg-card px-2 py-0.5 text-xs font-medium text-foreground sm:inline-block">
                Resident Portal
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <AccountAvatar
              avatarFileId={userHandle?.avatarFileId}
              name={tenantProfile?.name ?? user?.name}
              email={user?.email}
              size="sm"
            />
            <div className="hidden text-right sm:block">
              <div className="text-xs font-medium text-foreground">
                {tenantProfile?.name || user?.name}
              </div>
              <div className="font-mono text-xs text-muted-foreground">{user?.email}</div>
            </div>
            <ResidentProfileDialog>Account</ResidentProfileDialog>
            <Button
              variant="outline"
              size="sm"
              onClick={handleLogout}
              disabled={signingOut}
            >
              <LogOut className="size-3.5" />
              {signingOut ? 'Signing out...' : 'Sign out'}
            </Button>
          </div>
        </div>
      </header>

      <PortalPinnedNoticeBar
        items={pinnedBar}
        nowMs={nowMs}
        dismissedKeys={dismissedKeys}
        dismissalsReady={dismissalsReady}
        onDismiss={dismissItem}
        onViewOnBoard={handleViewOnBoard}
        focusRequest={barFocusRequest}
      />

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6">
        <PortalNoticeBoard
          items={noticeBoard}
          nowMs={nowMs}
          dismissedKeys={dismissedKeys}
          onRestoreToBar={handleRestoreToBar}
          focusRequest={focusRequest}
        />

        {/* Room Summary */}
        <Card interactive>
          <CardContent className="flex flex-col gap-5 p-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <SketchIllustration
                name="doorway-key"
                alt="Graphite sketch of a room doorway and keys"
                size="sm"
                className="shrink-0 p-0"
              />
              <div className="flex items-start gap-3.5">
                <AccountAvatar
                  avatarFileId={userHandle?.avatarFileId}
                  name={tenantProfile?.name ?? user?.name}
                  email={user?.email}
                  size="lg"
                />
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="font-serif text-2xl font-medium tracking-tight text-foreground">
                      {roomNumber ? `Room ${roomNumber}` : 'Room Unassigned'}
                    </h1>
                    {tenantProfile ? (
                      <Badge variant={tenantProfile.status === 'active' ? 'success' : 'neutral'}>
                        {TENANT_STATUS_LABELS[tenantProfile.status]}
                      </Badge>
                    ) : null}
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Welcome back,{' '}
                    <span className="font-medium text-foreground">{tenantProfile?.name}</span>.
                    Submit maintenance issues, replacement requests, or key requests below.
                  </p>
                </div>
              </div>
            </div>

            {tenantProfile ? (
              <div className="flex flex-wrap gap-4 border-t border-border pt-3 text-xs text-muted-foreground sm:border-t-0 sm:pt-0">
                <div className="flex items-center gap-1.5">
                  <Phone className="size-3.5 text-muted-foreground" />
                  <span className="font-mono text-foreground">{tenantProfile.phone}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Calendar className="size-3.5 text-muted-foreground" />
                  <span>
                    Since {formatDate(tenantProfile.moveInDate)} · Due day{' '}
                    <span className="font-mono text-foreground">{tenantProfile.dueDay}</span>
                  </span>
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>

        <MyUserIdCard />

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
          {/* New Ticket Form */}
          <Card className="lg:col-span-2 h-fit">
            <CardHeader>
              <CardTitle className="font-serif text-lg font-medium">
                <span className="flex items-center gap-2">
                  <Plus className="size-4 text-foreground" />
                  New Ticket
                </span>
              </CardTitle>
              <CardDescription>
                Report broken items, ask for replacements, request a duplicate room key, or flag
                a problem with a bill.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <FormErrorAlert error={submitError} />

              <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1">
                  <div className="space-y-1.5">
                    <Label htmlFor="portal-ticket-category">Category *</Label>
                    <Select
                      value={values.category}
                      onValueChange={(val) =>
                        setValues((prev) => ({
                          ...prev,
                          category: val as TicketCreateFormValues['category'],
                        }))
                      }
                      disabled={isSubmitting}
                    >
                      <SelectTrigger id="portal-ticket-category">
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
                    <Label htmlFor="portal-ticket-priority">Priority *</Label>
                    <Select
                      value={values.priority}
                      onValueChange={(val) =>
                        setValues((prev) => ({
                          ...prev,
                          priority: val as TicketCreateFormValues['priority'],
                        }))
                      }
                      disabled={isSubmitting}
                    >
                      <SelectTrigger id="portal-ticket-priority">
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

                {/* Billing tickets ask for the bill first; otherwise it sits below. */}
                {isBillingCategory ? billPicker : null}

                <div className="space-y-1.5">
                  <Label htmlFor="portal-ticket-title">Title *</Label>
                  <Input
                    id="portal-ticket-title"
                    placeholder="e.g. Bathroom faucet leaking"
                    aria-invalid={Boolean(errors.title)}
                    value={values.title}
                    onChange={(e) => {
                      setValues((prev) => ({ ...prev, title: e.target.value }));
                      if (errors.title) setErrors((prev) => ({ ...prev, title: undefined }));
                    }}
                    disabled={isSubmitting}
                  />
                  {errors.title ? (
                    <p className="text-xs text-destructive">{errors.title}</p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="portal-ticket-description">Description *</Label>
                  <Textarea
                    id="portal-ticket-description"
                    rows={4}
                    placeholder="Describe the issue or request clearly..."
                    aria-invalid={Boolean(errors.description)}
                    value={values.description}
                    onChange={(e) => {
                      setValues((prev) => ({ ...prev, description: e.target.value }));
                      if (errors.description) {
                        setErrors((prev) => ({ ...prev, description: undefined }));
                      }
                    }}
                    disabled={isSubmitting}
                  />
                  {errors.description ? (
                    <p className="text-xs text-destructive">{errors.description}</p>
                  ) : null}
                </div>

                {!isBillingCategory ? billPicker : null}

                <div className="space-y-1.5">
                  <Label htmlFor="portal-ticket-file">Photo / Attachment (optional)</Label>
                  <div className="flex items-center gap-2">
                    <Input
                      ref={fileInputRef}
                      id="portal-ticket-file"
                      type="file"
                      accept={TICKET_ATTACHMENT_ACCEPT}
                      onChange={handleFileChange}
                      disabled={isSubmitting}
                      inputSize="sm"
                    />
                    {selectedFile ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        touch
                        onClick={clearSelectedFile}
                        disabled={isSubmitting}
                        aria-label="Remove attachment"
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
                      JPG, PNG, WEBP, GIF, or PDF (max 5 MB). Photos are auto-optimized to HD; only
                      you and kos admins can view it.
                    </p>
                  )}
                  {errors.attachment ? (
                    <p className="text-xs text-destructive">{errors.attachment}</p>
                  ) : null}
                </div>

                <Button type="submit" className="w-full" disabled={isSubmitting}>
                  {isSubmitting ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      {uploading ? 'Uploading photo...' : 'Submitting ticket...'}
                    </>
                  ) : (
                    'Submit ticket'
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* My Tickets List */}
          <Card className="lg:col-span-3">
            <CardHeader bordered className="flex flex-col gap-3 space-y-0 pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="font-serif text-lg font-medium">My Tickets</CardTitle>
                <CardDescription>
                  Track live status updates and admin notes for your requests.
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger size="sm" className="w-[140px]">
                    <SelectValue placeholder="All statuses" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All statuses</SelectItem>
                    {TICKET_STATUSES.map((status) => (
                      <SelectItem key={status} value={status}>
                        {TICKET_STATUS_LABELS[status]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  variant="outline"
                  size="icon-sm"
                  onClick={() => void myTicketsQuery.refetch()}
                  disabled={myTicketsQuery.isFetching}
                >
                  <RefreshCw
                    className={`size-3.5 ${myTicketsQuery.isFetching ? 'animate-spin' : ''}`}
                  />
                </Button>
              </div>
            </CardHeader>

            <CardContent className="p-4">
              {myTicketsQuery.isLoading ? (
                <div className="space-y-3">
                  <Skeleton className="h-24 w-full" />
                  <Skeleton className="h-24 w-full" />
                </div>
              ) : myTicketsQuery.isError ? (
                <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
                  <p className="text-sm font-medium text-destructive">Failed to load your tickets</p>
                  <p className="max-w-sm text-xs text-muted-foreground">
                    {parseAppError(myTicketsQuery.error, { context: 'ticket' }).message}
                  </p>
                  <Button variant="outline" size="sm" onClick={() => void myTicketsQuery.refetch()}>
                    Try again
                  </Button>
                </div>
              ) : filteredTickets.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
                  <SketchIllustration
                    name="empty-tickets"
                    alt="Graphite sketch of an open notebook, pencil, and wrench"
                    size="md"
                  />
                  <p className="font-serif text-lg font-medium text-foreground">
                    {tickets.length === 0 ? 'No tickets submitted yet' : 'No matching tickets'}
                  </p>
                  <p className="max-w-xs text-xs text-muted-foreground">
                    {tickets.length === 0
                      ? 'Use the New Ticket form to report a repair, replacement, or key request.'
                      : 'Switch the status filter to see your other tickets.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredTickets.map((ticket) => (
                    <Card
                      key={ticket.$id}
                      interactive
                    >
                      <CardContent className="space-y-3 p-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-1">
                          <Link
                            href={`/portal/tickets/${ticket.$id}`}
                            className="text-sm font-semibold text-foreground hover:underline"
                          >
                            {ticket.title}
                          </Link>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <TicketCategoryBadge category={ticket.category} />
                            <TicketPriorityBadge priority={ticket.priority} />
                            {ticket.paymentId ? (
                              <TicketBillChip period={ticket.paymentPeriodSnapshot} />
                            ) : null}
                            <span className="text-xs text-muted-foreground">
                              · {formatDateTime(ticket.$createdAt)}
                            </span>
                          </div>
                        </div>
                        <TicketStatusBadge status={ticket.status} />
                      </div>

                      <p className="text-xs leading-relaxed text-secondary-foreground whitespace-pre-wrap">
                        {ticket.description}
                      </p>

                      {ticket.attachmentFileId ? (
                        <TicketAttachmentPreview fileId={ticket.attachmentFileId} />
                      ) : null}

                      {ticket.adminNotes || ticket.resolvedAt ? (
                        <div className="rounded-lg border border-dashed border-foreground kos-hatch-subtle px-3 py-2.5 text-xs space-y-1 text-foreground">
                          <div className="flex items-center gap-1.5 font-medium text-foreground">
                            <MessageSquareText className="size-3.5" />
                            Admin Response
                          </div>
                          {ticket.adminNotes ? (
                            <p className="text-foreground whitespace-pre-wrap">
                              {ticket.adminNotes}
                            </p>
                          ) : null}
                          {ticket.resolvedAt ? (
                            <p className="text-xs text-muted-foreground">
                              Marked {TICKET_STATUS_LABELS[ticket.status].toLowerCase()} on{' '}
                              {formatDateTime(ticket.resolvedAt)}
                            </p>
                          ) : null}
                        </div>
                      ) : null}

                      <div className="flex justify-end border-t border-border pt-3">
                        <Button variant="ghost-brand" size="xs" asChild>
                          <Link href={`/portal/tickets/${ticket.$id}`}>
                            <MessageSquareText className="size-3.5" />
                            Open conversation
                            <ArrowUpRight className="size-3.5" />
                          </Link>
                        </Button>
                      </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
