import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  getTicketBillCardState,
  isBillOwnedByTenant,
  isValidBillId,
  missingBillLabel,
  parseOptionalBillId,
  resolveBillChange,
  sortBillsNewestFirst,
  toBillSummary,
} from '../src/lib/bills.ts';
import { TICKET_CATEGORIES } from '../src/lib/types.ts';
import { TICKET_CATEGORY_LABELS } from '../src/lib/format.ts';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

function paymentRow(overrides = {}) {
  return {
    $id: 'pay-1',
    $createdAt: '2026-11-01T00:00:00.000+00:00',
    $updatedAt: '2026-11-01T00:00:00.000+00:00',
    $permissions: ['read("team:kos-admin")'],
    $databaseId: 'kosan',
    $tableId: 'payments',
    $sequence: 1,
    tenant: 'tenant-a',
    period: '2026-11',
    amount: 1500000,
    dueDate: '2026-11-05T00:00:00.000+00:00',
    paidDate: null,
    method: null,
    proofFileId: null,
    note: null,
    ...overrides,
  };
}

// ---------- ownership check ----------

test('a bill belongs only to the tenant its relationship points at', () => {
  assert.equal(isBillOwnedByTenant(paymentRow({ tenant: 'tenant-a' }), 'tenant-a'), true);
  assert.equal(
    isBillOwnedByTenant(paymentRow({ tenant: { $id: 'tenant-a', name: 'Budi' } }), 'tenant-a'),
    true
  );
});

test("another tenant's bill is rejected", () => {
  assert.equal(isBillOwnedByTenant(paymentRow({ tenant: 'tenant-b' }), 'tenant-a'), false);
  assert.equal(
    isBillOwnedByTenant(paymentRow({ tenant: { $id: 'tenant-b', name: 'Sari' } }), 'tenant-a'),
    false
  );
});

test('a bill with no tenant, or no tenant to compare, is never owned', () => {
  assert.equal(isBillOwnedByTenant(paymentRow({ tenant: null }), 'tenant-a'), false);
  assert.equal(isBillOwnedByTenant(paymentRow({ tenant: undefined }), 'tenant-a'), false);
  assert.equal(isBillOwnedByTenant(paymentRow(), ''), false);
  assert.equal(isBillOwnedByTenant(null, 'tenant-a'), false);
});

