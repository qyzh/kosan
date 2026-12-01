export const HANDLE_BASE_MIN_LENGTH = 2;
export const HANDLE_BASE_MAX_LENGTH = 24;
export const HANDLE_TAG_LENGTH = 3;

export const HANDLE_BASE_REGEX = /^[a-z0-9][a-z0-9._-]{1,23}$/;
export const HANDLE_TAG_REGEX = /^\d{3}$/;
export const LOGIN_ID_REGEX = /^[a-z0-9][a-z0-9._-]{1,23}#\d{3}$/;

export interface ParsedLoginId {
  handleBase: string;
  tag: string;
  loginId: string;
}

/**
 * Normalizes an identifier or handle string by trimming whitespace and lowercasing.
 */
export function normalizeLoginId(value: string): string {
  return value.trim().toLowerCase();
}

/**
 * Returns true when the login identifier looks like an email address rather than a User ID.
 */
export function isEmailIdentifier(value: string): boolean {
  return value.trim().includes('@');
}

/**
 * Validates the handle base (2-24 chars, lowercase a-z0-9._-, starting with alphanumeric).
 */
export function isValidHandleBase(value: string): boolean {
  return HANDLE_BASE_REGEX.test(normalizeLoginId(value));
}

/**
 * Validates a full `<handle>#<3-digits>` login ID.
 */
export function isValidLoginId(value: string): boolean {
  return LOGIN_ID_REGEX.test(normalizeLoginId(value));
}

/**
 * Parses and normalizes `<handle>#<3-digits>`. Returns null if invalid.
 */
export function parseLoginId(value: string): ParsedLoginId | null {
  const normalized = normalizeLoginId(value);
  if (!LOGIN_ID_REGEX.test(normalized)) {
    return null;
  }
  const hashIndex = normalized.lastIndexOf('#');
  const handleBase = normalized.slice(0, hashIndex);
  const tag = normalized.slice(hashIndex + 1);
  return {
    handleBase,
    tag,
    loginId: normalized,
  };
}

/**
 * Derives a valid default handle base from the local part of an email address.
 * Falls back to `'user'` when the sanitized local part is shorter than 2 characters.
 */
export function deriveDefaultHandleBase(email: string): string {
  const trimmed = email.trim().toLowerCase();
  const atIndex = trimmed.indexOf('@');
  const localPart = atIndex >= 0 ? trimmed.slice(0, atIndex) : trimmed;

  const sanitized = localPart
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^[^a-z0-9]+/, '')
    .replace(/[._-]+$/, '')
    .slice(0, HANDLE_BASE_MAX_LENGTH);

  if (!HANDLE_BASE_REGEX.test(sanitized)) {
    return 'user';
  }
  return sanitized;
}

/**
 * Generates a random zero-padded 3-digit tag (`000`–`999`).
 */
export function generateRandomTag(): string {
  return String(Math.floor(Math.random() * 1000)).padStart(HANDLE_TAG_LENGTH, '0');
}

/**
 * Builds a normalized `<handle>#<3-digits>` login ID and validates both parts.
 */
export function buildLoginId(handleBase: string, tag: string = generateRandomTag()): string {
  const normalizedHandle = normalizeLoginId(handleBase);
  if (!HANDLE_BASE_REGEX.test(normalizedHandle)) {
    throw new Error(
      'Handle must be 2–24 characters using a–z, 0–9, dots, underscores, or hyphens, starting with a letter or number.'
    );
  }

  const trimmedTag = tag.trim();
  if (!HANDLE_TAG_REGEX.test(trimmedTag)) {
    throw new Error('Tag must be exactly 3 digits (000–999).');
  }

  return `${normalizedHandle}#${trimmedTag}`;
}
