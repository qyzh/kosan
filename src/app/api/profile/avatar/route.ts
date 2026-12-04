import { NextResponse } from 'next/server';
import { AppwriteException } from 'node-appwrite';
import { accountAvatarUpdateSchema } from '@/lib/schemas';
import {
  getAuthenticatedRequestUser,
  syncUserHandleAvatar,
} from '@/lib/server/appwrite-admin';

/**
 * Saves the canonical avatar pointer for any signed-in account (admin, staff,
 * or resident). File bytes are uploaded from the browser with the user's own
 * session; this route only stores the resulting file ID.
 */
export async function PATCH(request: Request) {
  const auth = await getAuthenticatedRequestUser(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const raw = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
  const parsed = accountAvatarUpdateSchema.safeParse({ avatarFileId: raw.avatarFileId });
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message || 'Invalid avatar file ID.',
        field: 'avatarFileId',
      },
      { status: 400 }
    );
  }

  try {
    const sync = await syncUserHandleAvatar(
      auth.config,
      auth.userId,
      parsed.data.avatarFileId
    );
    return NextResponse.json({
      avatarFileId: parsed.data.avatarFileId,
      synced: sync.synced,
      warning: sync.warning,
    });
  } catch (error) {
    if (
      error instanceof AppwriteException &&
      (error.code === 401 || error.code === 403 || error.type === 'general_unauthorized_scope')
    ) {
      return NextResponse.json(
        { error: 'Server API key is missing required scope (rows.write).' },
        { status: 503 }
      );
    }
    if (error instanceof AppwriteException && error.code === 404) {
      return NextResponse.json(
        { error: 'The user_handles table has not been provisioned yet. Run npm run setup.' },
        { status: 404 }
      );
    }
    return NextResponse.json({ error: 'Failed to save avatar.' }, { status: 500 });
  }
}
