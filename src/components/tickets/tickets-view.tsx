'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  createColumnHelper,
  createSortedRowModel,
  rowSortingFeature,
  sortFns,
  tableFeatures,
  useTable,
  type SortingState,
} from '@tanstack/react-table';
import {
  ArrowUpDown,
  ArrowUpRight,
  Clock3,
  FilterX,
  MessageSquare,
  Paperclip,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Trash2,
  Wrench,
} from 'lucide-react';
import { useAuth } from '@/components/providers/auth-provider';
import { useRooms } from '@/hooks/use-rooms';
import { useTenants } from '@/hooks/use-tenants';
import { useTickets } from '@/hooks/use-tickets';
import {
  extractRoomLabel,
  extractTenantData,
  getTicketLastActivity,
  isTicketWaitingOnAdmin,
  TICKET_CATEGORIES,
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  type RoomRow,
  type TenantRow,
  type TicketRow,
} from '@/lib/types';
import {
  formatDateTime,
  formatRelativeAge,
  TICKET_CATEGORY_LABELS,
  TICKET_PRIORITY_LABELS,
  TICKET_STATUS_LABELS,
} from '@/lib/format';
import { getAppwriteErrorMessage } from '@/lib/utils';
import { SketchIllustration } from '@/components/shared/sketch-illustration';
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
  TicketCategoryBadge,
  TicketPriorityBadge,
  TicketStatusBadge,
} from './ticket-badges';
import { TicketBillChip } from './ticket-bill';
import { TicketCreateDialog } from './ticket-create-dialog';
import { TicketManageDialog } from './ticket-manage-dialog';
import { DeleteTicketDialog } from './delete-ticket-dialog';

const ticketTableFeatures = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns,
});

const columnHelper = createColumnHelper<typeof ticketTableFeatures, TicketRow>();

const EMPTY_TICKETS: TicketRow[] = [];
const EMPTY_ROOMS: RoomRow[] = [];
const EMPTY_TENANTS: TenantRow[] = [];

