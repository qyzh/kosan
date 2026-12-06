import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AVATAR_FALLBACK_TONES,
  AVATAR_MAX_BYTES,
  getAvatarFallbackTone,
  getAvatarInitials,
  isAvatarFileId,
  validateAvatarFile,
} from '../src/lib/avatar.ts';

function avatarFile(name, type, size) {
  return new File([new Uint8Array(Math.max(size, 1))], name, { type });
}

test('validateAvatarFile accepts jpg, png, and webp within the size limit', () => {
  for (const [name, type] of [
    ['foto.jpg', 'image/jpeg'],
    ['foto.png', 'image/png'],
    ['foto.webp', 'image/webp'],
  ]) {
    assert.equal(validateAvatarFile(avatarFile(name, type, 1024)), null);
  }
  assert.equal(validateAvatarFile(avatarFile('foto.png', 'image/png', AVATAR_MAX_BYTES)), null);
});

test('validateAvatarFile rejects bad type, oversized, and empty files', () => {
  assert.match(validateAvatarFile(avatarFile('foto.gif', 'image/gif', 1024)) ?? '', /JPG/);
  assert.match(validateAvatarFile(avatarFile('foto.bmp', 'image/png', 1024)) ?? '', /file name/);
  assert.match(validateAvatarFile(avatarFile('foto.png', 'image/png', AVATAR_MAX_BYTES + 1)) ?? '', /2 MB/);
  assert.match(
    validateAvatarFile(new File([], 'foto.png', { type: 'image/png' })) ?? '',
    /empty/
  );
});

test('isAvatarFileId accepts only safe Appwrite-style ids', () => {
  assert.equal(isAvatarFileId('68f0a1b2c3d4e5f6a7b8'), true);
  assert.equal(isAvatarFileId('  avatar_01-abc  '), true);
  assert.equal(isAvatarFileId(''), false);
  assert.equal(isAvatarFileId(null), false);
  assert.equal(isAvatarFileId('../etc/passwd'), false);
  assert.equal(isAvatarFileId('a'.repeat(65)), false);
});

test('getAvatarInitials derives initials from names and emails', () => {
  assert.equal(getAvatarInitials('Budi Santoso'), 'BS');
  assert.equal(getAvatarInitials('  budi.santoso@example.com '), 'BS');
  assert.equal(getAvatarInitials('Admin'), 'A');
  assert.equal(getAvatarInitials(''), '?');
  assert.equal(getAvatarInitials(null), '?');
});

test('getAvatarFallbackTone is deterministic and theme-token based', () => {
  assert.deepEqual(AVATAR_FALLBACK_TONES, ['ink', 'paper', 'graphite', 'hatched']);
  assert.equal(getAvatarFallbackTone('budi'), getAvatarFallbackTone('budi'));
  assert.ok(AVATAR_FALLBACK_TONES.includes(getAvatarFallbackTone('budi')));
  assert.ok(AVATAR_FALLBACK_TONES.includes(getAvatarFallbackTone('')));
});
