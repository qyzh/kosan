import { NextResponse } from 'next/server';
import { AppwriteException } from 'node-appwrite';
import { residentProfileUpdateSchema } from '@/lib/schemas';
import {
  createServerAdminClients,
  requireResidentRequest,
  syncUserHandleAvatar,
} from '@/lib/server/appwrite-admin';

/**
 * Resident self-service profile update. Only contact/profile fields are
 * accepted; lease, identity, status, and link fields are rejected by the
 * strict schema and are never written here.
 */
export async function PATCH(request: Request) {
  const auth = await requireResidentRequest(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const { config, userId, tenant } = auth;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const parsed = residentProfileUpdateSchema.safeParse(body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return NextResponse.json(
      {
        error: issue?.message || 'Invalid profile details.',
        field: issue?.path?.[0],
      },
      { status: 400 }
    );
  }

  const { tablesDB, users } = createServerAdminClients(config);

  try {
    await tablesDB.updateRow({
      databaseId: config.databaseId,
      tableId: config.tenantsTableId,
      rowId: tenant.$id,
      data: {
        name: parsed.data.name,
        phone: parsed.data.phone,
        origin: parsed.data.origin,
      },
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
        { error: 'The tenants table has not been provisioned yet. Run npm run setup.' },
        { status: 404 }
      );
    }
    return NextResponse.json({ error: 'Failed to update profile.' }, { status: 500 });
  }

  try {
    await users.updateName({ userId, name: parsed.data.name });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof AppwriteException
            ? `Profile saved, but the account display name could not be updated: ${error.message}`
            : 'Profile saved, but the account display name could not be updated.',
      },
      { status: 502 }
    );
  }

  let avatar: { synced: boolean; warning?: string } = { synced: true };
  if (parsed.data.avatarFileId !== undefined) {
    try {
      avatar = await syncUserHandleAvatar(config, userId, parsed.data.avatarFileId);
    } catch {
      avatar = {
        synced: false,
        warning: 'Profile saved, but the avatar pointer could not be synced yet.',
      };
    }
  }

  return NextResponse.json({
    profile: {
      name: parsed.data.name,
      phone: parsed.data.phone,
      origin: parsed.data.origin,
    },
    avatarFileId:
      parsed.data.avatarFileId === undefined ? undefined : parsed.data.avatarFileId,
    avatar,
  });
}
