import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// `setup.mjs --dry-run` prints the exact table permissions that `npm run setup`
// applies with updateTable, without touching Appwrite.
const script = fileURLToPath(new URL('../scripts/setup.mjs', import.meta.url));
const run = spawnSync(process.execPath, [script, '--dry-run'], { encoding: 'utf8' });
assert.equal(run.status, 0, run.stderr);
const plan = JSON.parse(run.stdout);
const permissionsOf = (id) => plan.tables.find((t) => t.id === id)?.permissions;

test('tickets: no direct create for signed-in users', () => {
  const perms = permissionsOf('tickets');
  assert.ok(perms, 'tickets table is in the setup plan');
  // Residents must go through POST /api/portal/tickets, which resolves the
  // tenant, room and reporter server-side. A client-SDK create would let a
  // resident forge those fields.
  assert.ok(!perms.includes('create("users")'));
  assert.ok(perms.includes('create("team:kos-admin")'));
  assert.ok(perms.includes('create("team:kos-staff")'));
  assert.ok(perms.includes('update("team:kos-staff")'));
  assert.ok(!perms.includes('delete("team:kos-staff")'));
});

test('ticket_messages: no direct create for signed-in users', () => {
  const perms = permissionsOf('ticket_messages');
  assert.ok(perms, 'ticket_messages table is in the setup plan');
  assert.ok(!perms.includes('create("users")'));
  assert.ok(perms.includes('create("team:kos-admin")'));
  assert.ok(perms.includes('create("team:kos-staff")'));
  assert.ok(!perms.includes('delete("team:kos-staff")'));
});

test('no table other than user_handles grants create to all signed-in users', () => {
  const open = plan.tables
    .filter((t) => t.permissions.includes('create("users")'))
    .map((t) => t.id);
  assert.deepEqual(open, ['user_handles']);
});
