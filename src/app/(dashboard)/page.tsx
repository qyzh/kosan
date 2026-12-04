'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, CreditCard, DoorOpen, Home, Users, Wrench } from 'lucide-react';
import { useRooms } from '@/hooks/use-rooms';
import { useTenants } from '@/hooks/use-tenants';
import { useAddons } from '@/hooks/use-addons';
import { useRoomAddons } from '@/hooks/use-room-addons';
import { usePayments } from '@/hooks/use-payments';
import {
  getCurrentWibPeriod,
  getTodayWibDateString,
  summarizePayments,
} from '@/lib/payments';
import { computeRoomMonthlyPricing, groupRoomAddonsByRoomId } from '@/lib/pricing';
import { extractRoomLabel, type PaymentRow, type RoomAddonRow } from '@/lib/types';
import { formatIDR, formatPeriodLabel, ROOM_STATUS_LABELS, ROOM_TYPE_LABELS } from '@/lib/format';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { SketchIllustration } from '@/components/shared/sketch-illustration';
import { cn } from '@/lib/utils';

const EMPTY_ROOM_ADDONS: RoomAddonRow[] = [];
const EMPTY_PAYMENTS: PaymentRow[] = [];

export default function OverviewPage() {
  const roomsQuery = useRooms();
  const tenantsQuery = useTenants();
  const addonsQuery = useAddons();
  const roomAddonsQuery = useRoomAddons();
  const paymentsQuery = usePayments();

  const rooms = roomsQuery.data ?? [];
  const tenants = tenantsQuery.data ?? [];
  const addons = addonsQuery.data ?? [];
  const roomAddons = roomAddonsQuery.data ?? EMPTY_ROOM_ADDONS;
  const payments = paymentsQuery.data ?? EMPTY_PAYMENTS;

  const currentPeriod = React.useMemo(() => getCurrentWibPeriod(), []);
  const todayWib = React.useMemo(() => getTodayWibDateString(), []);

  const currentPeriodSummary = React.useMemo(() => {
    const periodPayments = payments.filter((p) => p.period === currentPeriod);
    return summarizePayments(periodPayments, todayWib);
  }, [payments, currentPeriod, todayWib]);

  const isLoading =
    roomsQuery.isLoading ||
    tenantsQuery.isLoading ||
    addonsQuery.isLoading ||
    roomAddonsQuery.isLoading;

  const roomsById = React.useMemo(
    () => new Map(rooms.map((room) => [room.$id, room])),
    [rooms]
  );

  const addonsById = React.useMemo(
    () => new Map(addons.map((addon) => [addon.$id, addon])),
    [addons]
  );

  const roomAddonsByRoomId = React.useMemo(
    () => groupRoomAddonsByRoomId(roomAddons),
    [roomAddons]
  );

  const pricingByRoomId = React.useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeRoomMonthlyPricing>>();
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

  const occupiedRooms = rooms.filter((r) => r.status === 'occupied');
  const emptyRooms = rooms.filter((r) => r.status === 'empty');
  const maintenanceRooms = rooms.filter((r) => r.status === 'maintenance');
  const activeTenants = tenants.filter((t) => t.status === 'active');

  const occupancyPct = rooms.length > 0 ? Math.round((occupiedRooms.length / rooms.length) * 100) : 0;
  const occupiedBaseRent = occupiedRooms.reduce((sum, r) => sum + r.pricePerMonth, 0);
  const occupiedAddonsRent = occupiedRooms.reduce(
    (sum, r) => sum + (pricingByRoomId.get(r.$id)?.addonsTotal ?? 0),
    0
  );
  const occupiedMonthlyRent = occupiedBaseRent + occupiedAddonsRent;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-serif text-3xl font-medium tracking-tight text-foreground">
            Overview
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Live snapshot of room occupancy and active tenants in Appwrite Cloud.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link href="/rooms">Manage rooms</Link>
          </Button>
          <Button size="sm" asChild>
            <Link href="/tenants">Manage tenants</Link>
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="kos-item-enter kos-stagger-1 h-full">
          <Card interactive className="h-full">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardDescription>Occupancy Rate</CardDescription>
                <Home className="size-4 text-foreground" />
              </div>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <Skeleton className="h-8 w-24" />
              ) : (
                <>
                  <div className="text-2xl font-semibold tabular-nums">{occupancyPct}%</div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {occupiedRooms.length} of {rooms.length} rooms occupied
                  </p>
                  <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full border border-foreground bg-card">
                    <div
                      className="progress-fill kos-hatch-ink h-full"
                      style={{ '--progress': `${occupancyPct}%` } as React.CSSProperties}
                    />
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="kos-item-enter kos-stagger-2 h-full">
          <Card interactive className="h-full">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardDescription>Vacant Rooms</CardDescription>
                <DoorOpen className="size-4 text-muted-foreground" />
              </div>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <Skeleton className="h-8 w-20" />
              ) : (
                <>
                  <div className="text-2xl font-semibold tabular-nums">{emptyRooms.length}</div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {maintenanceRooms.length > 0 ? (
                      <span className="inline-flex items-center gap-1 text-foreground">
                        <Wrench className="size-3" /> {maintenanceRooms.length} in maintenance
                      </span>
                    ) : (
                      'Ready for new tenants'
                    )}
                  </p>
                </>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="kos-item-enter kos-stagger-3 h-full">
          <Card interactive className="h-full">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardDescription>Active Tenants</CardDescription>
                <Users className="size-4 text-foreground" />
              </div>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <Skeleton className="h-8 w-20" />
              ) : (
                <>
                  <div className="text-2xl font-semibold tabular-nums">{activeTenants.length}</div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {tenants.length} total tenant record{tenants.length === 1 ? '' : 's'}
                  </p>
                </>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="kos-item-enter kos-stagger-4 h-full">
          <Card interactive className="h-full">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardDescription>Occupied Rent Roll</CardDescription>
                <CreditCard className="size-4 text-muted-foreground" />
              </div>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <Skeleton className="h-8 w-32" />
              ) : (
                <>
                  <div className="font-mono text-xl font-semibold tabular-nums">
                    {formatIDR(occupiedMonthlyRent)}
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {occupiedAddonsRent > 0
                      ? `Base ${formatIDR(occupiedBaseRent)} + ${formatIDR(occupiedAddonsRent)} add-ons`
                      : 'Base monthly room rate sum'}
                  </p>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Main two-column operational preview */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle className="font-serif text-lg font-medium">Room Directory</CardTitle>
              <CardDescription>Quick occupancy overview by room number.</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild className="group">
              <Link href="/rooms">
                View all
                <ArrowRight className="size-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="space-y-2.5">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
            ) : rooms.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 py-8 text-center">
                <SketchIllustration
                  name="empty-rooms"
                  alt="Graphite sketch of folded linens, teacup, and room key"
                  size="sm"
                />
                <p className="font-serif text-base font-medium text-foreground">
                  No rooms configured yet
                </p>
              </div>
            ) : (
              <div className="divide-y divide-border rounded-lg border border-border">
                {rooms.slice(0, 6).map((room) => {
                  const pricing = pricingByRoomId.get(room.$id);
                  const totalMonthly = pricing?.totalMonthlyPrice ?? room.pricePerMonth;
                  const activeAddonCount = pricing?.activeAddons.length ?? 0;

                  return (
                    <div
                      key={room.$id}
                      className="flex items-center justify-between gap-3 px-4 py-3 text-sm transition-colors duration-150 hover:bg-accent/15"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="inline-flex min-w-10 justify-center rounded-md border border-border bg-card px-2 py-0.5 font-mono text-xs font-semibold text-foreground">
                          {room.number}
                        </span>
                        <div className="min-w-0">
                          <div className="font-medium text-foreground">
                            {ROOM_TYPE_LABELS[room.type]}
                            {room.floor != null ? ` · Floor ${room.floor}` : ''}
                          </div>
                          <div className="truncate text-xs text-muted-foreground">
                            {room.facilities || 'No facilities listed'}
                          </div>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-3">
                        <div className="hidden text-right sm:block">
                          <div className="font-mono text-xs tabular-nums text-foreground">
                            {formatIDR(totalMonthly)}
                          </div>
                          {activeAddonCount > 0 ? (
                            <div className="text-xs text-muted-foreground">
                              incl. {activeAddonCount} add-on{activeAddonCount === 1 ? '' : 's'}
                            </div>
                          ) : null}
                        </div>
                        <Badge
                          variant={
                            room.status === 'occupied'
                              ? 'success'
                              : room.status === 'maintenance'
                                ? 'warning'
                                : 'neutral'
                          }
                        >
                          {ROOM_STATUS_LABELS[room.status]}
                        </Badge>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle className="font-serif text-lg font-medium">Active Tenants</CardTitle>
                <CardDescription>Assigned rooms & due days.</CardDescription>
              </div>
              <Button variant="ghost" size="sm" asChild className="group">
                <Link href="/tenants">
                  All
                  <ArrowRight className="size-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
                </Link>
              </Button>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="space-y-2.5">
                  <Skeleton className="h-11 w-full" />
                  <Skeleton className="h-11 w-full" />
                </div>
              ) : activeTenants.length === 0 ? (
                <p className="py-4 text-center text-xs text-muted-foreground">No active tenants.</p>
              ) : (
                <div className="space-y-2.5">
                  {activeTenants.slice(0, 5).map((tenant) => {
                    const roomInfo = extractRoomLabel(tenant.room, roomsById);
                    return (
                      <div
                        key={tenant.$id}
                        className="flex items-center justify-between rounded-lg border border-border bg-card px-3 py-2.5 transition-colors duration-150 hover:border-foreground"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium text-foreground">
                            {tenant.name}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            Due day {tenant.dueDay} · {tenant.phone}
                          </div>
                        </div>
                        <Badge variant="outline" font="mono" className="shrink-0">
                          {roomInfo ? `Room ${roomInfo.number}` : 'Unassigned'}
                        </Badge>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="font-serif text-base font-medium">
                  Payments ({formatPeriodLabel(currentPeriod)})
                </CardTitle>
                <Badge
                  variant={
                    currentPeriodSummary.overdueCount > 0
                      ? 'destructive'
                      : currentPeriodSummary.totalCount > 0 &&
                          currentPeriodSummary.outstandingAmount === 0
                        ? 'success'
                        : 'neutral'
                  }
                >
                  {currentPeriod}
                </Badge>
              </div>
              <CardDescription className="text-xs">
                Live collection summary for the current billing period.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {paymentsQuery.isLoading ? (
                <div className="space-y-2">
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-10 w-full" />
                </div>
              ) : paymentsQuery.isError ? (
                <p className="text-xs text-destructive">Failed to load payment summary.</p>
              ) : currentPeriodSummary.totalCount === 0 ? (
                <p className="rounded-lg border border-dashed border-border bg-card px-3 py-3 text-xs text-muted-foreground">
                  No bills issued for <span className="font-mono">{currentPeriod}</span> yet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-lg border border-border bg-card px-3 py-2">
                      <div className="text-xs text-muted-foreground">Collected</div>
                      <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-foreground">
                        {formatIDR(currentPeriodSummary.collectedAmount)}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {currentPeriodSummary.paidCount} paid
                      </div>
                    </div>

                    <div
                      className={cn(
                        'rounded-lg border px-3 py-2',
                        currentPeriodSummary.outstandingAmount > 0
                          ? 'border-dashed border-foreground kos-hatch-subtle'
                          : 'border-border bg-card'
                      )}
                    >
                      <div className="text-xs text-muted-foreground">Unpaid / Overdue</div>
                      <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-foreground">
                        {formatIDR(currentPeriodSummary.outstandingAmount)}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {currentPeriodSummary.unpaidCount} unpaid · {currentPeriodSummary.overdueCount}{' '}
                        overdue
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>Collection progress</span>
                      <span className="font-mono tabular-nums text-foreground">
                        {currentPeriodSummary.collectionRatePct}%
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full border border-foreground bg-card">
                      <div
                        className="progress-fill kos-hatch-ink h-full"
                        style={
                          {
                            '--progress': `${currentPeriodSummary.collectionRatePct}%`,
                          } as React.CSSProperties
                        }
                      />
                    </div>
                  </div>
                </div>
              )}

              <Button variant="outline" size="sm" className="group w-full" asChild>
                <Link href="/payments">
                  {currentPeriodSummary.overdueCount > 0
                    ? `Review ${currentPeriodSummary.overdueCount} overdue bill${currentPeriodSummary.overdueCount === 1 ? '' : 's'}`
                    : 'Open Payments workspace'}
                  <ArrowRight className="size-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
                </Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
