import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STAFF_PAYMENT_FIELDS,
  STAFF_ROOM_FIELDS,
  sanitizeStaffPaymentUpdate,
  sanitizeStaffRoomUpdate,
} from '../src/lib/operator-edit-policy.ts';

test('staff room whitelist is exactly status and note', () => {
  assert.deepEqual([...STAFF_ROOM_FIELDS], ['status', 'note']);
});

test('sanitizeStaffRoomUpdate accepts status and note', () => {
  assert.deepEqual(sanitizeStaffRoomUpdate({ status: 'maintenance', note: '  AC leak ' }), {
    ok: true,
    data: { status: 'maintenance', note: 'AC leak' },
  });
  assert.deepEqual(sanitizeStaffRoomUpdate({ note: '' }), { ok: true, data: { note: null } });
  assert.deepEqual(sanitizeStaffRoomUpdate({ note: null }), { ok: true, data: { note: null } });
});

test('sanitizeStaffRoomUpdate rejects rent and other spec fields with 403', () => {
  for (const key of ['pricePerMonth', 'number', 'floor', 'type', 'facilities', '$permissions']) {
    const result = sanitizeStaffRoomUpdate({ status: 'empty', [key]: 1 });
    assert.equal(result.ok, false, key);
    assert.equal(result.status, 403, key);
    assert.equal(result.field, key);
  }
});

test('sanitizeStaffRoomUpdate rejects bad values and empty bodies', () => {
  assert.equal(sanitizeStaffRoomUpdate({ status: 'demolished' }).status, 400);
  assert.equal(sanitizeStaffRoomUpdate({ note: 42 }).status, 400);
  assert.equal(sanitizeStaffRoomUpdate({ note: 'x'.repeat(2001) }).status, 400);
  assert.equal(sanitizeStaffRoomUpdate({}).status, 400);
  assert.equal(sanitizeStaffRoomUpdate(null).status, 400);
  assert.equal(sanitizeStaffRoomUpdate(['status']).status, 400);
});

test('staff payment whitelist excludes billing fields', () => {
  for (const key of ['amount', 'tenant', 'period', 'dueDate']) {
    assert.equal(STAFF_PAYMENT_FIELDS.includes(key), false, key);
  }
});

test('sanitizeStaffPaymentUpdate accepts mark-paid settlement fields', () => {
  const result = sanitizeStaffPaymentUpdate(
    { paidDate: '2026-12-04', method: 'transfer', note: 'BCA', proofFileId: 'abc123' },
    { proofFileId: null }
  );
  assert.deepEqual(result, {
    ok: true,
    data: { paidDate: '2026-12-04', method: 'transfer', note: 'BCA', proofFileId: 'abc123' },
  });
});

test('sanitizeStaffPaymentUpdate allows clearing paid date and method', () => {
  assert.deepEqual(sanitizeStaffPaymentUpdate({ paidDate: null, method: '' }, {}), {
    ok: true,
    data: { paidDate: null, method: null },
  });
});

test('sanitizeStaffPaymentUpdate rejects billed amount and billing fields with 403', () => {
  for (const key of ['amount', 'tenant', 'period', 'dueDate', '$id']) {
    const result = sanitizeStaffPaymentUpdate({ paidDate: '2026-12-04', [key]: 1 }, {});
    assert.equal(result.ok, false, key);
    assert.equal(result.status, 403, key);
    assert.equal(result.field, key);
  }
});

test('sanitizeStaffPaymentUpdate validates dates, methods, and file ids', () => {
  assert.equal(sanitizeStaffPaymentUpdate({ paidDate: '2026-13-40' }, {}).status, 400);
  assert.equal(sanitizeStaffPaymentUpdate({ paidDate: 'yesterday' }, {}).status, 400);
  assert.equal(
    sanitizeStaffPaymentUpdate({ paidDate: '2026-12-04T10:00:00.000+00:00' }, {}).ok,
    true
  );
  assert.equal(sanitizeStaffPaymentUpdate({ method: 'crypto' }, {}).status, 400);
  assert.equal(sanitizeStaffPaymentUpdate({ proofFileId: '../etc' }, {}).status, 400);
  assert.equal(sanitizeStaffPaymentUpdate({ proofFileId: 'x'.repeat(37) }, {}).status, 400);
});

test('sanitizeStaffPaymentUpdate lets staff attach or replace proofs but not detach them', () => {
  assert.deepEqual(sanitizeStaffPaymentUpdate({ proofFileId: 'new1' }, { proofFileId: 'old1' }), {
    ok: true,
    data: { proofFileId: 'new1' },
  });
  // Unchanged proof is dropped from the write.
  assert.deepEqual(sanitizeStaffPaymentUpdate({ proofFileId: 'old1' }, { proofFileId: 'old1' }), {
    ok: true,
    data: {},
  });
  const detach = sanitizeStaffPaymentUpdate({ proofFileId: null }, { proofFileId: 'old1' });
  assert.equal(detach.ok, false);
  assert.equal(detach.status, 403);
  assert.deepEqual(sanitizeStaffPaymentUpdate({ proofFileId: null }, { proofFileId: null }), {
    ok: true,
    data: {},
  });
});
