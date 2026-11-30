import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addDaysToDateString,
  classifyReminderOffset,
  extractDateOnly,
  findDuePaymentReminders,
  getTodayDateInTimezone,
  isPaymentUnpaid,
} from '../src/reminders.js';
import { resolveRuntimeConfig, runPaymentReminders } from '../src/main.js';

test('getTodayDateInTimezone resolves WIB calendar date accurately across UTC midnight', () => {
  // 2026-12-01T18:30:00Z is 2026-12-02T01:30:00+07:00 in Asia/Jakarta
  const utc = new Date('2026-12-01T18:30:00.000Z');
  assert.equal(getTodayDateInTimezone('Asia/Jakarta', utc), '2026-12-02');
  assert.equal(getTodayDateInTimezone('UTC', utc), '2026-12-01');
});

test('addDaysToDateString handles month and leap-year boundaries', () => {
  assert.equal(addDaysToDateString('2026-11-30', 1), '2026-12-01');
  assert.equal(addDaysToDateString('2026-11-30', 3), '2026-12-03');
  assert.equal(addDaysToDateString('2028-02-28', 1), '2028-02-29');
  assert.equal(addDaysToDateString('2026-02-28', 1), '2026-03-01');
});

test('classifyReminderOffset matches only H-3 and H-1 relative to today', () => {
  const today = '2026-12-02';
  assert.deepEqual(classifyReminderOffset('2026-12-05', today), { offsetDays: 3, label: 'H-3' });
  assert.deepEqual(classifyReminderOffset('2026-12-03', today), { offsetDays: 1, label: 'H-1' });
  assert.equal(classifyReminderOffset('2026-12-02', today), null); // H-0
  assert.equal(classifyReminderOffset('2026-12-04', today), null); // H-2
  assert.equal(classifyReminderOffset('2026-12-06', today), null); // H-4
  assert.equal(classifyReminderOffset('2026-12-01', today), null); // overdue
});

test('isPaymentUnpaid and extractDateOnly handle null/empty paidDate and ISO datetimes', () => {
  assert.equal(isPaymentUnpaid({ paidDate: null }), true);
  assert.equal(isPaymentUnpaid({ paidDate: undefined }), true);
  assert.equal(isPaymentUnpaid({ paidDate: '' }), true);
  assert.equal(isPaymentUnpaid({ paidDate: '2026-12-02T00:00:00.000+00:00' }), false);
  assert.equal(extractDateOnly('2026-12-05T00:00:00.000+00:00'), '2026-12-05');
});

test('findDuePaymentReminders includes H-3/H-1 unpaid bills and excludes paid or out-of-window bills', () => {
  const rooms = [
    { $id: 'room-a1', number: 'A1' },
    { $id: 'room-a2', number: 'A2' },
  ];
  const tenants = [
    { $id: 't-budi', name: 'Budi', phone: '081234567890', room: 'room-a1', userId: 'user-budi' },
    { $id: 't-siti', name: 'Siti', phone: '081298765432', room: { $id: 'room-a2' }, userId: null },
  ];
  const payments = [
    // Unpaid H-3 -> INCLUDED
    { $id: 'p-h3', tenant: 't-siti', period: '2026-12', amount: 1600000, dueDate: '2026-12-05T00:00:00.000+00:00', paidDate: null },
    // Unpaid H-1 -> INCLUDED
    { $id: 'p-h1', tenant: { $id: 't-budi' }, period: '2026-12', amount: 1500000, dueDate: '2026-12-03', paidDate: '' },
    // Paid H-3 -> EXCLUDED
    { $id: 'p-paid', tenant: 't-budi', period: '2026-12', amount: 1500000, dueDate: '2026-12-05', paidDate: '2026-12-01' },
    // Unpaid H-2 (out of window) -> EXCLUDED
    { $id: 'p-h2', tenant: 't-siti', period: '2026-12', amount: 1600000, dueDate: '2026-12-04', paidDate: null },
    // Unpaid overdue (out of window) -> EXCLUDED
    { $id: 'p-old', tenant: 't-siti', period: '2026-11', amount: 1500000, dueDate: '2026-11-05', paidDate: null },
  ];

  const reminders = findDuePaymentReminders({
    payments,
    tenants,
    rooms,
    todayDateStr: '2026-12-02',
  });

  assert.equal(reminders.length, 2);
  assert.deepEqual(
    reminders.map((r) => ({
      paymentId: r.paymentId,
      reminderType: r.reminderType,
      roomNumber: r.roomNumber,
      tenantName: r.tenantName,
    })),
    [
      { paymentId: 'p-h3', reminderType: 'H-3', roomNumber: 'A2', tenantName: 'Siti' },
      { paymentId: 'p-h1', reminderType: 'H-1', roomNumber: 'A1', tenantName: 'Budi' },
    ]
  );
});

