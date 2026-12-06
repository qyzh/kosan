import { NextResponse } from 'next/server';
import {
  createServerAdminClients,
  getOperatorRole,
  requireOperatorRequest,
} from '@/lib/server/appwrite-admin';
import { operatorRouteErrorResponse } from '@/lib/server/operator-route-errors';
import { canModifyAnnouncement, sanitizeAnnouncementPayload } from '@/lib/announcements';
import type { AnnouncementRow } from '@/lib/types';

interface RouteContext {
  params: Promise<{ id: string }>;
}

const VALID_ROW_ID = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,35}$/;

/**
 * Updates an announcement. `kos-admin` can edit any announcement; `kos-staff`
 * can only edit announcements where `createdBy === callerUserId`.
 */
export async function PATCH(request: Request, { params }: RouteContext) {
  const auth = await requireOperatorRequest(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const { config, adminUserId } = auth;

  const { id } = await params;
  const rowId = typeof id === 'string' ? id.trim() : '';
  if (!VALID_ROW_ID.test(rowId)) {
    return NextResponse.json({ error: 'A valid announcement id is required.' }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const { tablesDB, users } = createServerAdminClients(config);

  let existing: AnnouncementRow;
  try {
    existing = await tablesDB.getRow<AnnouncementRow>({
      databaseId: config.databaseId,
      tableId: config.announcementsTableId,
      rowId,
    });
  } catch (error) {
    return operatorRouteErrorResponse(
      error,
      'Announcement not found.',
      'Unable to load announcement.'
    );
  }

  const role = await getOperatorRole(config, { users }, adminUserId);
  if (!canModifyAnnouncement(role, adminUserId, existing.createdBy)) {
    return NextResponse.json(
      { error: 'Penjaga kos can only edit announcements they created.' },
      { status: 403 }
    );
  }

  const policy = sanitizeAnnouncementPayload(body, {
    nowIso: new Date().toISOString(),
    existing: {
      title: existing.title,
      body: existing.body,
      category: existing.category,
      service: existing.service ?? null,
      startsAt: existing.startsAt,
      endsAt: existing.endsAt ?? null,
      pinned: Boolean(existing.pinned),
      audience: existing.audience,
      roomIds: existing.roomIds ?? [],
      status: existing.status,
    },
  });
  if (!policy.ok) {
    return NextResponse.json(
      { error: policy.error, field: policy.field },
      { status: policy.status }
    );
  }

  try {
    const row = await tablesDB.updateRow<AnnouncementRow>({
      databaseId: config.databaseId,
      tableId: config.announcementsTableId,
      rowId,
      data: policy.data,
    });
    return NextResponse.json({ row });
  } catch (error) {
    return operatorRouteErrorResponse(
      error,
      'Announcement not found.',
      'Failed to update announcement.'
    );
  }
}

/**
 * Deletes an announcement. `kos-admin` can delete any announcement; `kos-staff`
 * can only delete announcements where `createdBy === callerUserId`.
 */
export async function DELETE(request: Request, { params }: RouteContext) {
  const auth = await requireOperatorRequest(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const { config, adminUserId } = auth;

  const { id } = await params;
  const rowId = typeof id === 'string' ? id.trim() : '';
  if (!VALID_ROW_ID.test(rowId)) {
    return NextResponse.json({ error: 'A valid announcement id is required.' }, { status: 400 });
  }

  const { tablesDB, users } = createServerAdminClients(config);

  let existing: AnnouncementRow;
  try {
    existing = await tablesDB.getRow<AnnouncementRow>({
      databaseId: config.databaseId,
      tableId: config.announcementsTableId,
      rowId,
    });
  } catch (error) {
    return operatorRouteErrorResponse(
      error,
      'Announcement not found.',
      'Unable to load announcement.'
    );
  }

  const role = await getOperatorRole(config, { users }, adminUserId);
  if (!canModifyAnnouncement(role, adminUserId, existing.createdBy)) {
    return NextResponse.json(
      { error: 'Penjaga kos can only delete announcements they created.' },
      { status: 403 }
    );
  }

  try {
    await tablesDB.deleteRow({
      databaseId: config.databaseId,
      tableId: config.announcementsTableId,
      rowId,
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return operatorRouteErrorResponse(
      error,
      'Announcement not found.',
      'Failed to delete announcement.'
    );
  }
}
