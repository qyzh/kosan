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
  method: 'POST' | 'PATCH',
  body: unknown
): Promise<T> {
  const { jwt } = await account.createJWT();
  const response = await fetch(url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${jwt}`,
    },
    body: JSON.stringify(body),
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
