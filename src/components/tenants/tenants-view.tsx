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
  FileCheck2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import { useAuth } from '@/components/providers/auth-provider';
import { useRooms } from '@/hooks/use-rooms';
import { useTenants } from '@/hooks/use-tenants';
import { useUserHandles } from '@/hooks/use-user-handles';
import {
  extractRoomLabel,
  TENANT_STATUSES,
  type RoomRow,
  type TenantRow,
} from '@/lib/types';
import { formatDate, ROOM_TYPE_LABELS, TENANT_STATUS_LABELS } from '@/lib/format';
import { getAppwriteErrorMessage } from '@/lib/utils';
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { PrivateFilePreview } from '@/components/shared/private-file-preview';
import { AccountAvatar } from '@/components/shared/account-avatar';
import { SketchIllustration } from '@/components/shared/sketch-illustration';
import { TenantFormDialog } from './tenant-form-dialog';
import { DeleteTenantDialog } from './delete-tenant-dialog';

const tenantTableFeatures = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns,
});

const columnHelper = createColumnHelper<typeof tenantTableFeatures, TenantRow>();

const EMPTY_TENANTS: TenantRow[] = [];
const EMPTY_ROOMS: RoomRow[] = [];

export function TenantsView() {
  const { capabilities } = useAuth();
  const canManageTenants = capabilities.canManageTenants;
  const tenantsQuery = useTenants();
  const roomsQuery = useRooms();
  const userHandlesQuery = useUserHandles();

  const tenants = tenantsQuery.data ?? EMPTY_TENANTS;
  const rooms = roomsQuery.data ?? EMPTY_ROOMS;

  const roomsById = React.useMemo(
    () => new Map(rooms.map((room) => [room.$id, room])),
    [rooms]
  );

  const handlesByAuthUserId = React.useMemo(
    () => new Map((userHandlesQuery.data ?? []).map((handle) => [handle.authUserId, handle])),
    [userHandlesQuery.data]
  );

  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<string>('all');
  const [sorting, setSorting] = React.useState<SortingState>([{ id: 'moveInDate', desc: true }]);

  const [formOpen, setFormOpen] = React.useState(false);
  const [editingTenant, setEditingTenant] = React.useState<TenantRow | null>(null);
  const [deletingTenant, setDeletingTenant] = React.useState<TenantRow | null>(null);
  const [previewingIdTenant, setPreviewingIdTenant] = React.useState<TenantRow | null>(null);

  const filteredTenants = React.useMemo(() => {
    const query = search.trim().toLowerCase();
    return tenants.filter((tenant) => {
      if (statusFilter !== 'all' && tenant.status !== statusFilter) return false;
      if (!query) return true;
      const roomInfo = extractRoomLabel(tenant.room, roomsById);
      const userHandle = tenant.userId ? handlesByAuthUserId.get(tenant.userId) : undefined;
      return (
        tenant.name.toLowerCase().includes(query) ||
        tenant.phone.toLowerCase().includes(query) ||
        tenant.idNumber.toLowerCase().includes(query) ||
        (tenant.origin ?? '').toLowerCase().includes(query) ||
        (tenant.userId ?? '').toLowerCase().includes(query) ||
        (userHandle?.loginId ?? '').toLowerCase().includes(query) ||
        (roomInfo?.number.toLowerCase().includes(query) ?? false)
      );
    });
  }, [tenants, roomsById, handlesByAuthUserId, search, statusFilter]);

  const columns = React.useMemo(
    () =>
      columnHelper.columns([
        columnHelper.accessor('name', {
          header: 'Tenant',
          cell: (info) => {
            const row = info.row.original;
            const userHandle = row.userId ? handlesByAuthUserId.get(row.userId) : undefined;
            return (
              <div className="flex min-w-0 items-center gap-2.5">
                <AccountAvatar
                  avatarFileId={row.avatarFileId ?? userHandle?.avatarFileId ?? null}
                  name={row.name}
                  size="sm"
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-medium text-foreground">{row.name}</span>
                    {row.userId ? (
                      <Badge variant="brand" size="xs" font="mono">
                        Portal linked
                      </Badge>
                    ) : null}
                    {userHandle?.loginId ? (
                      <Badge variant="neutral" size="xs" font="mono">
                        {userHandle.loginId}
                      </Badge>
                    ) : null}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {row.origin || 'Origin not set'}
                  </div>
                </div>
              </div>
            );
          },
        }),
        columnHelper.accessor(
          (row) => extractRoomLabel(row.room, roomsById)?.number ?? '',
          {
            id: 'room',
            header: 'Room',
            cell: (info) => {
              const roomInfo = extractRoomLabel(info.row.original.room, roomsById);
              if (!roomInfo) {
                return <span className="text-xs text-muted-foreground">Unassigned</span>;
              }
              return (
                <div className="flex items-center gap-2">
                  <span className="inline-flex min-w-9 justify-center rounded-md border border-border bg-card px-2 py-0.5 font-mono text-xs font-semibold text-foreground">
                    {roomInfo.number}
                  </span>
                  {roomInfo.type ? (
                    <span className="hidden text-xs text-muted-foreground xl:inline">
                      {ROOM_TYPE_LABELS[roomInfo.type]}
                    </span>
                  ) : null}
                </div>
              );
            },
          }
        ),
        columnHelper.accessor('phone', {
          header: 'Contact & ID',
          enableSorting: false,
          cell: (info) => {
            const row = info.row.original;
            return (
              <div className="space-y-0.5">
                <div className="font-mono text-xs text-foreground">{row.phone}</div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-xs text-muted-foreground">
                    NIK {row.idNumber}
                  </span>
                  {row.idScanFileId ? (
                    <button
                      type="button"
                      onClick={() => setPreviewingIdTenant(row)}
                      className="inline-flex items-center gap-1 rounded border border-foreground bg-card px-1.5 py-0.5 text-xs font-medium text-foreground transition-all duration-150 hover:bg-primary hover:text-primary-foreground active:scale-95 cursor-pointer"
                    >
                      <FileCheck2 className="size-2.5" />
                      ID Scan
                    </button>
                  ) : null}
                </div>
              </div>
            );
          },
        }),
        columnHelper.accessor('moveInDate', {
          header: 'Stay Period',
          cell: (info) => {
            const row = info.row.original;
            return (
              <div className="space-y-0.5 text-xs tabular-nums">
                <div className="text-foreground">In: {formatDate(row.moveInDate)}</div>
                {row.moveOutDate ? (
                  <div className="text-muted-foreground">Out: {formatDate(row.moveOutDate)}</div>
                ) : null}
              </div>
            );
          },
        }),
        columnHelper.accessor('dueDay', {
          header: 'Due Day',
          cell: (info) => (
            <span className="font-mono text-xs tabular-nums text-foreground">
              Day {info.getValue()}
            </span>
          ),
        }),
        columnHelper.accessor('status', {
          header: 'Status',
          cell: (info) => {
            const status = info.getValue();
            return (
              <Badge variant={status === 'active' ? 'success' : 'neutral'}>
                <span
                  className={
                    status === 'active'
                      ? 'size-1.5 rounded-full bg-foreground'
                      : 'size-1.5 rounded-full bg-muted-foreground'
                  }
                />
                {TENANT_STATUS_LABELS[status]}
              </Badge>
            );
          },
        }),
        ...(canManageTenants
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
                          setEditingTenant(row);
                          setFormOpen(true);
                        }}
                      >
                        <Pencil className="size-3.5" />
                        <span className="sr-only sm:not-sr-only">Edit</span>
                      </Button>
                      <Button
                        variant="ghost-destructive"
                        size="icon-sm"
                        onClick={() => setDeletingTenant(row)}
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
    [canManageTenants, roomsById]
  );

  const table = useTable({
    features: tenantTableFeatures,
    columns,
    data: filteredTenants,
    state: { sorting },
    onSortingChange: setSorting,
  });

  const activeCount = tenants.filter((t) => t.status === 'active').length;
  const movedOutCount = tenants.filter((t) => t.status === 'moved_out').length;
  const unassignedCount = tenants.filter(
    (t) => t.status === 'active' && !extractRoomLabel(t.room, roomsById)
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-serif text-3xl font-medium tracking-tight text-foreground">Tenants</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Track resident profiles, room assignments, move-in dates, and monthly billing due days.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              void tenantsQuery.refetch();
              void roomsQuery.refetch();
            }}
            disabled={tenantsQuery.isFetching || roomsQuery.isFetching}
          >
            <RefreshCw
              className={`size-3.5 ${tenantsQuery.isFetching ? 'animate-spin' : ''}`}
            />
            Refresh
          </Button>
          {canManageTenants ? (
            <Button
              size="sm"
              onClick={() => {
                setEditingTenant(null);
                setFormOpen(true);
              }}
            >
              <Plus className="size-4" />
              Add tenant
            </Button>
          ) : null}
        </div>
      </div>

      {/* Compact summary strip */}
      <div className="kos-item-enter grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-border bg-card px-4 py-3 kos-paper-shadow">
          <div className="text-xs text-muted-foreground">Total records</div>
          <div className="mt-1 text-xl font-semibold tabular-nums text-foreground">
            {tenants.length}
          </div>
        </div>
        <div className="rounded-lg border border-border bg-card px-4 py-3 kos-paper-shadow">
          <div className="text-xs text-muted-foreground">Active tenants</div>
          <div className="mt-1 text-xl font-semibold tabular-nums text-foreground">
            {activeCount}
          </div>
        </div>
        <div className="rounded-lg border border-border bg-card px-4 py-3 kos-paper-shadow">
          <div className="text-xs text-muted-foreground">Moved out</div>
          <div className="mt-1 text-xl font-semibold tabular-nums text-muted-foreground">
            {movedOutCount}
          </div>
        </div>
        <div className="rounded-lg border border-dashed border-foreground kos-hatch-subtle px-4 py-3 kos-paper-shadow">
          <div className="text-xs text-muted-foreground">Active without room</div>
          <div className="mt-1 text-xl font-semibold tabular-nums text-foreground">
            {unassignedCount}
          </div>
        </div>
      </div>

      {/* Filters + Table */}
      <Card>
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search name, phone, NIK, origin, or room..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              leadingIcon
            />
          </div>
          <div className="flex items-center gap-2">
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-[150px]">
                <SelectValue placeholder="All statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                {TENANT_STATUSES.map((status) => (
                  <SelectItem key={status} value={status}>
                    {TENANT_STATUS_LABELS[status]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <CardContent className="p-0">
          {tenantsQuery.isLoading ? (
            <div className="space-y-3 p-5">
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : tenantsQuery.isError ? (
            <div className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
              <p className="text-sm font-medium text-destructive">Failed to load tenants</p>
              <p className="max-w-md text-xs text-muted-foreground">
                {getAppwriteErrorMessage(tenantsQuery.error)}
              </p>
              <Button variant="outline" size="sm" onClick={() => void tenantsQuery.refetch()}>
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
                {tenants.length === 0 ? 'No tenants yet' : 'No matching tenants'}
              </p>
              <p className="max-w-sm text-xs text-muted-foreground">
                {tenants.length === 0
                  ? 'Add a tenant and link them to one of your rooms.'
                  : 'Try clearing your search term or switching the status filter.'}
              </p>
              {tenants.length === 0 && canManageTenants ? (
                <Button
                  size="sm"
                  className="mt-2"
                  onClick={() => {
                    setEditingTenant(null);
                    setFormOpen(true);
                  }}
                >
                  <Plus className="size-4" />
                  Add tenant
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

      <TenantFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        tenant={editingTenant}
        rooms={rooms}
        userHandlesByAuthId={handlesByAuthUserId}
      />
      <DeleteTenantDialog
        tenant={deletingTenant}
        onOpenChange={(open) => {
          if (!open) setDeletingTenant(null);
        }}
      />
      <Dialog
        open={Boolean(previewingIdTenant)}
        onOpenChange={(open) => {
          if (!open) setPreviewingIdTenant(null);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>ID Scan — {previewingIdTenant?.name}</DialogTitle>
            <DialogDescription>
              NIK {previewingIdTenant?.idNumber} · Stored in private bucket{' '}
              <code className="font-mono text-xs">kos-files</code> (kos-admin &amp; kos-staff).
            </DialogDescription>
          </DialogHeader>
          {previewingIdTenant?.idScanFileId ? (
            <PrivateFilePreview
              fileId={previewingIdTenant.idScanFileId}
              fallbackLabel="ID Scan"
              alt={`${previewingIdTenant.name} ID scan`}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
