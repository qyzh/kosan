import { account } from '@/lib/appwrite';
import type { VerifiedResidentUser } from '@/lib/resident-user-validation';

export class ResidentUserApiError extends Error {
  field?: string;

  constructor(message: string, field?: string) {
    super(message);
    this.name = 'ResidentUserApiError';
    this.field = field;
  }
}

async function postWithJwt<T>(url: string, body: unknown): Promise<T> {
  const { jwt } = await account.createJWT();
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${jwt}`,
    },
    body: JSON.stringify(body),
  });

  type ResponsePayload = { user?: VerifiedResidentUser; error?: string; field?: string };
  let payload = null as ResponsePayload | null;
  try {
    payload = (await response.json()) as ResponsePayload;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.user) {
    throw new ResidentUserApiError(
      payload?.error || 'Request failed. Please try again.',
      payload?.field
    );
  }
  return payload.user as T;
}

export function verifyResidentAuthUser(query: string): Promise<VerifiedResidentUser> {
  return postWithJwt<VerifiedResidentUser>('/api/admin/resident-users/verify', { query });
}

export function createResidentAuthUser(input: {
  name: string;
  email: string;
  password: string;
  loginId?: string;
}): Promise<VerifiedResidentUser> {
  return postWithJwt<VerifiedResidentUser>('/api/admin/resident-users', input);
}
