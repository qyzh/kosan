'use client';

import * as React from 'react';
import {
  FilterX,
  Megaphone,
  Pencil,
  Pin,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { useAuth } from '@/components/providers/auth-provider';
import { useAnnouncements } from '@/hooks/use-announcements';
import { useRooms } from '@/hooks/use-rooms';
import {
  canModifyAnnouncement,
  getAnnouncementDerivedState,
  sortAnnouncementsForDashboard,
} from '@/lib/announcements';
import { parseAppError } from '@/lib/errors';
import {
  ANNOUNCEMENT_CATEGORY_LABELS,
  formatAnnouncementWindow,
  formatRelativeAge,
} from '@/lib/format';
import {
  ANNOUNCEMENT_CATEGORIES,
  type AnnouncementDerivedState,
  type AnnouncementRow,
  type RoomRow,
} from '@/lib/types';
import { SketchIllustration } from '@/components/shared/sketch-illustration';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  AnnouncementCategoryBadge,
  AnnouncementServiceBadge,
  AnnouncementStateBadge,
} from './announcement-badges';
import {
  AnnouncementComposerDialog,
  type ComposerMode,
} from './announcement-composer-dialog';
import { DeleteAnnouncementDialog } from './delete-announcement-dialog';

const EMPTY_ANNOUNCEMENTS: AnnouncementRow[] = [];
const EMPTY_ROOMS: RoomRow[] = [];

type StatusFilterValue = 'all' | AnnouncementDerivedState;

