/**
 * Pure avatar helpers shared by the upload UI and the Avatar primitive.
 * Kept free of Appwrite imports so node:test can exercise them directly.
 */

export const AVATAR_MAX_BYTES = 2 * 1024 * 1024; // 2 MiB
export const AVATAR_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const AVATAR_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp'] as const;
export const AVATAR_ACCEPT = 'image/jpeg,image/png,image/webp';
export const AVATAR_FILE_ID_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/;

export const AVATAR_FALLBACK_TONES = [
  'brand',
  'info',
  'success',
  'warning',
  'secondary',
  'accent',
] as const;

export type AvatarFallbackTone = (typeof AVATAR_FALLBACK_TONES)[number];

/** Returns a user-facing error string, or null when the file is a valid avatar. */
export function validateAvatarFile(file: File): string | null {
  if (file.size <= 0) {
    return 'The selected image is empty.';
  }
  if (file.size > AVATAR_MAX_BYTES) {
    return 'Avatar image must be 2 MB or smaller.';
  }
  if (!AVATAR_MIME_TYPES.includes(file.type as (typeof AVATAR_MIME_TYPES)[number])) {
    return 'Avatar must be a JPG, PNG, or WEBP image.';
  }
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (!AVATAR_EXTENSIONS.includes(ext as (typeof AVATAR_EXTENSIONS)[number])) {
    return 'Avatar file name must end with .jpg, .jpeg, .png, or .webp.';
  }
  return null;
}

export function isAvatarFileId(value: unknown): value is string {
  return typeof value === 'string' && AVATAR_FILE_ID_REGEX.test(value.trim());
}

/** Builds up to two uppercase initials from a display name or email address. */
export function getAvatarInitials(value: string | null | undefined): string {
  const parts = (value ?? '')
    .trim()
    .split(/[\s._@-]+/)
    .filter(Boolean);
  if (parts.length === 0) return '?';
  const first = parts[0]?.charAt(0) ?? '';
  const second = parts.length > 1 ? (parts[1]?.charAt(0) ?? '') : '';
  return `${first}${second}`.toUpperCase() || '?';
}

/** Deterministic fallback tone for a given avatar seed. */
export function getAvatarFallbackTone(seed: string | null | undefined): AvatarFallbackTone {
  const text = (seed ?? '').toLowerCase();
  let hash = 0;
  for (let index = 0; index < text.length; index += 1) {
    hash = (hash * 31 + text.charCodeAt(index)) % 100000;
  }
  return AVATAR_FALLBACK_TONES[hash % AVATAR_FALLBACK_TONES.length] ?? 'brand';
}
