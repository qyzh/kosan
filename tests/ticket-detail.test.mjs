import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// There is no React test renderer in this project, so guard the exact hook
// wiring that caused the resident portal toast with a source-level check.
const source = readFileSync(
  new URL('../src/components/tickets/ticket-detail.tsx', import.meta.url),
  'utf8'
);

test('ticket detail only queries rooms and tenants in operator mode', () => {
  assert.match(source, /useRooms\(isOperator\)/);
  assert.match(source, /useTenants\(isOperator\)/);
  assert.doesNotMatch(source, /\buseRooms\(\)/);
  assert.doesNotMatch(source, /\buseTenants\(\)/);
});

test('resident ticket detail falls back to the signed-in tenant profile', () => {
  assert.match(source, /tenantProfile/);
  assert.match(source, /\[tenantProfile\]/);
  // Room numbers must come from stored snapshots when rooms cannot be listed.
  assert.match(source, /ticket\.roomNumberSnapshot/);
});
