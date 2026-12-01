import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLoginId,
  deriveDefaultHandleBase,
  generateRandomTag,
  HANDLE_TAG_REGEX,
  isEmailIdentifier,
  isValidHandleBase,
  isValidLoginId,
  normalizeLoginId,
  parseLoginId,
} from './user-handles.ts';

test('normalizeLoginId trims and lowercases', () => {
  assert.equal(normalizeLoginId('  Budi.Santoso#482  '), 'budi.santoso#482');
  assert.equal(normalizeLoginId('\tAdmin_01#007\n'), 'admin_01#007');
});

test('isEmailIdentifier detects @ in trimmed input', () => {
  assert.equal(isEmailIdentifier('admin@kosan.local'), true);
  assert.equal(isEmailIdentifier('  budi@example.com '), true);
  assert.equal(isEmailIdentifier('budi#482'), false);
  assert.equal(isEmailIdentifier(''), false);
});

test('isValidHandleBase enforces length, charset, and leading alphanumeric', () => {
  assert.equal(isValidHandleBase('ab'), true);
  assert.equal(isValidHandleBase('budi.santoso_1-a'), true);
  assert.equal(isValidHandleBase('A1'), true);
  assert.equal(isValidHandleBase('a'.repeat(24)), true);

  assert.equal(isValidHandleBase('a'), false);
  assert.equal(isValidHandleBase('a'.repeat(25)), false);
  assert.equal(isValidHandleBase('.budi'), false);
  assert.equal(isValidHandleBase('-budi'), false);
  assert.equal(isValidHandleBase('_budi'), false);
  assert.equal(isValidHandleBase('budi@kos'), false);
  assert.equal(isValidHandleBase('budi#123'), false);
});

test('isValidLoginId and parseLoginId validate <handle>#<3-digits>', () => {
  assert.equal(isValidLoginId('budi#482'), true);
  assert.equal(isValidLoginId('  Budi.01#000 '), true);
  assert.equal(isValidLoginId('budi#12'), false);
  assert.equal(isValidLoginId('budi#1234'), false);
  assert.equal(isValidLoginId('budi'), false);
  assert.equal(isValidLoginId('a#123'), false);

  assert.deepEqual(parseLoginId('  Budi.Kos#007 '), {
    handleBase: 'budi.kos',
    tag: '007',
    loginId: 'budi.kos#007',
  });
  assert.equal(parseLoginId('invalid#12'), null);
});

test('deriveDefaultHandleBase sanitizes email local parts and handles edge cases', () => {
  assert.equal(deriveDefaultHandleBase('Budi.Santoso@gmail.com'), 'budi.santoso');
  assert.equal(deriveDefaultHandleBase('siti+kosan@example.co.id'), 'siti-kosan');
  assert.equal(deriveDefaultHandleBase('...admin@kosan.local'), 'admin');
  assert.equal(deriveDefaultHandleBase('a@kosan.local'), 'user');
  assert.equal(deriveDefaultHandleBase('___@kosan.local'), 'user');
  assert.equal(deriveDefaultHandleBase(''), 'user');
  assert.equal(
    deriveDefaultHandleBase('verylongresidentnameexceedinglimit@example.com'),
    'verylongresidentnameexce'
  );
});

test('generateRandomTag always returns 3 digits 000-999', () => {
  for (let i = 0; i < 50; i += 1) {
    const tag = generateRandomTag();
    assert.match(tag, HANDLE_TAG_REGEX);
    assert.equal(tag.length, 3);
  }
});

test('buildLoginId builds normalized handle#tag and rejects invalid inputs', () => {
  assert.equal(buildLoginId('  Budi.Kos ', '042'), 'budi.kos#042');
  assert.match(buildLoginId('siti'), /^siti#\d{3}$/);
  assert.throws(() => buildLoginId('a', '123'));
  assert.throws(() => buildLoginId('budi', '12'));
  assert.throws(() => buildLoginId('budi', 'abc'));
});