export function TicketsView() {
  const { capabilities } = useAuth();
  const canDeleteTickets = capabilities.canDeleteTickets;
  const ticketsQuery = useTickets();
  const roomsQuery = useRooms();
  const tenantsQuery = useTenants();

  const tickets = ticketsQuery.data ?? EMPTY_TICKETS;
  const rooms = roomsQuery.data ?? EMPTY_ROOMS;
  const tenants = tenantsQuery.data ?? EMPTY_TENANTS;

  const roomsById = React.useMemo(
    () => new Map(rooms.map((room) => [room.$id, room])),
    [rooms]
  );

  const tenantsById = React.useMemo(
    () => new Map(tenants.map((tenant) => [tenant.$id, tenant])),
    [tenants]
  );

  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<string>('all');
  const [categoryFilter, setCategoryFilter] = React.useState<string>('all');
  const [priorityFilter, setPriorityFilter] = React.useState<string>('all');
  const [replyFilter, setReplyFilter] = React.useState<string>('all');
  const [triageFilter, setTriageFilter] = React.useState<string>('all');
  const [sorting, setSorting] = React.useState<SortingState>([
    { id: 'activity', desc: true },
  ]);

  const [createOpen, setCreateOpen] = React.useState(false);
  const [managingTicket, setManagingTicket] = React.useState<TicketRow | null>(null);
  const [deletingTicket, setDeletingTicket] = React.useState<TicketRow | null>(null);

  const resolveTicketRoomNumber = React.useCallback(
    (ticket: TicketRow): string | null => {
      const fromTicket = extractRoomLabel(ticket.room, roomsById);
      if (fromTicket?.number) return fromTicket.number;
      const tenantData = extractTenantData(ticket.tenant, tenantsById);
      const fromTenant = tenantData ? extractRoomLabel(tenantData.room, roomsById) : null;
      return (
        fromTenant?.number ??
        ticket.roomNumberSnapshot ??
        tenantData?.roomNumberSnapshot ??
        null
      );
    },
    [roomsById, tenantsById]
  );

  const counts = React.useMemo(
    () => ({
      all: tickets.length,
      open: tickets.filter((ticket) => ticket.status === 'open').length,
      inProgress: tickets.filter((ticket) => ticket.status === 'in_progress').length,
      waiting: tickets.filter(isTicketWaitingOnAdmin).length,
      high: tickets.filter((ticket) => ticket.priority === 'high').length,
      resolved: tickets.filter(
        (ticket) => ticket.status === 'resolved' || ticket.status === 'closed'
      ).length,
    }),
    [tickets]
  );

  const filteredTickets = React.useMemo(() => {
    const query = search.trim().toLowerCase();
    return tickets.filter((ticket) => {
      if (triageFilter === 'open' && ticket.status !== 'open') return false;
      if (triageFilter === 'in_progress' && ticket.status !== 'in_progress') return false;
      if (triageFilter === 'waiting' && !isTicketWaitingOnAdmin(ticket)) return false;
      if (triageFilter === 'high' && ticket.priority !== 'high') return false;
      if (
        triageFilter === 'resolved' &&
        ticket.status !== 'resolved' &&
        ticket.status !== 'closed'
      ) {
        return false;
      }

      if (statusFilter !== 'all' && ticket.status !== statusFilter) return false;
      if (categoryFilter !== 'all' && ticket.category !== categoryFilter) return false;
      if (priorityFilter !== 'all' && ticket.priority !== priorityFilter) return false;
      if (replyFilter === 'waiting' && !isTicketWaitingOnAdmin(ticket)) return false;
      if (replyFilter === 'tenant' && ticket.lastResponderRole !== 'tenant') return false;
      if (
        replyFilter === 'operator' &&
        ticket.lastResponderRole !== 'admin' &&
        ticket.lastResponderRole !== 'staff'
      ) {
        return false;
      }
      if (replyFilter === 'none' && ticket.lastResponderRole) return false;
      if (!query) return true;

      const roomNumber = resolveTicketRoomNumber(ticket) ?? '';
      const tenantName = extractTenantData(ticket.tenant, tenantsById)?.name ?? '';

      return (
        ticket.title.toLowerCase().includes(query) ||
        ticket.description.toLowerCase().includes(query) ||
        (ticket.adminNotes ?? '').toLowerCase().includes(query) ||
        roomNumber.toLowerCase().includes(query) ||
        tenantName.toLowerCase().includes(query)
      );
    });
  }, [
    tickets,
    statusFilter,
    categoryFilter,
    priorityFilter,
    replyFilter,
    triageFilter,
    search,
    resolveTicketRoomNumber,
    tenantsById,
  ]);

  const columns = React.useMemo(
    () =>
      columnHelper.columns([
        columnHelper.accessor('title', {
          header: 'Ticket',
          cell: (info) => {
            const row = info.row.original;
            return (
              <div className="min-w-0 max-w-xs space-y-0.5">
                <div className="flex items-center gap-1.5">
                  <Link
                    href={`/tickets/${row.$id}`}
                    className="truncate font-medium text-foreground hover:underline"
                  >
                    {row.title}
                  </Link>
                  {row.attachmentFileId ? (
                    <Paperclip
                      className="size-3.5 shrink-0 text-foreground"
                      aria-label="Has attachment"
                    />
                  ) : null}
                </div>
                <p className="line-clamp-1 text-xs text-muted-foreground">{row.description}</p>
              </div>
            );
          },
        }),
        columnHelper.accessor(
          (row) => resolveTicketRoomNumber(row) ?? '',
          {
            id: 'room',
            header: 'Room & Resident',
            cell: (info) => {
              const row = info.row.original;
              const roomNumber = resolveTicketRoomNumber(row);
              const tenantData = extractTenantData(row.tenant, tenantsById);
              return (
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5">
                    {roomNumber ? (
                      <span className="inline-flex min-w-8 justify-center rounded-md border border-border bg-card px-1.5 py-0.5 font-mono text-xs font-semibold text-foreground">
                        {roomNumber}
                      </span>
                    ) : (
                      <span className="text-xs text-muted-foreground">No room</span>
                    )}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {tenantData?.name ?? 'Staff / General'}
                  </div>
                </div>
              );
            },
          }
        ),
        columnHelper.accessor('category', {
          header: 'Category',
          cell: (info) => {
            const row = info.row.original;
            return (
              <div className="flex flex-col items-start gap-1">
                <TicketCategoryBadge category={info.getValue()} />
                {row.paymentId ? <TicketBillChip period={row.paymentPeriodSnapshot} /> : null}
              </div>
            );
          },
        }),
        columnHelper.accessor('priority', {
          header: 'Priority',
          cell: (info) => <TicketPriorityBadge priority={info.getValue()} />,
        }),
        columnHelper.accessor('status', {
          header: 'Status',
          cell: (info) => {
            const row = info.row.original;
            return (
              <div className="flex flex-col items-start gap-1">
                <TicketStatusBadge status={info.getValue()} />
                {isTicketWaitingOnAdmin(row) ? (
                  <span className="flex items-center gap-1 text-xs font-medium text-foreground">
                    <MessageSquare className="size-3" />
                    Waiting on us
                  </span>
                ) : null}
              </div>
            );
          },
        }),
        columnHelper.accessor((row) => getTicketLastActivity(row) ?? '', {
          id: 'activity',
          header: 'Last activity',
          cell: (info) => {
            const activity = getTicketLastActivity(info.row.original);
            return (
              <div className="space-y-0.5">
                <span className="block text-xs tabular-nums text-muted-foreground">
                  {formatDateTime(activity)}
                </span>
                <span className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Clock3 className="size-3" />
                  {formatRelativeAge(activity)}
                </span>
              </div>
            );
          },
        }),
        columnHelper.display({
          id: 'actions',
          header: () => <span className="sr-only">Actions</span>,
          cell: (info) => {
            const row = info.row.original;
            return (
              <div className="flex items-center justify-end gap-1">
                <Button variant="ghost-brand" size="xs" asChild>
                  <Link
                    href={`/tickets/${row.$id}`}
                    aria-label={`Open ${row.title}`}
                  >
                    <ArrowUpRight className="size-3.5" />
                    <span className="sr-only sm:not-sr-only">Open</span>
                  </Link>
                </Button>
                <Button
                  variant="ghost-muted"
                  size="xs"
                  onClick={() => setManagingTicket(row)}
                >
                  <SlidersHorizontal className="size-3.5" />
                  <span className="sr-only sm:not-sr-only">Manage</span>
                </Button>
                {canDeleteTickets ? (
                  <Button
                    variant="ghost-destructive"
                    size="icon-sm"
                    onClick={() => setDeletingTicket(row)}
                  >
                    <Trash2 className="size-3.5" />
                    <span className="sr-only">Delete</span>
                  </Button>
                ) : null}
              </div>
            );
          },
        }),
      ]),
    [canDeleteTickets, resolveTicketRoomNumber, tenantsById]
  );

  const table = useTable({
    features: ticketTableFeatures,
    columns,
    data: filteredTickets,
    state: { sorting },
    onSortingChange: setSorting,
  });

  const triageChips = [
    { id: 'all', label: 'All', count: counts.all },
    { id: 'open', label: 'Open', count: counts.open },
    { id: 'in_progress', label: 'In Progress', count: counts.inProgress },
    { id: 'waiting', label: 'Waiting on Admin', count: counts.waiting },
    { id: 'high', label: 'High Priority', count: counts.high },
    { id: 'resolved', label: 'Resolved', count: counts.resolved },
  ] as const;

  const hasFilters =
    search.trim() !== '' ||
    statusFilter !== 'all' ||
    categoryFilter !== 'all' ||
    priorityFilter !== 'all' ||
    replyFilter !== 'all' ||
    triageFilter !== 'all';

  function clearFilters() {
    setSearch('');
    setStatusFilter('all');
    setCategoryFilter('all');
    setPriorityFilter('all');
    setReplyFilter('all');
    setTriageFilter('all');
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-serif text-3xl font-medium tracking-tight text-foreground">Tickets</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage broken item repairs, replacement requests, and duplicate room key requests.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              void ticketsQuery.refetch();
              void roomsQuery.refetch();
              void tenantsQuery.refetch();
            }}
            disabled={ticketsQuery.isFetching}
          >
            <RefreshCw className={`size-3.5 ${ticketsQuery.isFetching ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="size-4" />
            New ticket
          </Button>
        </div>
      </div>

      {/* Triage summary + quick filters */}
      <div className="kos-item-enter space-y-3">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-lg border border-border bg-card px-4 py-3 kos-paper-shadow">
            <div className="text-xs text-muted-foreground">Total tickets</div>
            <div className="mt-1 text-xl font-semibold tabular-nums text-foreground">{counts.all}</div>
          </div>
          <div className="rounded-lg border border-border bg-card px-4 py-3 kos-paper-shadow">
            <div className="text-xs text-muted-foreground">Open</div>
            <div className="mt-1 text-xl font-semibold tabular-nums text-foreground">
              {counts.open}
            </div>
          </div>
          <div className="rounded-lg border border-border bg-card px-4 py-3 kos-paper-shadow">
            <div className="text-xs text-muted-foreground">In progress</div>
            <div className="mt-1 text-xl font-semibold tabular-nums text-foreground">
              {counts.inProgress}
            </div>
          </div>
          <Callout variant="warning" size="tile" raised>
            <div className="text-xs">Waiting on admin</div>
            <div className="mt-1 text-xl font-semibold tabular-nums">{counts.waiting}</div>
          </Callout>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Triage
          </span>
          {triageChips.map((chip) => (
            <Button
              key={chip.id}
              type="button"
              size="xs"
              variant={triageFilter === chip.id ? 'default' : 'outline'}
              onClick={() => setTriageFilter(chip.id)}
            >
              {chip.label}
              <span className="font-mono">{chip.count}</span>
            </Button>
          ))}
        </div>
      </div>

      {/* Filters + Table */}
      <Card>
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search title, description, room, resident, or notes..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              leadingIcon
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-[150px]">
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

            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger className="w-[175px]">
                <SelectValue placeholder="All categories" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All categories</SelectItem>
                {TICKET_CATEGORIES.map((category) => (
                  <SelectItem key={category} value={category}>
                    {TICKET_CATEGORY_LABELS[category]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={priorityFilter} onValueChange={setPriorityFilter}>
              <SelectTrigger className="w-[140px]">
                <SelectValue placeholder="All priorities" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All priorities</SelectItem>
                {TICKET_PRIORITIES.map((priority) => (
                  <SelectItem key={priority} value={priority}>
                    {TICKET_PRIORITY_LABELS[priority]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={replyFilter} onValueChange={setReplyFilter}>
              <SelectTrigger className="w-[165px]">
                <SelectValue placeholder="All replies" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All reply states</SelectItem>
                <SelectItem value="waiting">Waiting on admin</SelectItem>
                <SelectItem value="tenant">Last reply: resident</SelectItem>
                <SelectItem value="operator">Last reply: admin/staff</SelectItem>
                <SelectItem value="none">No replies yet</SelectItem>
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
          {ticketsQuery.isLoading ? (
            <div className="space-y-3 p-5">
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : ticketsQuery.isError ? (
            <div className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
              <p className="text-sm font-medium text-destructive">Failed to load tickets</p>
              <p className="max-w-md text-xs text-muted-foreground">
                {getAppwriteErrorMessage(ticketsQuery.error)}
              </p>
              <Button variant="outline" size="sm" onClick={() => void ticketsQuery.refetch()}>
                Try again
              </Button>
            </div>
          ) : table.getRowModel().rows.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
              <SketchIllustration
                name="empty-tickets"
                alt="Graphite sketch of an open notebook, pencil, and wrench"
                size="md"
              />
              <p className="font-serif text-lg font-medium text-foreground">
                {tickets.length === 0 ? 'No tickets yet' : 'No matching tickets'}
              </p>
              <p className="max-w-sm text-xs text-muted-foreground">
                {tickets.length === 0
                  ? 'Resident maintenance reports and admin-logged tickets will appear here.'
                  : 'Try clearing your search term or switching filters.'}
              </p>
              {tickets.length === 0 ? (
                <Button size="sm" className="mt-2" onClick={() => setCreateOpen(true)}>
                  <Plus className="size-4" />
                  Log first ticket
                </Button>
              ) : null}
            </div>
          ) : (
            <Table>
              <TableHeader>
                {table.getHeaderGroups().map((headerGroup) => (
                  <TableRow key={headerGroup.id} interactive={false}>
                    {headerGroup.headers.map((header) => {
                      const canSort = header.column.getCanSort();
                      return (
                        <TableHead key={header.id}>
                          {header.isPlaceholder ? null : canSort ? (
                            <button
                              type="button"
                              onClick={header.column.getToggleSortingHandler()}
                              className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground transition-colors hover:text-foreground cursor-pointer"
                            >
                              <table.FlexRender header={header} />
                              <ArrowUpDown className="size-3 opacity-60" />
                            </button>
                          ) : (
                            <table.FlexRender header={header} />
                          )}
                        </TableHead>
                      );
                    })}
                  </TableRow>
                ))}
              </TableHeader>
              <TableBody>
                {table.getRowModel().rows.map((row) => (
                  <TableRow key={row.id}>
                    {row.getAllCells().map((cell) => (
                      <TableCell key={cell.id}>
                        <table.FlexRender cell={cell} />
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <TicketCreateDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        rooms={rooms}
        tenants={tenants}
      />

      <TicketManageDialog
        ticket={managingTicket}
        onOpenChange={(open) => {
          if (!open) setManagingTicket(null);
        }}
        roomsById={roomsById}
        tenantsById={tenantsById}
      />

      <DeleteTicketDialog
        ticket={deletingTicket}
        onOpenChange={(open) => {
          if (!open) setDeletingTicket(null);
        }}
      />
    </div>
  );
}
