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
  AlertTriangle,
  ArrowUpDown,
  CalendarPlus,
  CheckCircle2,
  Clock,
  CreditCard,
  FileCheck2,
  MessageSquareWarning,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { useAuth } from '@/components/providers/auth-provider';
import { useAddons } from '@/hooks/use-addons';
import { usePayments } from '@/hooks/use-payments';
import { useRoomAddons } from '@/hooks/use-room-addons';
import { useRooms } from '@/hooks/use-rooms';
import { useTenants } from '@/hooks/use-tenants';
import {
  derivePaymentStatus,
  getCurrentWibPeriod,
  getDaysOverdue,
  getTodayWibDateString,
  summarizePayments,
} from '@/lib/payments';
import type { TicketCreateFormValues } from '@/lib/schemas';
import {
  extractRoomLabel,
  extractTenantData,
  extractTenantId,
  PAYMENT_DERIVED_STATUSES,
  type AddonRow,
  type PaymentRow,
  type RoomAddonRow,
  type RoomRow,
  type TenantRow,
} from '@/lib/types';
import {
  formatDate,
  formatIDR,
  formatPeriodLabel,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
} from '@/lib/format';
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
import { DeletePaymentDialog } from './delete-payment-dialog';
import { GenerateBillsDialog } from './generate-bills-dialog';
import { PaymentCreateDialog } from './payment-create-dialog';
import { PaymentDetailDialog } from './payment-detail-dialog';
import { PaymentStatusBadge } from './payment-status-badge';
import { TicketCreateDialog } from '@/components/tickets/ticket-create-dialog';

const paymentTableFeatures = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns,
});

const columnHelper = createColumnHelper<typeof paymentTableFeatures, PaymentRow>();

const EMPTY_PAYMENTS: PaymentRow[] = [];
const EMPTY_TENANTS: TenantRow[] = [];
const EMPTY_ROOMS: RoomRow[] = [];
const EMPTY_ADDONS: AddonRow[] = [];
const EMPTY_ROOM_ADDONS: RoomAddonRow[] = [];

