'use client';

import * as React from 'react';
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
  DoorOpen,
  PackagePlus,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { useAuth } from '@/components/providers/auth-provider';
import { useRooms } from '@/hooks/use-rooms';
import { useAddons } from '@/hooks/use-addons';
import { useRoomAddons } from '@/hooks/use-room-addons';
import {
  computeRoomMonthlyPricing,
  groupRoomAddonsByRoomId,
  type RoomMonthlyPricing,
} from '@/lib/pricing';
import {
  ROOM_STATUSES,
  ROOM_TYPES,
  type AddonRow,
  type RoomAddonRow,
  type RoomRow,
  type RoomStatus,
} from '@/lib/types';
import { formatIDR, ROOM_STATUS_LABELS, ROOM_TYPE_LABELS } from '@/lib/format';
import { getAppwriteErrorMessage } from '@/lib/utils';
import { SketchIllustration } from '@/components/shared/sketch-illustration';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
import { RoomFormDialog } from './room-form-dialog';
import { DeleteRoomDialog } from './delete-room-dialog';
import { RoomAddonsDialog } from './room-addons-dialog';

const roomTableFeatures = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns,
});

const columnHelper = createColumnHelper<typeof roomTableFeatures, RoomRow>();

const EMPTY_ROOMS: RoomRow[] = [];
const EMPTY_ADDONS: AddonRow[] = [];
const EMPTY_ROOM_ADDONS: RoomAddonRow[] = [];

function statusBadgeVariant(status: RoomStatus): 'success' | 'neutral' | 'warning' {
  switch (status) {
    case 'occupied':
      return 'success';
    case 'maintenance':
      return 'warning';
    case 'empty':
      return 'neutral';
  }
}

