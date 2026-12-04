import test from 'node:test';
import assert from 'node:assert/strict';
import { AppwriteException } from 'appwrite';
import { isTicketChatUnavailableError, parseAppError } from '../src/lib/errors.ts';

test('parseAppError maps 409 conflicts to context-specific field and guidance', () => {
  const roomConflict = parseAppError(new AppwriteException('Duplicate', 409), {
    context: 'room',
  });
  assert.equal(roomConflict.kind, 'CONFLICT');
  assert.equal(roomConflict.field, 'number');
  assert.equal(roomConflict.isNoAccess, false);
  assert.match(roomConflict.message, /room number already exists/i);

  const addonConflict = parseAppError(new AppwriteException('Duplicate', 409), {
    context: 'addon',
  });
  assert.equal(addonConflict.field, 'name');

  const paymentConflict = parseAppError(new AppwriteException('Duplicate', 409), {
    context: 'payment',
  });
  assert.match(paymentConflict.message, /billing period already exists/i);
});

test('parseAppError maps delete restrictions clearly by context', () => {
  const tenantRestricted = parseAppError(new AppwriteException('Restrict error', 400), {
    context: 'tenant-delete',
  });
  assert.equal(tenantRestricted.kind, 'DELETE_RESTRICTED');
  assert.match(tenantRestricted.actionHint ?? '', /Moved Out/);

  const roomRestricted = parseAppError(new AppwriteException('Restrict error', 400), {
    context: 'room-delete',
  });
  assert.equal(roomRestricted.kind, 'DELETE_RESTRICTED');
  assert.match(roomRestricted.message, /tenant is still assigned/i);

  const rowDeleteRestricted403 = parseAppError(
    new AppwriteException(
      'Row cannot be deleted because it is referenced by another row.',
      403,
      'row_delete_restricted'
    ),
    { context: 'tenant-delete' }
  );
  assert.equal(rowDeleteRestricted403.kind, 'DELETE_RESTRICTED');
  assert.equal(rowDeleteRestricted403.isNoAccess, false);
  assert.match(rowDeleteRestricted403.actionHint ?? '', /Moved Out/);
});

test('parseAppError clearly distinguishes session expiry, no access, and disabled account', () => {
  const expired = parseAppError(
    new AppwriteException('User (role: guests) missing scopes (["account"])', 401, 'general_unauthorized_scope')
  );
  assert.equal(expired.kind, 'SESSION_EXPIRED');
  assert.equal(expired.isNoAccess, true);

  const permissionDenied401 = parseAppError(
    new AppwriteException('Permissions must be one of: (team:kos-admin)', 401, 'user_unauthorized')
  );
  assert.equal(permissionDenied401.kind, 'NO_ACCESS');
  assert.equal(permissionDenied401.title, 'Permission denied');
  assert.equal(permissionDenied401.isNoAccess, true);

  const forbidden = parseAppError(new AppwriteException('Forbidden', 403, 'user_unauthorized'));
  assert.equal(forbidden.kind, 'NO_ACCESS');
  assert.equal(forbidden.isNoAccess, true);
  assert.match(forbidden.actionHint ?? '', /kos-admin/);

  const disabled = parseAppError(new AppwriteException('Blocked', 401, 'user_blocked'));
  assert.equal(disabled.kind, 'ACCOUNT_DISABLED');
  assert.equal(disabled.isNoAccess, true);
});

test('isTicketChatUnavailableError treats missing or denied chat as empty but keeps session failures', () => {
  assert.equal(
    isTicketChatUnavailableError(
      new AppwriteException('The current user is not authorized', 401, 'user_unauthorized')
    ),
    true
  );
  assert.equal(isTicketChatUnavailableError(new AppwriteException('Forbidden', 403)), true);
  assert.equal(
    isTicketChatUnavailableError(
      new AppwriteException('Table not found', 404, 'table_not_found')
    ),
    true
  );
  assert.equal(
    isTicketChatUnavailableError(
      new AppwriteException('Missing attribute', 400, 'attribute_not_found')
    ),
    true
  );

  // An expired/invalid session must still surface instead of looking like an empty chat.
  assert.equal(
    isTicketChatUnavailableError(
      new AppwriteException('Invalid token', 401, 'user_invalid_token')
    ),
    false
  );
  assert.equal(isTicketChatUnavailableError(new Error('Network down')), false);
});

test('parseAppError handles validation, rate limit, and network errors cleanly', () => {
  const validation = parseAppError(new AppwriteException('Invalid dueDay value', 400));
  assert.equal(validation.kind, 'VALIDATION');
  assert.equal(validation.message, 'Invalid dueDay value');

  const rateLimited = parseAppError(
    new AppwriteException('Rate limit exceeded', 429, 'general_rate_limit_exceeded')
  );
  assert.equal(rateLimited.kind, 'RATE_LIMITED');

  const network = parseAppError(new TypeError('Failed to fetch'));
  assert.equal(network.kind, 'NETWORK');
});

test('parseAppError distinguishes missing Appwrite tables from missing rows', () => {
  const missingHandleTable = parseAppError(
    new AppwriteException('Table with the requested ID could not be found.', 404, 'table_not_found'),
    { context: 'handle' }
  );
  assert.equal(missingHandleTable.kind, 'NOT_FOUND');
  assert.equal(missingHandleTable.title, 'User ID table not ready');
  assert.match(missingHandleTable.actionHint ?? '', /npm run setup/);

  const missingRow = parseAppError(
    new AppwriteException('Row with the requested ID could not be found.', 404, 'row_not_found'),
    { context: 'room' }
  );
  assert.equal(missingRow.title, 'Record not found');
});