test('portal ticket create checks the bill against the resolved tenant and answers 400', () => {
  const route = read('../src/app/api/portal/tickets/route.ts');
  assert.match(route, /parseOptionalBillId\(raw\.paymentId\)/);
  assert.match(route, /getResidentBill\(tablesDB, config, tenant\.\$id, billId\.paymentId\)/);
  assert.match(route, /That bill is not one of yours\.'[\s\S]{0,80}status: 400/);
  // The stored link comes from the checked bill, not from the request body.
  assert.match(route, /paymentId: bill\.\$id, paymentPeriodSnapshot: bill\.period/);
});

test('portal bill routes resolve the tenant from the session and check ownership', () => {
  const list = read('../src/app/api/portal/payments/route.ts');
  const one = read('../src/app/api/portal/payments/[id]/route.ts');
  const helper = read('../src/lib/server/resident-bills.ts');
  for (const source of [list, one]) {
    assert.match(source, /requireResidentRequest\(request\)/);
    assert.match(source, /tenant\.\$id/);
  }
  assert.match(helper, /isBillOwnedByTenant\(row, tenantId\) \? toBillSummary\(row\) : null/);
  assert.match(helper, /rows\.filter\(\(row\) => isBillOwnedByTenant\(row, tenantId\)\)/);
});

// ---------- resident-safe summary ----------

test('bill summary hides proof file IDs, notes and the tenant link', () => {
  const summary = toBillSummary(
    paymentRow({
      proofFileId: 'file-secret',
      note: 'Billed 2026-11: Room A1 base 1500000',
      paidDate: '2026-11-03T00:00:00.000+00:00',
      method: 'transfer',
    })
  );
  assert.deepEqual(Object.keys(summary).sort(), [
    '$id',
    'amount',
    'dueDate',
    'hasProof',
    'method',
    'paidDate',
    'period',
  ]);
  assert.equal(summary.hasProof, true);
  assert.equal(summary.method, 'transfer');
  const json = JSON.stringify(summary);
  assert.doesNotMatch(json, /file-secret/);
  assert.doesNotMatch(json, /Room A1/);
  assert.doesNotMatch(json, /tenant-a/);
});

test('bill summary normalises unpaid bills and unknown methods', () => {
  const summary = toBillSummary(paymentRow({ paidDate: '  ', method: 'crypto' }));
  assert.equal(summary.paidDate, null);
  assert.equal(summary.method, null);
  assert.equal(summary.hasProof, false);
  assert.equal(summary.amount, 1500000);
});

test('bills sort newest period first', () => {
  const sorted = sortBillsNewestFirst([
    { period: '2026-09', dueDate: '2026-09-05' },
    { period: '2026-11', dueDate: '2026-11-05' },
    { period: '2026-10', dueDate: '2026-10-05' },
  ]);
  assert.deepEqual(
    sorted.map((bill) => bill.period),
    ['2026-11', '2026-10', '2026-09']
  );
});

// ---------- request parsing ----------

test('paymentId is optional and must look like a row ID', () => {
  assert.deepEqual(parseOptionalBillId(undefined), { ok: true, paymentId: null });
  assert.deepEqual(parseOptionalBillId(null), { ok: true, paymentId: null });
  assert.deepEqual(parseOptionalBillId('  '), { ok: true, paymentId: null });
  assert.deepEqual(parseOptionalBillId(' pay-1 '), { ok: true, paymentId: 'pay-1' });
  assert.equal(parseOptionalBillId(42).ok, false);
  assert.equal(parseOptionalBillId('../tenants').ok, false);
  assert.equal(parseOptionalBillId('x'.repeat(37)).ok, false);
  assert.equal(isValidBillId('6750f1a2c3d4e5f60718'), true);
  assert.equal(isValidBillId('_leading'), false);
});

// ---------- set, change, clear ----------

test('picker changes map to keep, set, change and clear', () => {
  const bills = [
    { $id: 'pay-1', period: '2026-11' },
    { $id: 'pay-2', period: '2026-10' },
  ];
  assert.equal(resolveBillChange(null, '', bills), undefined);
  assert.equal(resolveBillChange('pay-1', 'pay-1', bills), undefined);
  assert.deepEqual(resolveBillChange(null, 'pay-2', bills), {
    paymentId: 'pay-2',
    paymentPeriodSnapshot: '2026-10',
  });
  assert.deepEqual(resolveBillChange('pay-1', 'pay-2', bills), {
    paymentId: 'pay-2',
    paymentPeriodSnapshot: '2026-10',
  });
  assert.equal(resolveBillChange('pay-1', '', bills), null);
  // A bill outside the tenant's list is never newly linked.
  assert.equal(resolveBillChange(null, 'pay-other', bills), undefined);
});

// ---------- pinned card ----------

test('card falls back to the period snapshot when the bill was deleted', () => {
  assert.deepEqual(
    getTicketBillCardState({
      paymentId: 'pay-gone',
      paymentPeriodSnapshot: '2026-11',
      bill: null,
      isLoading: false,
    }),
    { kind: 'missing', label: 'Bill for 2026-11 no longer exists' }
  );
  assert.equal(missingBillLabel(null), 'This bill no longer exists');
});

test('card states for no bill, loading, found and load errors', () => {
  assert.deepEqual(
    getTicketBillCardState({
      paymentId: null,
      paymentPeriodSnapshot: null,
      bill: null,
      isLoading: false,
    }),
    { kind: 'none' }
  );
  assert.equal(
    getTicketBillCardState({
      paymentId: 'pay-1',
      paymentPeriodSnapshot: '2026-11',
      bill: undefined,
      isLoading: true,
    }).kind,
    'loading'
  );
  const bill = toBillSummary(paymentRow());
  assert.deepEqual(
    getTicketBillCardState({
      paymentId: 'pay-1',
      paymentPeriodSnapshot: '2026-11',
      bill,
      isLoading: false,
    }),
    { kind: 'found', bill }
  );
  assert.deepEqual(
    getTicketBillCardState({
      paymentId: 'pay-1',
      paymentPeriodSnapshot: '2026-11',
      bill: null,
      isLoading: false,
      isError: true,
    }),
    { kind: 'error', label: 'Could not load the bill for 2026-11.' }
  );
});

// ---------- category enum and labels ----------

test('billing is a ticket category with a label', () => {
  assert.ok(TICKET_CATEGORIES.includes('billing'));
  assert.equal(TICKET_CATEGORY_LABELS.billing, 'Payment / Bill Issue');
  for (const category of TICKET_CATEGORIES) {
    assert.equal(typeof TICKET_CATEGORY_LABELS[category], 'string', category);
  }
});

test('setup.mjs ticket category enum matches TICKET_CATEGORIES and syncs existing columns', () => {
  const setup = read('../scripts/setup.mjs');
  const match = setup.match(
    /key: 'category',\s*type: 'enum',\s*elements: \[([^\]]*)\],[\s\S]{0,200}?syncElements: true/
  );
  assert.ok(match, 'tickets.category enum with syncElements not found');
  const elements = [...match[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual(elements, [...TICKET_CATEGORIES]);
  assert.match(setup, /updateEnumColumn\(/);
  assert.match(setup, /key: 'paymentId', type: 'varchar', size: 64, required: false/);
  assert.match(setup, /key: 'paymentPeriodSnapshot', type: 'varchar', size: 7, required: false/);
  assert.match(setup, /key: 'idx_paymentId', type: 'key', attributes: \['paymentId'\]/);
});
