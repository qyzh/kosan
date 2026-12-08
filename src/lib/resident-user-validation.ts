export interface VerifiedResidentUser {
  $id: string;
  name: string;
  email: string;
  status: boolean;
  loginId: string | null;
  isAdmin: boolean;
  isStaff: boolean;
  linkedTenant: { id: string; name: string } | null;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USER_ID_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/;
const LOGIN_ID_REGEX = /^[a-z0-9][a-z0-9._-]{1,23}#\d{3}$/;

export type ResidentLookupResult =
  | { ok: true; kind: 'email' | 'userId' | 'loginId'; value: string }
  | { ok: false; error: string };

export function validateResidentLookupQuery(raw: string): ResidentLookupResult {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) {
    return { ok: false, error: 'Enter an email, a sign-in handle, or an account ID.' };
  }

  if (trimmed.includes('#')) {
    const handle = trimmed.toLowerCase();
    if (!LOGIN_ID_REGEX.test(handle)) {
      return {
        ok: false,
        error: 'Sign-in handles look like name#123 (e.g. budi#482).',
      };
    }
    return { ok: true, kind: 'loginId', value: handle };
  }

  if (trimmed.includes('@')) {
    if (!EMAIL_REGEX.test(trimmed)) {
      return { ok: false, error: 'Enter a valid email address.' };
    }
    return { ok: true, kind: 'email', value: trimmed.toLowerCase() };
  }

  if (!USER_ID_REGEX.test(trimmed)) {
    return {
      ok: false,
      error: 'Enter an email, a sign-in handle like budi#482, or an account ID.',
    };
  }
  return { ok: true, kind: 'userId', value: trimmed };
}

export type CreateResidentField = 'email' | 'password' | 'loginId' | 'name';

export type CreateResidentValidation =
  | {
      ok: true;
      data: { name: string; email: string; password: string; loginId: string | null };
    }
  | { ok: false; error: string; field?: CreateResidentField };

export function validateCreateResidentAccountInput(input: {
  name?: string;
  email?: string;
  password?: string;
  loginId?: string;
}): CreateResidentValidation {
  const email = (input.email ?? '').trim().toLowerCase();
  if (!email) {
    return { ok: false, error: 'Login email is required.', field: 'email' };
  }
  if (!EMAIL_REGEX.test(email)) {
    return { ok: false, error: 'Enter a valid email address.', field: 'email' };
  }

  const password = input.password ?? '';
  if (!password) {
    return { ok: false, error: 'Initial password is required.', field: 'password' };
  }
  if (password.length < 8 || password.length > 256) {
    return {
      ok: false,
      error: 'Password must be between 8 and 256 characters.',
      field: 'password',
    };
  }

  let name = (input.name ?? '').trim();
  if (!name) {
    name = email.slice(0, email.indexOf('@'));
  }
  if (name.length > 128) {
    return { ok: false, error: 'Name must be at most 128 characters.', field: 'name' };
  }

  const loginIdRaw = (input.loginId ?? '').trim().toLowerCase();
  if (loginIdRaw && !LOGIN_ID_REGEX.test(loginIdRaw)) {
    return {
      ok: false,
      error: 'Sign-in handle must look like name#123 (e.g. budi#482).',
      field: 'loginId',
    };
  }

  return {
    ok: true,
    data: { name, email, password, loginId: loginIdRaw || null },
  };
}