export function RoomsView() {
  const { capabilities } = useAuth();
  const canManageRooms = capabilities.canManageRooms;
  const { data, isLoading, isError, error, refetch, isFetching } = useRooms();
  const addonsQuery = useAddons();
  const roomAddonsQuery = useRoomAddons();

  const rooms = data ?? EMPTY_ROOMS;
  const addons = addonsQuery.data ?? EMPTY_ADDONS;
  const roomAddons = roomAddonsQuery.data ?? EMPTY_ROOM_ADDONS;

  const addonsById = React.useMemo(
    () => new Map(addons.map((addon) => [addon.$id, addon])),
    [addons]
  );

  const roomAddonsByRoomId = React.useMemo(
    () => groupRoomAddonsByRoomId(roomAddons),
    [roomAddons]
  );

  const pricingByRoomId = React.useMemo(() => {
    const map = new Map<string, RoomMonthlyPricing>();
    for (const room of rooms) {
      map.set(
        room.$id,
        computeRoomMonthlyPricing(
          room,
          roomAddonsByRoomId.get(room.$id) ?? EMPTY_ROOM_ADDONS,
          addonsById
        )
      );
    }
    return map;
  }, [rooms, roomAddonsByRoomId, addonsById]);

  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<string>('all');
  const [typeFilter, setTypeFilter] = React.useState<string>('all');
  const [sorting, setSorting] = React.useState<SortingState>([{ id: 'number', desc: false }]);

  const [formOpen, setFormOpen] = React.useState(false);
  const [editingRoom, setEditingRoom] = React.useState<RoomRow | null>(null);
  const [deletingRoom, setDeletingRoom] = React.useState<RoomRow | null>(null);
  const [managingAddonsRoomId, setManagingAddonsRoomId] = React.useState<string | null>(null);

  const managingAddonsRoom = React.useMemo(
    () => (managingAddonsRoomId ? rooms.find((r) => r.$id === managingAddonsRoomId) ?? null : null),
    [rooms, managingAddonsRoomId]
  );

  const filteredRooms = React.useMemo(() => {
    const query = search.trim().toLowerCase();
    return rooms.filter((room) => {
      if (statusFilter !== 'all' && room.status !== statusFilter) return false;
      if (typeFilter !== 'all' && room.type !== typeFilter) return false;
      if (!query) return true;
      const pricing = pricingByRoomId.get(room.$id);
      const addonMatches =
        pricing?.allAddons.some((item) => item.name.toLowerCase().includes(query)) ?? false;
      return (
        room.number.toLowerCase().includes(query) ||
        (room.facilities ?? '').toLowerCase().includes(query) ||
        (room.note ?? '').toLowerCase().includes(query) ||
        addonMatches
      );
    });
  }, [rooms, pricingByRoomId, search, statusFilter, typeFilter]);

  const columns = React.useMemo(
    () =>
      columnHelper.columns([
        columnHelper.accessor('number', {
          header: 'Room',
          cell: (info) => (
            <div className="flex items-center gap-2">
              <span className="inline-flex min-w-10 justify-center rounded-md border border-border bg-card px-2 py-0.5 font-mono text-xs font-semibold text-foreground">
                {info.getValue()}
              </span>
            </div>
          ),
        }),
        columnHelper.accessor('floor', {
          header: 'Floor',
          cell: (info) => {
            const val = info.getValue();
            return (
              <span className="tabular-nums text-muted-foreground">
                {val != null ? `Floor ${val}` : '—'}
              </span>
            );
          },
        }),
        columnHelper.accessor('type', {
          header: 'Type',
          cell: (info) => (
            <span className="text-foreground">{ROOM_TYPE_LABELS[info.getValue()]}</span>
          ),
        }),
        columnHelper.accessor(
          (row) => pricingByRoomId.get(row.$id)?.totalMonthlyPrice ?? row.pricePerMonth,
          {
            id: 'pricePerMonth',
            header: 'Monthly Rent',
            cell: (info) => {
              const row = info.row.original;
              const pricing = pricingByRoomId.get(row.$id);
              const total = pricing?.totalMonthlyPrice ?? row.pricePerMonth;
              const addonsTotal = pricing?.addonsTotal ?? 0;

              return (
                <div className="space-y-0.5">
                  <div className="font-mono text-xs font-semibold tabular-nums text-foreground">
                    {formatIDR(total)}
                  </div>
                  <div className="font-mono text-xs tabular-nums text-muted-foreground">
                    {addonsTotal > 0
                      ? `Base ${formatIDR(row.pricePerMonth)} + ${formatIDR(addonsTotal)}`
                      : 'Base rate'}
                  </div>
                </div>
              );
            },
          }
        ),
        columnHelper.display({
          id: 'addons',
          header: 'Active Add-ons',
          cell: (info) => {
            const row = info.row.original;
            const pricing = pricingByRoomId.get(row.$id);
            const activeAddons = pricing?.activeAddons ?? [];
            const pausedCount = (pricing?.allAddons.length ?? 0) - activeAddons.length;

            if (activeAddons.length === 0 && pausedCount === 0) {
              return (
                <button
                  type="button"
                  onClick={() => setManagingAddonsRoomId(row.$id)}
                  className="text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline cursor-pointer"
                >
                  + Assign
                </button>
              );
            }

            return (
              <div className="flex max-w-[220px] flex-wrap items-center gap-1">
                {activeAddons.map((item) => (
                  <Badge key={item.assignment.$id} variant="outline" size="xs">
                    {item.name}
                    {item.isCustomPrice ? ' *' : ''}
                  </Badge>
                ))}
                {pausedCount > 0 ? (
                  <span className="text-xs text-muted-foreground">+{pausedCount} paused</span>
                ) : null}
              </div>
            );
          },
        }),
        columnHelper.accessor('status', {
          header: 'Status',
          cell: (info) => {
            const status = info.getValue();
            return (
              <Badge variant={statusBadgeVariant(status)}>
                <span
                  className={
                    status === 'empty'
                      ? 'size-1.5 rounded-full bg-muted-foreground'
                      : 'size-1.5 rounded-full bg-foreground'
                  }
                />
                {ROOM_STATUS_LABELS[status]}
              </Badge>
            );
          },
        }),
        columnHelper.accessor('facilities', {
          header: 'Facilities & Note',
          enableSorting: false,
          cell: (info) => {
            const row = info.row.original;
            return (
              <div className="max-w-xs space-y-0.5">
                <div className="truncate text-xs text-foreground">
                  {row.facilities || <span className="text-muted-foreground">—</span>}
                </div>
                {row.note ? (
                  <div className="truncate text-xs text-muted-foreground">{row.note}</div>
                ) : null}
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
                {canManageRooms ? (
                  <Button
                    variant="ghost-brand"
                    size="xs"
                    onClick={() => setManagingAddonsRoomId(row.$id)}
                  >
                    <PackagePlus className="size-3.5" />
                    <span className="sr-only sm:not-sr-only">Add-ons</span>
                  </Button>
                ) : null}
                <Button
                  variant="ghost-muted"
                  size="xs"
                  onClick={() => {
                    setEditingRoom(row);
                    setFormOpen(true);
                  }}
                >
                  <Pencil className="size-3.5" />
                  <span className="sr-only sm:not-sr-only">
                    {canManageRooms ? 'Edit' : 'Status'}
                  </span>
                </Button>
                {canManageRooms ? (
                  <Button
                    variant="ghost-destructive"
                    size="icon-sm"
                    onClick={() => setDeletingRoom(row)}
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
    [canManageRooms, pricingByRoomId]
  );

  const table = useTable({
    features: roomTableFeatures,
    columns,
    data: filteredRooms,
    state: { sorting },
    onSortingChange: setSorting,
  });

  const occupiedCount = rooms.filter((r) => r.status === 'occupied').length;
  const emptyCount = rooms.filter((r) => r.status === 'empty').length;
  const maintenanceCount = rooms.filter((r) => r.status === 'maintenance').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-serif text-3xl font-medium tracking-tight text-foreground">Rooms</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage room inventory, monthly rent rates, and availability across floors.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              void refetch();
              void addonsQuery.refetch();
              void roomAddonsQuery.refetch();
            }}
            disabled={isFetching || addonsQuery.isFetching || roomAddonsQuery.isFetching}
          >
            <RefreshCw
              className={`size-3.5 ${isFetching || addonsQuery.isFetching || roomAddonsQuery.isFetching ? 'animate-spin' : ''}`}
            />
            Refresh
          </Button>
          {canManageRooms ? (
            <Button
              size="sm"
              onClick={() => {
                setEditingRoom(null);
                setFormOpen(true);
              }}
            >
              <Plus className="size-4" />
              Add room
            </Button>
          ) : null}
        </div>
      </div>

      {/* Compact summary strip */}
      <div className="kos-item-enter grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-border bg-card px-4 py-3 kos-paper-shadow">
          <div className="text-xs text-muted-foreground">Total rooms</div>
          <div className="mt-1 text-xl font-semibold tabular-nums text-foreground">
            {rooms.length}
          </div>
        </div>
        <div className="rounded-lg border border-border bg-card px-4 py-3 kos-paper-shadow">
          <div className="text-xs text-muted-foreground">Occupied</div>
          <div className="mt-1 text-xl font-semibold tabular-nums text-foreground">
            {occupiedCount}
          </div>
        </div>
        <div className="rounded-lg border border-border bg-card px-4 py-3 kos-paper-shadow">
          <div className="text-xs text-muted-foreground">Vacant</div>
          <div className="mt-1 text-xl font-semibold tabular-nums text-muted-foreground">
            {emptyCount}
          </div>
        </div>
        <div className="rounded-lg border border-dashed border-foreground kos-hatch-subtle px-4 py-3 kos-paper-shadow">
          <div className="text-xs text-muted-foreground">Maintenance</div>
          <div className="mt-1 text-xl font-semibold tabular-nums text-foreground">
            {maintenanceCount}
          </div>
        </div>
      </div>

      {/* Filters + Table */}
      <Card>
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search room number or facilities..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              leadingIcon
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-[140px]">
                <SelectValue placeholder="All statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                {ROOM_STATUSES.map((status) => (
                  <SelectItem key={status} value={status}>
                    {ROOM_STATUS_LABELS[status]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={typeFilter} onValueChange={setTypeFilter}>
              <SelectTrigger className="w-[140px]">
                <SelectValue placeholder="All types" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All types</SelectItem>
                {ROOM_TYPES.map((type) => (
                  <SelectItem key={type} value={type}>
                    {ROOM_TYPE_LABELS[type]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <CardContent className="p-0">
          {isLoading ? (
            <div className="space-y-3 p-5">
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : isError ? (
            <div className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
              <p className="text-sm font-medium text-destructive">Failed to load rooms</p>
              <p className="max-w-md text-xs text-muted-foreground">
                {getAppwriteErrorMessage(error)}
              </p>
              <Button variant="outline" size="sm" onClick={() => void refetch()}>
                Try again
              </Button>
            </div>
          ) : table.getRowModel().rows.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
              <SketchIllustration
                name="empty-rooms"
                alt="Graphite sketch of folded linens, teacup, and room key"
                size="md"
              />
              <p className="font-serif text-lg font-medium text-foreground">
                {rooms.length === 0 ? 'No rooms yet' : 'No matching rooms'}
              </p>
              <p className="max-w-sm text-xs text-muted-foreground">
                {rooms.length === 0
                  ? 'Add your first boarding-house room to start tracking occupancy and pricing.'
                  : 'Try adjusting your search query or status/type filters.'}
              </p>
              {rooms.length === 0 && canManageRooms ? (
                <Button
                  size="sm"
                  className="mt-2"
                  onClick={() => {
                    setEditingRoom(null);
                    setFormOpen(true);
                  }}
                >
                  <Plus className="size-4" />
                  Add room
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

      <RoomFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        room={editingRoom}
        operationalOnly={!canManageRooms}
      />
      <DeleteRoomDialog
        room={deletingRoom}
        onOpenChange={(open) => {
          if (!open) setDeletingRoom(null);
        }}
      />
      <RoomAddonsDialog
        room={managingAddonsRoom}
        open={Boolean(managingAddonsRoom)}
        onOpenChange={(open) => {
          if (!open) setManagingAddonsRoomId(null);
        }}
        addons={addons}
        addonsById={addonsById}
        roomAddonsForRoom={
          managingAddonsRoom
            ? (roomAddonsByRoomId.get(managingAddonsRoom.$id) ?? EMPTY_ROOM_ADDONS)
            : EMPTY_ROOM_ADDONS
        }
      />
    </div>
  );
}
