import { NextResponse } from 'next/server';
import { AppwriteException, Query } from 'node-appwrite';
import {
  createServerAdminClients,
  getOperatorRole,
  requireResidentRequest,
  type OperatorRole,
} from '@/lib/server/appwrite-admin';
import { filterAnnouncementsForResident } from '@/lib/announcements';
import type { AnnouncementRow } from '@/lib/types';

/**
 * Resident portal announcements feed.
 *
 * Residents have zero table-level read permission on `announcements` so they
 * cannot query drafts, archived items, scheduled notices, or other rooms'
 * targeted announcements directly from Appwrite. This route verifies the
 * caller's JWT + linked tenant row, filters server-side by `status`, active
 * time window, and the resident's own `roomId`, and strips `roomIds` before
 * returning the response.
 */
export async function GET(request: Request) {
  const auth = await requireResidentRequest(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const { config, tenant } = auth;

  if (tenant.status !== 'active') {
    return NextResponse.json({ announcements: [] });
  }

  const rawRoom = tenant.room;
  const residentRoomId =
    typeof rawRoom === 'string'
      ? rawRoom
      : rawRoom && typeof rawRoom === 'object' && typeof rawRoom.$id === 'string'
        ? rawRoom.$id
        : null;

  const { tablesDB, users } = createServerAdminClients(config);

  try {
    const nowIso = new Date().toISOString();
    const list = await tablesDB.listRows<AnnouncementRow>({
      databaseId: config.databaseId,
      tableId: config.announcementsTableId,
      queries: [
        Query.equal('status', 'published'),
        Query.lessThanEqual('startsAt', nowIso),
        Query.orderDesc('startsAt'),
        Query.limit(100),
      ],
    });

    const visible = filterAnnouncementsForResident(list.rows, residentRoomId, Date.now());

    const roleCache = new Map<string, OperatorRole>();
    const announcements = await Promise.all(
      visible.map(async (item) => {
        let createdByRole = roleCache.get(item.createdBy);
        if (!createdByRole) {
          createdByRole = await getOperatorRole(config, { users }, item.createdBy);
          roleCache.set(item.createdBy, createdByRole);
        }
        return {
          ...item,
          roomIds: item.audience === 'rooms' && residentRoomId ? [residentRoomId] : [],
          createdByRole,
        };
      })
    );

    return NextResponse.json({ announcements });
  } catch (error) {
    if (error instanceof AppwriteException) {
      if (error.code === 404 || error.type === 'table_not_found') {
        return NextResponse.json({ announcements: [], setupRequired: true });
      }
      if (
        error.code === 401 ||
        error.code === 403 ||
        error.type === 'general_unauthorized_scope'
      ) {
        return NextResponse.json(
          { error: 'Server API key is missing required scope (rows.read).' },
          { status: 503 }
        );
      }
    }
    return NextResponse.json(
      { error: 'Failed to load announcements.' },
      { status: 500 }
    );
  }
}
