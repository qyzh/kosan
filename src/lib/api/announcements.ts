import { Query } from 'appwrite';
import { APPWRITE_CONFIG, tablesDB } from '@/lib/appwrite';
import {
  deleteWithAppwriteJwt,
  getWithAppwriteJwt,
  patchWithAppwriteJwt,
  postWithAppwriteJwt,
} from '@/lib/api/jwt-fetch';
import type { AnnouncementMutationInput, AnnouncementRow } from '@/lib/types';

const { databaseId, tables } = APPWRITE_CONFIG;

export async function listAnnouncements(): Promise<AnnouncementRow[]> {
  const response = await tablesDB.listRows<AnnouncementRow>({
    databaseId,
    tableId: tables.announcements,
    queries: [Query.orderDesc('$createdAt'), Query.limit(100)],
  });
  return response.rows;
}

export async function listPortalAnnouncements(): Promise<AnnouncementRow[]> {
  const { announcements } = await getWithAppwriteJwt<{
    announcements: AnnouncementRow[];
    setupRequired?: boolean;
  }>('/api/portal/announcements');
  return announcements;
}

export async function createAnnouncement(
  input: AnnouncementMutationInput
): Promise<AnnouncementRow> {
  const { row } = await postWithAppwriteJwt<{ row: AnnouncementRow }>(
    '/api/operator/announcements',
    input
  );
  return row;
}

export async function updateAnnouncement(
  rowId: string,
  input: Partial<AnnouncementMutationInput>
): Promise<AnnouncementRow> {
  const { row } = await patchWithAppwriteJwt<{ row: AnnouncementRow }>(
    `/api/operator/announcements/${encodeURIComponent(rowId)}`,
    input
  );
  return row;
}

export async function deleteAnnouncement(rowId: string): Promise<void> {
  await deleteWithAppwriteJwt<{ ok: boolean }>(
    `/api/operator/announcements/${encodeURIComponent(rowId)}`
  );
}