export function AnnouncementsView() {
  const { user, role } = useAuth();
  const announcementsQuery = useAnnouncements();
  const roomsQuery = useRooms();

  const announcements = React.useMemo(
    () => sortAnnouncementsForDashboard(announcementsQuery.data ?? EMPTY_ANNOUNCEMENTS),
    [announcementsQuery.data]
  );
  const rooms = roomsQuery.data ?? EMPTY_ROOMS;

  const roomsById = React.useMemo(
    () => new Map(rooms.map((room) => [room.$id, room])),
    [rooms]
  );

  const [statusFilter, setStatusFilter] = React.useState<StatusFilterValue>('all');
  const [categoryFilter, setCategoryFilter] = React.useState<string>('all');
  const [search, setSearch] = React.useState('');

  const [composerOpen, setComposerOpen] = React.useState(false);
  const [composerMode, setComposerMode] = React.useState<ComposerMode>('create');
  const [activeAnnouncement, setActiveAnnouncement] = React.useState<AnnouncementRow | null>(null);
  const [deletingAnnouncement, setDeletingAnnouncement] = React.useState<AnnouncementRow | null>(
    null
  );

  const [nowMs, setNowMs] = React.useState(() => Date.now());
  React.useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);

  const counts = React.useMemo(() => {
    const next = {
      all: announcements.length,
      live: 0,
      scheduled: 0,
      draft: 0,
      expired: 0,
      archived: 0,
    };
    for (const item of announcements) {
      next[getAnnouncementDerivedState(item, nowMs)] += 1;
    }
    return next;
  }, [announcements, nowMs]);

  const filteredAnnouncements = React.useMemo(() => {
    const query = search.trim().toLowerCase();
    return announcements.filter((item) => {
      const derived = getAnnouncementDerivedState(item, nowMs);
      if (statusFilter !== 'all' && derived !== statusFilter) return false;
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (!query) return true;
      return (
        item.title.toLowerCase().includes(query) ||
        item.body.toLowerCase().includes(query) ||
        item.createdByName.toLowerCase().includes(query)
      );
    });
  }, [announcements, statusFilter, categoryFilter, search, nowMs]);

  function openComposer(mode: ComposerMode, item: AnnouncementRow | null = null) {
    setComposerMode(mode);
    setActiveAnnouncement(item);
    setComposerOpen(true);
  }

  function formatAudienceLabel(item: AnnouncementRow): string {
    if (item.audience === 'all') return 'All residents';
    const ids = item.roomIds ?? [];
    if (ids.length === 0) return 'Selected rooms';
    const labels = ids
      .map((id) => roomsById.get(id)?.number ?? id)
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    return `Selected (${labels.join(', ')})`;
  }

  const filterPills: Array<{ id: StatusFilterValue; label: string; count: number }> = [
    { id: 'all', label: 'All', count: counts.all },
    { id: 'live', label: 'Live', count: counts.live },
    { id: 'scheduled', label: 'Scheduled', count: counts.scheduled },
    { id: 'draft', label: 'Draft', count: counts.draft },
    { id: 'expired', label: 'Expired', count: counts.expired },
  ];
  if (counts.archived > 0 || statusFilter === 'archived') {
    filterPills.push({ id: 'archived', label: 'Archived', count: counts.archived });
  }

  const hasFilters = statusFilter !== 'all' || categoryFilter !== 'all' || search.trim() !== '';

  function clearFilters() {
    setStatusFilter('all');
    setCategoryFilter('all');
    setSearch('');
  }

  const loadError = announcementsQuery.isError
    ? parseAppError(announcementsQuery.error, {
        context: 'announcement',
        fallback: 'Failed to load announcements.',
      })
    : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-serif text-3xl font-medium tracking-tight text-foreground">
            Announcements
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Schedule, pin, and target notices for residents on /portal.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setNowMs(Date.now());
              void announcementsQuery.refetch();
              void roomsQuery.refetch();
            }}
            disabled={announcementsQuery.isFetching}
          >
            <RefreshCw
              className={`size-3.5 ${announcementsQuery.isFetching ? 'animate-spin' : ''}`}
            />
            Refresh
          </Button>
          <Button size="sm" onClick={() => openComposer('create')}>
            <Plus className="size-4" />
            New announcement
          </Button>
        </div>
      </div>

      {/* Status chips */}
      <div className="flex flex-wrap items-center gap-2">
        {filterPills.map((pill) => (
          <Button
            key={pill.id}
            type="button"
            size="xs"
            variant={statusFilter === pill.id ? 'default' : 'outline'}
            onClick={() => setStatusFilter(pill.id)}
          >
            {pill.label}
            <span className="font-mono">{pill.count}</span>
          </Button>
        ))}
      </div>

      <Card>
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search title, message, or author..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              leadingIcon
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger className="w-[165px]">
                <SelectValue placeholder="All categories" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All categories</SelectItem>
                {ANNOUNCEMENT_CATEGORIES.map((category) => (
                  <SelectItem key={category} value={category}>
                    {ANNOUNCEMENT_CATEGORY_LABELS[category]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {hasFilters ? (
              <Button type="button" variant="ghost-muted" size="xs" onClick={clearFilters}>
                <FilterX className="size-3.5" />
                Clear
              </Button>
            ) : null}
          </div>
        </div>

        <CardContent className="p-0">
          {announcementsQuery.isLoading ? (
            <div className="space-y-3 p-5">
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : loadError ? (
            <div className="p-6">
              <Callout variant="warning" layout="stack" size="lg">
                <div className="font-medium">{loadError.title}</div>
                <p>{loadError.message}</p>
                {loadError.actionHint ? <p>{loadError.actionHint}</p> : null}
                <div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void announcementsQuery.refetch()}
                  >
                    Try again
                  </Button>
                </div>
              </Callout>
            </div>
          ) : filteredAnnouncements.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
              <SketchIllustration
                name="empty-tickets"
                alt="Graphite sketch of an open notebook and pencil"
                size="md"
              />
              <p className="font-serif text-lg font-medium text-foreground">
                {announcements.length === 0
                  ? 'No announcements yet'
                  : 'No matching announcements'}
              </p>
              <p className="max-w-sm text-xs text-muted-foreground">
                {announcements.length === 0
                  ? 'Post a maintenance schedule, utility alert, or house notice for residents.'
                  : 'Try clearing your search or switching status filters.'}
              </p>
              {announcements.length === 0 ? (
                <Button size="sm" className="mt-2" onClick={() => openComposer('create')}>
                  <Megaphone className="size-4" />
                  Create first announcement
                </Button>
              ) : null}
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow interactive={false}>
                  <TableHead>Title</TableHead>
                  <TableHead>Category / Service</TableHead>
                  <TableHead>Audience</TableHead>
                  <TableHead>Active Window</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Author</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredAnnouncements.map((item) => {
                  const derived = getAnnouncementDerivedState(item, nowMs);
                  const canModify = canModifyAnnouncement(role, user?.$id, item.createdBy);
                  const isExpiredOrArchived = derived === 'expired' || derived === 'archived';

                  return (
                    <TableRow key={item.$id}>
                      <TableCell className="max-w-xs">
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-medium text-foreground">{item.title}</span>
                            {item.pinned ? (
                              <Badge variant="brand" size="xs">
                                <Pin />
                                Pinned
                              </Badge>
                            ) : null}
                          </div>
                          <p className="line-clamp-1 text-xs text-muted-foreground">{item.body}</p>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <AnnouncementCategoryBadge category={item.category} />
                          {item.service ? (
                            <AnnouncementServiceBadge service={item.service} />
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell>
                        <span className="text-xs text-foreground">
                          {formatAudienceLabel(item)}
                        </span>
                      </TableCell>
                      <TableCell>
                        <div className="font-mono text-xs text-neutral-foreground">
                          {derived === 'draft' && !item.endsAt
                            ? 'Not scheduled'
                            : formatAnnouncementWindow(item.startsAt, item.endsAt)}
                        </div>
                      </TableCell>
                      <TableCell>
                        <AnnouncementStateBadge state={derived} />
                      </TableCell>
                      <TableCell>
                        <div className="text-xs text-foreground">
                          {item.createdByName}
                          {item.createdBy === user?.$id ? (
                            <span className="ml-1 text-muted-foreground">(You)</span>
                          ) : null}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {formatRelativeAge(item.$createdAt, nowMs)}
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        {canModify ? (
                          <div className="flex items-center justify-end gap-1">
                            {isExpiredOrArchived ? (
                              <Button
                                type="button"
                                variant="outline"
                                size="xs"
                                onClick={() => openComposer('reuse', item)}
                              >
                                <RotateCcw className="size-3" />
                                Reuse
                              </Button>
                            ) : (
                              <Button
                                type="button"
                                variant="outline"
                                size="xs"
                                onClick={() => openComposer('edit', item)}
                              >
                                <Pencil className="size-3" />
                                Edit
                              </Button>
                            )}
                            <Button
                              type="button"
                              variant="ghost-destructive"
                              size="icon-sm"
                              touch
                              aria-label={`Delete ${item.title}`}
                              onClick={() => setDeletingAnnouncement(item)}
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </div>
                        ) : (
                          <Badge variant="neutral" size="xs">
                            Read-only
                          </Badge>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <AnnouncementComposerDialog
        open={composerOpen}
        mode={composerMode}
        announcement={activeAnnouncement}
        rooms={rooms}
        onOpenChange={setComposerOpen}
      />

      <DeleteAnnouncementDialog
        announcement={deletingAnnouncement}
        onOpenChange={(open) => {
          if (!open) setDeletingAnnouncement(null);
        }}
      />
    </div>
  );
}
