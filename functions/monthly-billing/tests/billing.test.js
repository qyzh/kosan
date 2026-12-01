import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMonthlyBillsPlan,
  computeDueDateForPeriod,
  computeRoomMonthlyPricing,
  getPeriodInTimezone,
} from '../src/billing.js';
import {
  buildPaymentRowPermissions,
  resolveRuntimeConfig,
  runMonthlyBilling,
} from '../src/main.js';

test('getPeriodInTimezone resolves YYYY-MM in Asia/Jakarta across UTC month boundary', () => {
  // 2026-11-30T18:00:00Z is 2026-12-01T01:00:00+07:00 in Asia/Jakarta
  const utcBoundary = new Date('2026-11-30T18:00:00.000Z');
  assert.equal(getPeriodInTimezone('Asia/Jakarta', utcBoundary), '2026-12');
  assert.equal(getPeriodInTimezone('UTC', utcBoundary), '2026-11');
});

test('computeRoomMonthlyPricing snapshots base rent + active add-ons and honors customPricePerMonth', () => {
  const addonsById = new Map([
    ['addon-wifi', { $id: 'addon-wifi', name: 'Wi-Fi', pricePerMonth: 100000, isActive: true }],
    ['addon-laundry', { $id: 'addon-laundry', name: 'Laundry', pricePerMonth: 150000, isActive: true }],
    ['addon-parking', { $id: 'addon-parking', name: 'Parking', pricePerMonth: 50000, isActive: false }],
  ]);

  const room = { $id: 'room-a2', number: 'A2', pricePerMonth: 1500000 };
  const roomAddons = [
    // Catalog price 100k
    { $id: 'ra-1', room: 'room-a2', addon: 'addon-wifi', isActive: true, customPricePerMonth: null },
    // Overridden custom price 125k instead of 150k
    { $id: 'ra-2', room: 'room-a2', addon: 'addon-laundry', isActive: true, customPricePerMonth: 125000 },
    // Disabled on room assignment -> excluded
    { $id: 'ra-3', room: 'room-a2', addon: 'addon-wifi', isActive: false, customPricePerMonth: 999999 },
    // Disabled in catalog -> excluded
    { $id: 'ra-4', room: 'room-a2', addon: 'addon-parking', isActive: true, customPricePerMonth: 50000 },
  ];

  const pricing = computeRoomMonthlyPricing(room, roomAddons, addonsById);
  assert.equal(pricing.basePrice, 1500000);
  assert.equal(pricing.addonsTotal, 225000);
  assert.equal(pricing.totalMonthlyPrice, 1725000);
  assert.equal(pricing.activeAddons.length, 2);
  assert.equal(pricing.activeAddons[1].isCustomPrice, true);
});

test('computeDueDateForPeriod clamps dueDay safely to valid month length', () => {
  assert.equal(computeDueDateForPeriod('2026-12', 5), '2026-12-05');
  assert.equal(computeDueDateForPeriod('2026-02', 31), '2026-02-28');
  assert.equal(computeDueDateForPeriod('2028-02', 31), '2028-02-29');
});

test('buildMonthlyBillsPlan is strictly idempotent and skips already billed tenants', () => {
  const rooms = [
    { $id: 'room-a1', number: 'A1', pricePerMonth: 1500000 },
    { $id: 'room-a2', number: 'A2', pricePerMonth: 1800000 },
  ];
  const addons = [
    { $id: 'addon-wifi', name: 'Wi-Fi', pricePerMonth: 100000, isActive: true },
  ];
  const roomAddons = [
    { $id: 'ra-a1', room: { $id: 'room-a1' }, addon: 'addon-wifi', isActive: true },
    { $id: 'ra-a2', room: 'room-a2', addon: 'addon-wifi', isActive: true, customPricePerMonth: 75000 },
  ];
  const activeTenants = [
    { $id: 'tenant-budi', name: 'Budi', status: 'active', dueDay: 5, room: 'room-a1' },
    { $id: 'tenant-siti', name: 'Siti', status: 'active', dueDay: 10, room: { $id: 'room-a2' } },
    { $id: 'tenant-no-room', name: 'Rina', status: 'active', dueDay: 5, room: null },
  ];
  const existingPayments = [
    // Budi already billed for 2026-12 -> must skip
    { $id: 'pay-budi-2026-12', tenant: { $id: 'tenant-budi' }, period: '2026-12', amount: 1500000 },
    // Siti billed in previous month only -> must bill for 2026-12
    { $id: 'pay-siti-2026-11', tenant: 'tenant-siti', period: '2026-11', amount: 1875000 },
  ];

  const plan = buildMonthlyBillsPlan({
    period: '2026-12',
    activeTenants,
    rooms,
    addons,
    roomAddons,
    existingPayments,
  });

  assert.equal(plan.toCreate.length, 1);
  assert.equal(plan.toCreate[0].tenantId, 'tenant-siti');
  assert.equal(plan.toCreate[0].data.amount, 1875000);
  assert.equal(plan.toCreate[0].data.dueDate, '2026-12-10');
  assert.equal(plan.toCreate[0].data.period, '2026-12');
  assert.equal('paidDate' in plan.toCreate[0].data, false);

  assert.deepEqual(
    plan.skipped.map((s) => ({ tenantId: s.tenantId, reason: s.reason })),
    [
      { tenantId: 'tenant-budi', reason: 'already_billed' },
      { tenantId: 'tenant-no-room', reason: 'missing_room' },
    ]
  );
});

