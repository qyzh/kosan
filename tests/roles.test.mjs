import test from 'node:test';
import assert from 'node:assert/strict';
import { getRoleCapabilities, ROLE_LABELS } from '../src/lib/roles.ts';

test('getRoleCapabilities grants full capabilities to admin', () => {
  const caps = getRoleCapabilities('admin');
  assert.deepEqual(caps, {
    role: 'admin',
    isAdmin: true,
    isStaff: false,
    canAccessDashboard: true,
    canManageRooms: true,
    canUpdateRoomStatus: true,
    canManageAddons: true,
    canViewTenants: true,
    canManageTenants: true,
    canMarkPaymentsPaid: true,
    canCreateOrDeletePayments: true,
    canRemoveStoredFiles: true,
    canCreateOrUpdateTickets: true,
    canDeleteTickets: true,
    canPostAnnouncements: true,
    canManageAllAnnouncements: true,
  });
});

test('getRoleCapabilities scopes penjaga_kos (staff) to operational permissions', () => {
  const caps = getRoleCapabilities('staff');
  assert.equal(caps.role, 'staff');
  assert.equal(caps.isAdmin, false);
  assert.equal(caps.isStaff, true);
  assert.equal(caps.canAccessDashboard, true);
  assert.equal(caps.canUpdateRoomStatus, true);
  assert.equal(caps.canViewTenants, true);
  assert.equal(caps.canMarkPaymentsPaid, true);
  assert.equal(caps.canCreateOrUpdateTickets, true);
  assert.equal(caps.canPostAnnouncements, true);

  // Admin-only mutations remain disabled for penjaga_kos
  assert.equal(caps.canManageRooms, false);
  assert.equal(caps.canManageAddons, false);
  assert.equal(caps.canManageTenants, false);
  assert.equal(caps.canCreateOrDeletePayments, false);
  assert.equal(caps.canRemoveStoredFiles, false);
  assert.equal(caps.canDeleteTickets, false);
  assert.equal(caps.canManageAllAnnouncements, false);
});

test('getRoleCapabilities denies dashboard and admin capabilities for tenant and null', () => {
  for (const role of ['tenant', null]) {
    const caps = getRoleCapabilities(role);
    assert.equal(caps.role, role);
    assert.equal(caps.isAdmin, false);
    assert.equal(caps.isStaff, false);
    assert.equal(caps.canAccessDashboard, false);
    assert.equal(caps.canManageRooms, false);
    assert.equal(caps.canUpdateRoomStatus, false);
    assert.equal(caps.canManageAddons, false);
    assert.equal(caps.canViewTenants, false);
    assert.equal(caps.canManageTenants, false);
    assert.equal(caps.canMarkPaymentsPaid, false);
    assert.equal(caps.canCreateOrDeletePayments, false);
    assert.equal(caps.canRemoveStoredFiles, false);
    assert.equal(caps.canCreateOrUpdateTickets, role === 'tenant');
    assert.equal(caps.canDeleteTickets, false);
    assert.equal(caps.canPostAnnouncements, false);
    assert.equal(caps.canManageAllAnnouncements, false);
  }
});

test('ROLE_LABELS defines human-readable labels for all 3 roles', () => {
  assert.equal(ROLE_LABELS.admin, 'Admin');
  assert.equal(ROLE_LABELS.staff, 'Penjaga Kos');
  assert.equal(ROLE_LABELS.tenant, 'Penghuni');
});
