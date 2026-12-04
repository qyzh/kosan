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
  Loader2,
  PackagePlus,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/components/providers/auth-provider';
import { useAddons, useUpdateAddon } from '@/hooks/use-addons';
import { useRoomAddons } from '@/hooks/use-room-addons';
import { useRooms } from '@/hooks/use-rooms';
import {
  extractAddonId,
  extractRoomId,
  type AddonRow,
  type RoomAddonRow,
  type RoomRow,
} from '@/lib/types';
import { formatIDR } from '@/lib/format';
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
import { AddonFormDialog } from './addon-form-dialog';
import { DeleteAddonDialog } from './delete-addon-dialog';

const addonTableFeatures = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns,
});

const columnHelper = createColumnHelper<typeof addonTableFeatures, AddonRow>();

const EMPTY_ADDONS: AddonRow[] = [];
const EMPTY_ROOM_ADDONS: RoomAddonRow[] = [];
const EMPTY_ROOMS: RoomRow[] = [];

export function AddonsView() {
  const { capabilities } = useAuth();
  const canManageAddons = capabilities.canManageAddons;
  const addonsQuery = useAddons();
  const roomAddonsQuery = useRoomAddons();
  const roomsQuery = useRooms();
  const updateAddon = useUpdateAddon();

  const addons = addonsQuery.data ?? EMPTY_ADDONS;
  const roomAddons = roomAddonsQuery.data ?? EMPTY_ROOM_ADDONS;
  const rooms = roomsQuery.data ?? EMPTY_ROOMS;

  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<string>('all');
  const [sorting, setSorting] = React.useState<SortingState>([{ id: 'name', desc: false }]);
  const [togglingId, setTogglingId] = React.useState<string | null>(null);

  const [formOpen, setFormOpen] = React.useState(false);
  const [editingAddon, setEditingAddon] = React.useState<AddonRow | null>(null);
  const [deletingAddon, setDeletingAddon] = React.useState<AddonRow | null>(null);

  const roomsById = React.useMemo(
    () => new Map(rooms.map((room) => [room.$id, room])),
    [rooms]
  );

  const assignedRoomsByAddonId = React.useMemo(() => {
    const map = new Map<string, string[]>();
    for (const assignment of roomAddons) {
      const addonId = extractAddonId(assignment.addon);
      const roomId = extractRoomId(assignment.room);
      if (!addonId || !roomId) continue;
      const roomLabel = roomsById.get(roomId)?.number ?? roomId;
      const existing = map.get(addonId);
      if (existing) {
        existing.push(roomLabel);
      } else {
        map.set(addonId, [roomLabel]);
      }
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.localeCompare(b));
    }
    return map;
  }, [roomAddons, roomsById]);

  const handleToggleActive = React.useCallback(
    async (addon: AddonRow) => {
      const nextActive = addon.isActive === false;
      setTogglingId(addon.$id);
      try {
        await updateAddon.mutateAsync({
          rowId: addon.$id,
          input: {
            name: addon.name,
            description: addon.description ?? null,
            pricePerMonth: addon.pricePerMonth,
            isActive: nextActive,
          },
        });
        toast.success(`"${addon.name}" marked ${nextActive ? 'active' : 'inactive'}.`);
      } catch (error) {
        toast.error(getAppwriteErrorMessage(error, 'Failed to update add-on status.'));
      } finally {
        setTogglingId(null);
      }
    },
    [updateAddon]
  );

  const filteredAddons = React.useMemo(() => {
    const query = search.trim().toLowerCase();
    return addons.filter((addon) => {
      const active = addon.isActive !== false;
      if (statusFilter === 'active' && !active) return false;
      if (statusFilter === 'inactive' && active) return false;
      if (!query) return true;
      return (
        addon.name.toLowerCase().includes(query) ||
        (addon.description ?? '').toLowerCase().includes(query)
      );
    });
  }, [addons, search, statusFilter]);

  const columns = React.useMemo(
    () =>
      columnHelper.columns([
        columnHelper.accessor('name', {
          header: 'Add-on',
          cell: (info) => {
            const row = info.row.original;
            return (
              <div className="max-w-sm space-y-0.5">
                <div className="font-medium text-foreground">{row.name}</div>
                <div className="truncate text-xs text-muted-foreground">
                  {row.description || 'No description'}
                </div>
              </div>
            );
          },
        }),
        columnHelper.accessor('pricePerMonth', {
          header: 'Monthly Rate',
          cell: (info) => (
            <span className="font-mono text-xs font-medium tabular-nums text-foreground">
              {formatIDR(info.getValue())}
            </span>
          ),
        }),
        columnHelper.accessor(
          (row) => (assignedRoomsByAddonId.get(row.$id)?.length ?? 0),
          {
            id: 'assignedCount',
            header: 'Assigned Rooms',
            cell: (info) => {
              const roomNumbers = assignedRoomsByAddonId.get(info.row.original.$id) ?? [];
              if (roomNumbers.length === 0) {
                return <span className="text-xs text-muted-foreground">Unused</span>;
              }
              return (
                <div className="flex flex-wrap items-center gap-1">
                  {roomNumbers.slice(0, 4).map((num) => (
                    <span
                      key={num}
                      className="inline-flex min-w-7 justify-center rounded border border-border bg-card px-1.5 py-0.5 font-mono text-xs font-medium text-foreground"
                    >
                      {num}
                    </span>
                  ))}
                  {roomNumbers.length > 4 ? (
                    <span className="text-xs text-muted-foreground">
                      +{roomNumbers.length - 4} more
                    </span>
                  ) : null}
                </div>
              );
            },
          }
        ),
        columnHelper.accessor((row) => (row.isActive !== false ? 1 : 0), {
          id: 'isActive',
          header: 'Status',
          cell: (info) => {
            const row = info.row.original;
            const active = row.isActive !== false;
            const isToggling = togglingId === row.$id;
            return (
              <div className="flex items-center gap-2">
                <Badge variant={active ? 'success' : 'neutral'}>
                  <span
                    className={
                      active ? 'size-1.5 rounded-full bg-foreground' : 'size-1.5 rounded-full bg-muted-foreground'
                    }
                  />
                  {active ? 'Active' : 'Inactive'}
                </Badge>
                {canManageAddons ? (
                  <Button
                    type="button"
                    variant="ghost-muted"
                    size="xs"
                    disabled={isToggling}
                    onClick={() => void handleToggleActive(row)}
                    aria-label={`${active ? 'Deactivate' : 'Activate'} ${row.name}`}
                  >
                    {isToggling ? (
                      <Loader2 className="size-3 animate-spin" />
                    ) : active ? (
                      'Disable'
                    ) : (
                      'Enable'
                    )}
                  </Button>
                ) : null}
              </div>
            );
          },
        }),
        ...(canManageAddons
          ? [
              columnHelper.display({
                id: 'actions',
                header: () => <span className="sr-only">Actions</span>,
                cell: (info) => {
                  const row = info.row.original;
                  return (
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        variant="ghost-muted"
                        size="xs"
                        onClick={() => {
                          setEditingAddon(row);
                          setFormOpen(true);
                        }}
                      >
                        <Pencil className="size-3.5" />
                        <span className="sr-only sm:not-sr-only">Edit</span>
                      </Button>
                      <Button
                        variant="ghost-destructive"
                        size="icon-sm"
                        onClick={() => setDeletingAddon(row)}
                      >
                        <Trash2 className="size-3.5" />
                        <span className="sr-only">Delete</span>
                      </Button>
                    </div>
                  );
                },
              }),
            ]
          : []),
      ]),
    [assignedRoomsByAddonId, canManageAddons, handleToggleActive, togglingId]
  );

  const table = useTable({
    features: addonTableFeatures,
    columns,
    data: filteredAddons,
    state: { sorting },
    onSortingChange: setSorting,
  });

  const activeCount = addons.filter((a) => a.isActive !== false).length;
  const inactiveCount = addons.length - activeCount;
  const activeAssignmentsCount = roomAddons.filter((ra) => ra.isActive !== false).length;

  const isLoading = addonsQuery.isLoading;
  const isFetching = addonsQuery.isFetching || roomAddonsQuery.isFetching;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-serif text-3xl font-medium tracking-tight text-foreground">Add-ons</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage global monthly add-ons (Wi-Fi, laundry, parking) included in room rent totals.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              void addonsQuery.refetch();
              void roomAddonsQuery.refetch();
            }}
            disabled={isFetching}
          >
            <RefreshCw className={`size-3.5 ${isFetching ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          {canManageAddons ? (
            <Button
              size="sm"
              onClick={() => {
                setEditingAddon(null);
                setFormOpen(true);
              }}
            >
              <Plus className="size-4" />
              Add add-on
            </Button>
          ) : null}
        </div>
      </div>

      {/* Compact summary strip */}
      <div className="kos-item-enter grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-border bg-card px-4 py-3 kos-paper-shadow">
          <div className="text-xs text-muted-foreground">Catalog items</div>
          <div className="mt-1 text-xl font-semibold tabular-nums text-foreground">
            {addons.length}
          </div>
        </div>
        <div className="rounded-lg border border-border bg-card px-4 py-3 kos-paper-shadow">
          <div className="text-xs text-muted-foreground">Active</div>
          <div className="mt-1 text-xl font-semibold tabular-nums text-foreground">
            {activeCount}
          </div>
        </div>
        <div className="rounded-lg border border-border bg-card px-4 py-3 kos-paper-shadow">
          <div className="text-xs text-muted-foreground">Inactive</div>
          <div className="mt-1 text-xl font-semibold tabular-nums text-muted-foreground">
            {inactiveCount}
          </div>
        </div>
        <div className="rounded-lg border border-border bg-card px-4 py-3 kos-paper-shadow">
          <div className="text-xs text-muted-foreground">Active room links</div>
          <div className="mt-1 text-xl font-semibold tabular-nums text-foreground">
            {activeAssignmentsCount}
          </div>
        </div>
      </div>

      {/* Filters + Table */}
      <Card>
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search add-on name or description..."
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
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="inactive">Inactive</SelectItem>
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
          ) : addonsQuery.isError ? (
            <div className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
              <p className="text-sm font-medium text-destructive">Failed to load add-ons</p>
              <p className="max-w-md text-xs text-muted-foreground">
                {getAppwriteErrorMessage(addonsQuery.error)}
              </p>
              <Button variant="outline" size="sm" onClick={() => void addonsQuery.refetch()}>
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
                {addons.length === 0 ? 'No add-ons yet' : 'No matching add-ons'}
              </p>
              <p className="max-w-sm text-xs text-muted-foreground">
                {addons.length === 0
                  ? 'Add catalog items like Wi-Fi, laundry, or parking to assign to rooms.'
                  : 'Try adjusting your search query or status filter.'}
              </p>
              {addons.length === 0 && canManageAddons ? (
                <Button
                  size="sm"
                  className="mt-2"
                  onClick={() => {
                    setEditingAddon(null);
                    setFormOpen(true);
                  }}
                >
                  <Plus className="size-4" />
                  Add add-on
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

      <AddonFormDialog open={formOpen} onOpenChange={setFormOpen} addon={editingAddon} />
      <DeleteAddonDialog
        addon={deletingAddon}
        assignedRoomNumbers={
          deletingAddon ? (assignedRoomsByAddonId.get(deletingAddon.$id) ?? []) : []
        }
        onOpenChange={(open) => {
          if (!open) setDeletingAddon(null);
        }}
      />
    </div>
  );
}