test('runPaymentReminders handles dry_run, skipped_no_provider, and Messaging delivery cleanly', async () => {
  const mockTablesDB = {
    async listRows({ tableId }) {
      if (tableId === 'payments') {
        return {
          rows: [
            { $id: 'p-1', tenant: 't-1', period: '2026-12', amount: 1600000, dueDate: '2026-12-05', paidDate: null },
            { $id: 'p-2', tenant: 't-2', period: '2026-12', amount: 1500000, dueDate: '2026-12-03', paidDate: null },
          ],
        };
      }
      if (tableId === 'tenants') {
        return {
          rows: [
            { $id: 't-1', name: 'Budi', phone: '081234', room: 'r-1', userId: 'u-1' },
            { $id: 't-2', name: 'Siti', phone: '085678', room: 'r-2', userId: null },
          ],
        };
      }
      if (tableId === 'rooms') {
        return {
          rows: [
            { $id: 'r-1', number: 'A1' },
            { $id: 'r-2', number: 'A2' },
          ],
        };
      }
      return { rows: [] };
    },
  };

  // 1) Dry run
  const dryConfig = resolveRuntimeConfig(
    { bodyJson: { dryRun: true, today: '2026-12-02' } },
    {}
  );
  const dryResult = await runPaymentReminders({
    tablesDB: mockTablesDB,
    config: dryConfig,
    log: () => {},
    error: () => {},
  });
  assert.equal(dryResult.dryRun, true);
  assert.equal(dryResult.matchedCount, 2);
  assert.equal(dryResult.dryRunCount, 2);
  assert.equal(dryResult.results.every((r) => r.status === 'dry_run'), true);

  // 2) Live run with NO Messaging provider configured
  const liveConfig = resolveRuntimeConfig(
    { bodyJson: { dryRun: false, today: '2026-12-02' } },
    {}
  );
  const noProviderResult = await runPaymentReminders({
    tablesDB: mockTablesDB,
    messaging: {
      async listProviders() {
        return { providers: [] };
      },
    },
    config: liveConfig,
    log: () => {},
    error: () => {},
  });
  assert.equal(noProviderResult.ok, true);
  assert.equal(noProviderResult.skippedNoProviderCount, 2);
  assert.equal(noProviderResult.results.every((r) => r.status === 'skipped_no_provider'), true);

  // 3) Live run with Email provider enabled -> sends to user target, skips tenant missing userId
  const sentEmails = [];
  const withEmailResult = await runPaymentReminders({
    tablesDB: mockTablesDB,
    messaging: {
      async listProviders() {
        return { providers: [{ $id: 'prov-smtp', type: 'email', enabled: true }] };
      },
      async createEmail(payload) {
        sentEmails.push(payload);
        return { $id: 'msg-123' };
      },
    },
    users: {
      async get({ userId }) {
        return { $id: userId, email: 'budi@example.com' };
      },
      async listTargets() {
        return { targets: [{ $id: 'target-email-1', providerType: 'email' }] };
      },
    },
    config: liveConfig,
    log: () => {},
    error: () => {},
  });
  assert.equal(withEmailResult.ok, true);
  assert.equal(withEmailResult.sentCount, 1);
  assert.equal(withEmailResult.skippedNoTargetCount, 1);
  assert.equal(sentEmails.length, 1);
  assert.deepEqual(sentEmails[0].targets, ['target-email-1']);
});
