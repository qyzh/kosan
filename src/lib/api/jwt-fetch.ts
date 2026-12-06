import { account } from '@/lib/appwrite';

export class ApiRequestError extends Error {
  field?: string;
  status: number;

  constructor(message: string, status: number, field?: string) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.field = field;
  }
}

async function sendWithAppwriteJwt<T>(
  url: string,
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  body?: unknown
): Promise<T> {
  const { jwt } = await account.createJWT();
  const headers: Record<string, string> = {
    Authorization: `Bearer ${jwt}`,
  };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(url, {
    method,
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

  type JsonResponse = T & { error?: string; field?: string };
  let payload = null as JsonResponse | null;
  try {
    payload = (await response.json()) as JsonResponse;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload) {
    throw new ApiRequestError(
      payload?.error || 'Request failed. Please try again.',
      response.status,
      payload?.field
    );
  }

  return payload;
}

/** Fetches JSON from a Next.js App Router endpoint with the user's Appwrite JWT. */
export async function getWithAppwriteJwt<T>(url: string): Promise<T> {
  return sendWithAppwriteJwt<T>(url, 'GET');
}

/**
 * Posts JSON to a Next.js App Router endpoint with the signed-in user's
 * Appwrite JWT in `Authorization: Bearer <jwt>`.
 */
export async function postWithAppwriteJwt<T>(url: string, body: unknown): Promise<T> {
  return sendWithAppwriteJwt<T>(url, 'POST', body);
}

/** Same authenticated bridge as `postWithAppwriteJwt`, for PATCH endpoints. */
export async function patchWithAppwriteJwt<T>(url: string, body: unknown): Promise<T> {
  return sendWithAppwriteJwt<T>(url, 'PATCH', body);
}

/** Same authenticated bridge as `postWithAppwriteJwt`, for DELETE endpoints. */
export async function deleteWithAppwriteJwt<T>(url: string): Promise<T> {
  return sendWithAppwriteJwt<T>(url, 'DELETE');
}