export function PaymentsView() {
  const { capabilities } = useAuth();
  const canCreateOrDeletePayments = capabilities.canCreateOrDeletePayments;
  const currentPeriod = React.useMemo(() => getCurrentWibPeriod(), []);
  const todayWib = React.useMemo(() => getTodayWibDateString(), []);

  const paymentsQuery = usePayments();
  const tenantsQuery = useTenants();
  const roomsQuery = useRooms();
  const addonsQuery = useAddons();
  const roomAddonsQuery = useRoomAddons();

  const payments = paymentsQuery.data ?? EMPTY_PAYMENTS;
  const tenants = tenantsQuery.data ?? EMPTY_TENANTS;
  const rooms = roomsQuery.data ?? EMPTY_ROOMS;
  const addons = addonsQuery.data ?? EMPTY_ADDONS;
  const roomAddons = roomAddonsQuery.data ?? EMPTY_ROOM_ADDONS;

  const tenantsById = React.useMemo(
    () => new Map(tenants.map((tenant) => [tenant.$id, tenant])),
    [tenants]
  );
  const roomsById = React.useMemo(
    () => new Map(rooms.map((room) => [room.$id, room])),
    [rooms]
  );
  const addonsById = React.useMemo(
    () => new Map(addons.map((addon) => [addon.$id, addon])),
    [addons]
  );

  const [periodFilter, setPeriodFilter] = React.useState<string>(currentPeriod);
  const [statusFilter, setStatusFilter] = React.useState<string>('all');
  const [search, setSearch] = React.useState('');
  const [sorting, setSorting] = React.useState<SortingState>([
    { id: 'dueDate', desc: false },
  ]);

  const [createOpen, setCreateOpen] = React.useState(false);
  const [generateOpen, setGenerateOpen] = React.useState(false);
  const [managingPayment, setManagingPayment] = React.useState<PaymentRow | null>(null);
  const [deletingPayment, setDeletingPayment] = React.useState<PaymentRow | null>(null);
  const [reportingPayment, setReportingPayment] = React.useState<PaymentRow | null>(null);
  // "Report issue": a billing ticket for this bill's tenant, with the bill linked.
  const reportTicketPrefill = React.useMemo<Partial<TicketCreateFormValues> | undefined>(
    () =>
      reportingPayment
        ? {
            category: 'billing',
            tenant: extractTenantId(reportingPayment.tenant) ?? '',
            paymentId: reportingPayment.$id,
          }
        : undefined,
    [reportingPayment]
  );

  const availablePeriods = React.useMemo(() => {
    const set = new Set<string>([currentPeriod]);
    for (const payment of payments) {
      if (payment.period) set.add(payment.period);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [payments, currentPeriod]);

  const periodScopedPayments = React.useMemo(() => {
    if (periodFilter === 'all') return payments;
    return payments.filter((payment) => payment.period === periodFilter);
  }, [payments, periodFilter]);

  const kpiSummary = React.useMemo(
    () => summarizePayments(periodScopedPayments, todayWib),
    [periodScopedPayments, todayWib]
  );

  const resolvePaymentContext = React.useCallback(
    (payment: PaymentRow) => {
      const tenantData = extractTenantData(payment.tenant, tenantsById);
      const roomInfo = tenantData ? extractRoomLabel(tenantData.room, roomsById) : null;
      const roomNumber = roomInfo?.number ?? tenantData?.roomNumberSnapshot ?? null;
      return { tenantData, roomNumber };
    },
    [tenantsById, roomsById]
  );

  const filteredPayments = React.useMemo(() => {
    const query = search.trim().toLowerCase();
    return periodScopedPayments.filter((payment) => {
      const derivedStatus = derivePaymentStatus(payment, todayWib);
      if (statusFilter !== 'all' && derivedStatus !== statusFilter) return false;
      if (!query) return true;

      const { tenantData, roomNumber } = resolvePaymentContext(payment);
      return (
        (tenantData?.name ?? '').toLowerCase().includes(query) ||
        (roomNumber ?? '').toLowerCase().includes(query) ||
        payment.period.toLowerCase().includes(query) ||
        (payment.note ?? '').toLowerCase().includes(query)
      );
    });
  }, [periodScopedPayments, statusFilter, search, todayWib, resolvePaymentContext]);

  const columns = React.useMemo(
    () =>
      columnHelper.columns([
        columnHelper.accessor(
          (row) => resolvePaymentContext(row).tenantData?.name ?? '',
          {
            id: 'tenant',
            header: 'Tenant & Room',
            cell: (info) => {
              const row = info.row.original;
              const { tenantData, roomNumber } = resolvePaymentContext(row);
              return (
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate font-medium text-foreground">
                      {tenantData?.name ?? 'Unknown tenant'}
                    </span>
                    {tenantData?.status === 'moved_out' ? (
                      <Badge variant="neutral" size="xs">
                        Moved out
                      </Badge>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    {roomNumber ? (
                      <span className="inline-flex min-w-8 justify-center rounded border border-border bg-card px-1.5 py-0.5 font-mono text-xs font-semibold text-foreground">
                        {roomNumber}
                      </span>
                    ) : (
                      <span>No room</span>
                    )}
                    {tenantData?.phone ? (
                      <span className="hidden font-mono text-xs sm:inline">
                        · {tenantData.phone}
                      </span>
                    ) : null}
                  </div>
                </div>
              );
            },
          }
        ),
        columnHelper.accessor('period', {
          header: 'Period',
          cell: (info) => {
            const period = info.getValue();
            return (
              <div>
                <div className="font-mono text-xs font-medium text-foreground">{period}</div>
                <div className="text-xs text-muted-foreground">
                  {formatPeriodLabel(period)}
                </div>
              </div>
            );
          },
        }),
        columnHelper.accessor('amount', {
          header: 'Amount',
          cell: (info) => (
            <div className="font-mono text-xs font-semibold tabular-nums text-foreground">
              {formatIDR(info.getValue())}
            </div>
          ),
        }),
        columnHelper.accessor('dueDate', {
          header: 'Due Date',
          cell: (info) => {
            const row = info.row.original;
            const daysOverdue = getDaysOverdue(row, todayWib);
            return (
              <div className="space-y-0.5 text-xs tabular-nums">
                <div className="text-foreground">{formatDate(info.getValue())}</div>
                {daysOverdue > 0 ? (
                  <div className="text-xs font-semibold text-foreground">
                    {daysOverdue}d overdue
                  </div>
                ) : null}
              </div>
            );
          },
        }),
        columnHelper.accessor((row) => row.paidDate ?? '', {
          id: 'paidDate',
          header: 'Paid Date',
          cell: (info) => {
            const row = info.row.original;
            if (!row.paidDate) {
              return <span className="text-xs text-muted-foreground">—</span>;
            }
            return (
              <div className="space-y-0.5 text-xs tabular-nums">
                <div className="text-foreground">{formatDate(row.paidDate)}</div>
                {row.method ? (
                  <div className="text-xs text-muted-foreground">
                    {PAYMENT_METHOD_LABELS[row.method]}
                  </div>
                ) : null}
              </div>
            );
          },
        }),
        columnHelper.accessor(
          (row) => derivePaymentStatus(row, todayWib),
          {
            id: 'status',
            header: 'Status',
            cell: (info) => {
              const row = info.row.original;
              return (
                <PaymentStatusBadge
                  status={info.getValue()}
                  daysOverdue={getDaysOverdue(row, todayWib)}
                />
              );
            },
          }
        ),
        columnHelper.accessor((row) => (row.proofFileId ? 1 : 0), {
          id: 'proof',
          header: 'Proof',
          cell: (info) => {
            const row = info.row.original;
            if (!row.proofFileId) {
              return <span className="text-xs text-muted-foreground">—</span>;
            }
            return (
              <button
                type="button"
                onClick={() => setManagingPayment(row)}
                className="inline-flex items-center gap-1 rounded border border-foreground bg-card px-2 py-0.5 text-xs font-medium text-foreground transition-all duration-150 hover:bg-primary hover:text-primary-foreground active:scale-95 cursor-pointer"
              >
                <FileCheck2 className="size-3" />
                Proof
              </button>
            );
          },
        }),
        columnHelper.display({
          id: 'actions',
          header: () => <span className="sr-only">Actions</span>,
          cell: (info) => {
            const row = info.row.original;
            const status = derivePaymentStatus(row, todayWib);
            return (
              <div className="flex items-center justify-end gap-1">
                <Button
                  variant={status === 'paid' ? 'ghost' : 'outline'}
                  size="xs"
                  onClick={() => setManagingPayment(row)}
                >
                  <SlidersHorizontal className="size-3.5" />
                  <span>{status === 'paid' ? 'Detail' : 'Mark paid'}</span>
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setReportingPayment(row)}
                  title="Report issue"
                >
                  <MessageSquareWarning className="size-3.5" />
                  <span className="sr-only">Report issue</span>
                </Button>
                {canCreateOrDeletePayments ? (
                  <Button
                    variant="ghost-destructive"
                    size="icon-sm"
                    onClick={() => setDeletingPayment(row)}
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
    [canCreateOrDeletePayments, resolvePaymentContext, todayWib]
  );

  const table = useTable({
    features: paymentTableFeatures,
    columns,
    data: filteredPayments,
    state: { sorting },
    onSortingChange: setSorting,
  });

  const isLoading =
    paymentsQuery.isLoading ||
    tenantsQuery.isLoading ||
    roomsQuery.isLoading ||
    addonsQuery.isLoading ||
    roomAddonsQuery.isLoading;

  const isFetching =
    paymentsQuery.isFetching ||
    tenantsQuery.isFetching ||
    roomsQuery.isFetching ||
    addonsQuery.isFetching ||
    roomAddonsQuery.isFetching;

  function handleRefresh() {
    void paymentsQuery.refetch();
    void tenantsQuery.refetch();
    void roomsQuery.refetch();
    void addonsQuery.refetch();
    void roomAddonsQuery.refetch();
  }

  const periodHeading =
    periodFilter === 'all' ? 'All periods' : formatPeriodLabel(periodFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-serif text-3xl font-medium tracking-tight text-foreground">Payments</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Track monthly rent bills, billing-time add-on snapshots, derived due status, and
            private transfer proofs.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleRefresh} disabled={isFetching}>
            <RefreshCw className={`size-3.5 ${isFetching ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          {canCreateOrDeletePayments ? (
            <>
              <Button variant="outline" size="sm" onClick={() => setGenerateOpen(true)}>
                <CalendarPlus className="size-4" />
                Generate monthly bills
              </Button>
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                <Plus className="size-4" />
                Create bill
              </Button>
            </>
          ) : null}
        </div>
      </div>

      {/* Period Summary KPIs */}
      <div className="kos-item-enter grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Total Billed ({periodHeading})</span>
              <CreditCard className="size-4 text-muted-foreground" />
            </div>
            {isLoading ? (
              <Skeleton className="mt-2 h-7 w-28" />
            ) : (
              <>
                <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-foreground">
                  {formatIDR(kpiSummary.totalBilled)}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {kpiSummary.totalCount} bill{kpiSummary.totalCount === 1 ? '' : 's'} issued
                </p>
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Collected</span>
              <CheckCircle2 className="size-4 text-foreground" />
            </div>
            {isLoading ? (
              <Skeleton className="mt-2 h-7 w-28" />
            ) : (
              <>
                <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-foreground">
                  {formatIDR(kpiSummary.collectedAmount)}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {kpiSummary.paidCount} paid ({kpiSummary.collectionRatePct}% collected)
                </p>
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Outstanding</span>
              <Clock className="size-4 text-muted-foreground" />
            </div>
            {isLoading ? (
              <Skeleton className="mt-2 h-7 w-28" />
            ) : (
              <>
                <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-foreground">
                  {formatIDR(kpiSummary.outstandingAmount)}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {kpiSummary.unpaidCount + kpiSummary.overdueCount} unpaid bill
                  {kpiSummary.unpaidCount + kpiSummary.overdueCount === 1 ? '' : 's'}
                </p>
              </>
            )}
          </CardContent>
        </Card>

        <Card tone={kpiSummary.overdueCount > 0 ? 'destructive' : 'default'}>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Overdue</span>
              <AlertTriangle
                className={`size-4 ${kpiSummary.overdueCount > 0 ? 'text-foreground' : 'text-muted-foreground'}`}
              />
            </div>
            {isLoading ? (
              <Skeleton className="mt-2 h-7 w-20" />
            ) : (
              <>
                <div className="mt-1 text-xl font-semibold tabular-nums text-foreground">
                  {kpiSummary.overdueCount}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {kpiSummary.overdueCount > 0
                    ? `${formatIDR(kpiSummary.overdueAmount)} past due`
                    : 'No overdue bills'}
                </p>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Filters + Table */}
      <Card>
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search tenant, room, period, or note..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              leadingIcon
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Select value={periodFilter} onValueChange={setPeriodFilter}>
              <SelectTrigger className="w-[170px]" aria-label="Filter by billing period">
                <SelectValue placeholder="Billing period" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All periods</SelectItem>
                {availablePeriods.map((period) => (
                  <SelectItem key={period} value={period}>
                    {period} ({formatPeriodLabel(period)})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-[150px]" aria-label="Filter by derived status">
                <SelectValue placeholder="All statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                {PAYMENT_DERIVED_STATUSES.map((status) => (
                  <SelectItem key={status} value={status}>
                    {PAYMENT_STATUS_LABELS[status]}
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
          ) : paymentsQuery.isError ? (
            <div className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
              <p className="text-sm font-medium text-destructive">Failed to load payments</p>
              <p className="max-w-md text-xs text-muted-foreground">
                {getAppwriteErrorMessage(paymentsQuery.error)}
              </p>
              <Button variant="outline" size="sm" onClick={() => void paymentsQuery.refetch()}>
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
                {periodScopedPayments.length === 0
                  ? `No bills for ${periodHeading}`
                  : 'No matching bills'}
              </p>
              <p className="max-w-sm text-xs text-muted-foreground">
                {periodScopedPayments.length === 0
                  ? 'Generate monthly bills for all active tenants or create an individual bill.'
                  : 'Try adjusting your period, status filter, or search query.'}
              </p>
              {periodScopedPayments.length === 0 && canCreateOrDeletePayments ? (
                <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                  <Button variant="outline" size="sm" onClick={() => setGenerateOpen(true)}>
                    <CalendarPlus className="size-4" />
                    Generate monthly bills
                  </Button>
                  <Button size="sm" onClick={() => setCreateOpen(true)}>
                    <Plus className="size-4" />
                    Create bill
                  </Button>
                </div>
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

      <PaymentCreateDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        defaultPeriod={periodFilter === 'all' ? currentPeriod : periodFilter}
        tenants={tenants}
        roomsById={roomsById}
        addonsById={addonsById}
        roomAddons={roomAddons}
        existingPayments={payments}
      />

      <GenerateBillsDialog
        open={generateOpen}
        onOpenChange={setGenerateOpen}
        defaultPeriod={periodFilter === 'all' ? currentPeriod : periodFilter}
        tenants={tenants}
        rooms={rooms}
        addons={addons}
        roomAddons={roomAddons}
        existingPayments={payments}
      />

      <PaymentDetailDialog
        payment={managingPayment}
        onOpenChange={(open) => {
          if (!open) setManagingPayment(null);
        }}
        tenantsById={tenantsById}
        roomsById={roomsById}
        onReportIssue={(payment) => {
          setManagingPayment(null);
          setReportingPayment(payment);
        }}
      />

      <TicketCreateDialog
        open={Boolean(reportingPayment)}
        onOpenChange={(open) => {
          if (!open) setReportingPayment(null);
        }}
        rooms={rooms}
        tenants={tenants}
        initialValues={reportTicketPrefill}
      />

      <DeletePaymentDialog
        payment={deletingPayment}
        onOpenChange={(open) => {
          if (!open) setDeletingPayment(null);
        }}
        tenantsById={tenantsById}
      />
    </div>
  );
}