test('runMonthlyBilling supports DRY_RUN without writing rows and creates with kos-admin permissions when live', async () => {
  const createdRows = [];
  const existingPayments = [];

  const mockTablesDB = {
    async listRows({ tableId }) {
      if (tableId === 'tenants') {
        return {
          rows: [{ $id: 't-1', name: 'Budi', status: 'active', dueDay: 5, room: 'r-1' }],
        };
      }
      if (tableId === 'rooms') {
        return { rows: [{ $id: 'r-1', number: 'A1', pricePerMonth: 1500000 }] };
      }
      if (tableId === 'addons') {
        return { rows: [{ $id: 'a-1', name: 'Wi-Fi', pricePerMonth: 100000, isActive: true }] };
      }
      if (tableId === 'room_addons') {
        return { rows: [{ $id: 'ra-1', room: 'r-1', addon: 'a-1', isActive: true }] };
      }
      if (tableId === 'payments') {
        return { rows: existingPayments };
      }
      return { rows: [] };
    },
    async createRow(params) {
      createdRows.push(params);
      const row = { $id: `pay-${createdRows.length}`, ...params.data };
      existingPayments.push(row);
      return row;
    },
  };

  // Dry run writes 0 rows
  const dryConfig = resolveRuntimeConfig(
    { bodyJson: { dryRun: true, period: '2026-12' } },
    {}
  );
  const dryResult = await runMonthlyBilling({
    tablesDB: mockTablesDB,
    config: dryConfig,
    log: () => {},
    error: () => {},
  });
  assert.equal(dryResult.dryRun, true);
  assert.equal(dryResult.createdCount, 1);
  assert.equal(createdRows.length, 0);

  // Live run writes 1 row with kos-admin permissions (no Role.any())
  const liveConfig = resolveRuntimeConfig(
    { bodyJson: { dryRun: false, period: '2026-12' } },
    {}
  );
  const liveResult = await runMonthlyBilling({
    tablesDB: mockTablesDB,
    config: liveConfig,
    log: () => {},
    error: () => {},
  });
  assert.equal(liveResult.createdCount, 1);
  assert.equal(createdRows.length, 1);
  assert.equal(createdRows[0].data.amount, 1600000);
  assert.deepEqual(createdRows[0].permissions, [
    'read("team:kos-admin")',
    'update("team:kos-admin")',
    'delete("team:kos-admin")',
  ]);
  assert.deepEqual(createdRows[0].permissions, buildPaymentRowPermissions('kos-admin'));
  assert.equal(
    createdRows[0].permissions.some((p) => p.startsWith('create(')),
    false
  );
  assert.equal(
    createdRows[0].permissions.some((p) => p.includes('any')),
    false
  );

  // Second live run for same period is idempotent -> 0 created
  const secondRun = await runMonthlyBilling({
    tablesDB: mockTablesDB,
    config: liveConfig,
    log: () => {},
    error: () => {},
  });
  assert.equal(secondRun.createdCount, 0);
  assert.equal(secondRun.skippedCount, 1);
  assert.equal(secondRun.skipped[0].reason, 'already_billed');
});
