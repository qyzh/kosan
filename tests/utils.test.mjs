import test from 'node:test';
import assert from 'node:assert/strict';
import { AppwriteException } from 'appwrite';
import { getAppwriteErrorMessage } from '../src/lib/utils.ts';

test('getAppwriteErrorMessage maps 401 login error types accurately', () => {
  assert.equal(
    getAppwriteErrorMessage(
      new AppwriteException('Invalid credentials', 401, 'user_invalid_credentials')
    ),
    'Invalid email/User ID or password. Please check your credentials.'
  );

  assert.equal(
    getAppwriteErrorMessage(new AppwriteException('User blocked', 401, 'user_blocked')),
    'This account is disabled. Please contact the kosan admin.'
  );

  assert.equal(
    getAppwriteErrorMessage(new AppwriteException('Invalid token', 401, 'user_invalid_token')),
    'Login token is invalid or expired. Please try signing in again.'
  );

  assert.equal(
    getAppwriteErrorMessage(
      new AppwriteException('Session already exists', 401, 'user_session_already_exists')
    ),
    'Another session is already active. Please try signing in again.'
  );
});

test('getAppwriteErrorMessage falls back to generic unauthorized message for other 401 types', () => {
  for (const type of ['general_unauthorized_scope', 'user_unauthorized', '']) {
    assert.equal(
      getAppwriteErrorMessage(new AppwriteException('Unauthorized', 401, type)),
      'Your session has expired or you do not have permission for this action.'
    );
  }
});

test('getAppwriteErrorMessage preserves non-401 Appwrite and generic error handling', () => {
  assert.equal(
    getAppwriteErrorMessage(new AppwriteException('Duplicate', 409, 'document_already_exists')),
    'A record with the same unique value already exists.'
  );
  assert.equal(
    getAppwriteErrorMessage(new AppwriteException('Forbidden', 403, 'user_unauthorized')),
    'Access denied. Ensure your account belongs to the kos-admin team.'
  );
  assert.equal(
    getAppwriteErrorMessage(new AppwriteException('Not found', 404, 'document_not_found')),
    'The requested record could not be found.'
  );
  assert.equal(
    getAppwriteErrorMessage(new AppwriteException('Rate limit exceeded', 429, 'general_rate_limit_exceeded')),
    'Rate limit exceeded'
  );
  assert.equal(getAppwriteErrorMessage(new Error('Network down')), 'Network down');
  assert.equal(getAppwriteErrorMessage('unknown', 'Custom fallback'), 'Custom fallback');
});
