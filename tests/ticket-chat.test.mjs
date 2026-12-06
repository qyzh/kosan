import test from 'node:test';
import assert from 'node:assert/strict';
import { getTicketLastActivity, isTicketWaitingOnAdmin } from '../src/lib/types.ts';

function ticket(overrides = {}) {
  return {
    $id: 'ticket-1',
    $createdAt: '2026-12-01T00:00:00.000Z',
    $updatedAt: '2026-12-01T00:00:00.000Z',
    reporterUserId: 'resident-1',
    category: 'repair',
    title: 'Leaking faucet',
    description: 'The bathroom faucet keeps dripping.',
    priority: 'medium',
    status: 'open',
    ...overrides,
  };
}

test('isTicketWaitingOnAdmin requires an active ticket and a resident as last responder', () => {
  assert.equal(isTicketWaitingOnAdmin(ticket({ lastResponderRole: 'tenant' })), true);
  assert.equal(
    isTicketWaitingOnAdmin(ticket({ status: 'in_progress', lastResponderRole: 'tenant' })),
    true
  );
  assert.equal(
    isTicketWaitingOnAdmin(ticket({ status: 'resolved', lastResponderRole: 'tenant' })),
    false
  );
  assert.equal(
    isTicketWaitingOnAdmin(ticket({ status: 'closed', lastResponderRole: 'tenant' })),
    false
  );
  assert.equal(isTicketWaitingOnAdmin(ticket({ lastResponderRole: 'admin' })), false);
  assert.equal(isTicketWaitingOnAdmin(ticket()), false);
});

test('getTicketLastActivity prefers chat activity, then row update, then creation', () => {
  const base = ticket();
  assert.equal(getTicketLastActivity(base), base.$updatedAt);
  assert.equal(
    getTicketLastActivity({ ...base, lastMessageAt: '2026-12-02T10:00:00.000Z' }),
    '2026-12-02T10:00:00.000Z'
  );
});
