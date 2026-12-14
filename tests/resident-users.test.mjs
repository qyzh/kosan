import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateCreateResidentAccountInput,
  validateResidentLookupQuery,
} from '../src/lib/resident-user-validation.ts';

test('validateResidentLookupQuery accepts user ids and normalizes emails', () => {
  assert.deepEqual(validateResidentLookupQuery('  abc123  '), {
    ok: true,
    kind: 'userId',
    value: 'abc123',
  });
  assert.deepEqual(validateResidentLookupQuery(' Budi@Example.COM '), {
    ok: true,
    kind: 'email',
    value: 'budi@example.com',
  });
});

test('validateResidentLookupQuery accepts sign-in handles and normalizes case', () => {
  assert.deepEqual(validateResidentLookupQuery(' Wow#555 '), {
    ok: true,
    kind: 'loginId',
    value: 'wow#555',
  });
});

test('validateResidentLookupQuery explains malformed handles', () => {
  const result = validateResidentLookupQuery('wow#55');
  assert.equal(result.ok, false);
  assert.match(result.error, /handle/i);
});

test('validateResidentLookupQuery rejects empty and malformed input', () => {
  assert.equal(validateResidentLookupQuery('   ').ok, false);
  assert.equal(validateResidentLookupQuery('not an id!').ok, false);
  assert.equal(validateResidentLookupQuery('a@b').ok, false);
  assert.equal(validateResidentLookupQuery('-bad').ok, false);
});

test('validateCreateResidentAccountInput accepts valid payload and falls back name', () => {
  const result = validateCreateResidentAccountInput({
    name: '',
    email: ' Budi@Example.com ',
    password: 'secret-pass-1',
    loginId: ' Budi#482 ',
  });
  assert.equal(result.ok, true);
  assert.deepEqual(result.data, {
    name: 'budi',
    email: 'budi@example.com',
    password: 'secret-pass-1',
    loginId: 'budi#482',
  });

  const noHandle = validateCreateResidentAccountInput({
    name: 'Siti',
    email: 'siti@example.com',
    password: '12345678',
  });
  assert.equal(noHandle.ok, true);
  assert.equal(noHandle.data.loginId, null);
});

test('validateCreateResidentAccountInput reports field errors', () => {
  const badEmail = validateCreateResidentAccountInput({ email: 'nope', password: '12345678' });
  assert.equal(badEmail.ok, false);
  assert.equal(badEmail.field, 'email');

  const shortPass = validateCreateResidentAccountInput({
    email: 'a@b.co',
    password: '1234567',
  });
  assert.equal(shortPass.ok, false);
  assert.equal(shortPass.field, 'password');

  const badHandle = validateCreateResidentAccountInput({
    email: 'a@b.co',
    password: '12345678',
    loginId: 'budi',
  });
  assert.equal(badHandle.ok, false);
  assert.equal(badHandle.field, 'loginId');
});
