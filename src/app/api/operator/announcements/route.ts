import { NextResponse } from 'next/server';
import { ID } from 'node-appwrite';
import {
  createServerAdminClients,
  getOperatorRole,
  requireOperatorRequest,
} from '@/lib/server/appwrite-admin';
import { operatorRouteErrorResponse } from '@/lib/server/operator-route-errors';
import { sanitizeAnnouncementPayload } from '@/lib/announcements';
import type { AnnouncementRow } from '@/lib/types';

/**
 * Creates an announcement for kos-admin or kos-staff. Routing creation
 * through the server API key guarantees `createdBy` and `createdByName` are
 * stamped from the verified caller JWT rather than trusted from the client.
 */
export async function POST(request: Request) {
  const auth = await requireOperatorRequest(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const { config, adminUserId, callerName } = auth;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const nowIso = new Date().toISOString();
  const policy = sanitizeAnnouncementPayload(body, { nowIso });
  if (!policy.ok) {
    return NextResponse.json(
      { error: policy.error, field: policy.field },
      { status: policy.status }
    );
  }

  const { tablesDB, users } = createServerAdminClients(config);
  const role = await getOperatorRole(config, { users }, adminUserId);
  const createdByName = (callerName || (role === 'admin' ? 'Admin' : 'Staff')).slice(0, 120);

  try {
    const row = await tablesDB.createRow<AnnouncementRow>({
      databaseId: config.databaseId,
      tableId: config.announcementsTableId,
      rowId: ID.unique(),
      data: {
        ...policy.data,
        createdBy: adminUserId,
        createdByName,
      },
    });
    return NextResponse.json({ row: { ...row, createdByRole: role } }, { status: 201 });
  } catch (error) {
    return operatorRouteErrorResponse(
      error,
      'Announcements table not found. Run npm run setup.',
      'Failed to create announcement.'
    );
  }
}
