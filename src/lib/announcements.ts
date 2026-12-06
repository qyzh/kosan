/**
 * Pure domain rules for resident announcements: lifecycle state derivation,
 * resident visibility & room audience matching, A+B portal partitioning,
 * staff ownership enforcement, and server-side payload sanitization.
 *
 * Kept free of `@/` imports so `node --test` can load it directly.
 */

export const ANNOUNCEMENT_CATEGORIES = ['general', 'info', 'maintenance', 'urgent'] as const;
export type AnnouncementCategory = (typeof ANNOUNCEMENT_CATEGORIES)[number];

export const ANNOUNCEMENT_SERVICES = ['wifi', 'water', 'electricity', 'building'] as const;
export type AnnouncementService = (typeof ANNOUNCEMENT_SERVICES)[number];

export const ANNOUNCEMENT_AUDIENCES = ['all', 'rooms'] as const;
export type AnnouncementAudience = (typeof ANNOUNCEMENT_AUDIENCES)[number];

export const ANNOUNCEMENT_STATUSES = ['draft', 'published', 'archived'] as const;
export type AnnouncementStatus = (typeof ANNOUNCEMENT_STATUSES)[number];

export const ANNOUNCEMENT_DERIVED_STATES = [
  'live',
  'scheduled',
  'draft',
  'expired',
  'archived',
] as const;
export type AnnouncementDerivedState = (typeof ANNOUNCEMENT_DERIVED_STATES)[number];

export const MAX_ANNOUNCEMENT_TITLE_LENGTH = 120;
export const MAX_ANNOUNCEMENT_BODY_LENGTH = 2000;

export const ANNOUNCEMENT_MUTABLE_FIELDS = [
  'title',
  'body',
  'category',
  'service',
  'startsAt',
  'endsAt',
  'pinned',
  'audience',
  'roomIds',
  'status',
] as const;

const VALID_ID_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/;

export interface AnnouncementLike {
  $id: string;
  $createdAt?: string;
  $updatedAt?: string;
  title: string;
  body: string;
  category: AnnouncementCategory;
  service?: AnnouncementService | null;
  startsAt: string;
  endsAt?: string | null;
  pinned?: boolean | null;
  audience: AnnouncementAudience;
  roomIds?: string[] | null;
  status: AnnouncementStatus;
  createdBy: string;
  createdByName: string;
}

export interface SanitizedAnnouncementPayload {
  title: string;
  body: string;
  category: AnnouncementCategory;
  service: AnnouncementService | null;
  startsAt: string;
  endsAt: string | null;
  pinned: boolean;
  audience: AnnouncementAudience;
  roomIds: string[];
  status: AnnouncementStatus;
}

export type AnnouncementPolicyResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: 400 | 403; error: string; field?: string };

function parseTimestamp(value: string | null | undefined): number | null {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? null : ms;
}

/**
 * Derives the display/filter lifecycle state of an announcement at read time
 * from its stored `status` plus `startsAt` / `endsAt` against `now`.
 */
export function getAnnouncementDerivedState(
  item: Pick<AnnouncementLike, 'status' | 'startsAt' | 'endsAt'>,
  now = Date.now()
): AnnouncementDerivedState {
  if (item.status === 'draft') return 'draft';
  if (item.status === 'archived') return 'archived';

  const startMs = parseTimestamp(item.startsAt);
  if (startMs === null) return 'draft';
  if (now < startMs) return 'scheduled';

  const endMs = parseTimestamp(item.endsAt);
  if (endMs !== null && now >= endMs) return 'expired';

  return 'live';
}

export function isAnnouncementActiveWindow(
  item: Pick<AnnouncementLike, 'status' | 'startsAt' | 'endsAt'>,
  now = Date.now()
): boolean {
  return getAnnouncementDerivedState(item, now) === 'live';
}

export function matchesResidentAudience(
  item: Pick<AnnouncementLike, 'audience' | 'roomIds'>,
  residentRoomId: string | null | undefined
): boolean {
  if (item.audience === 'all') return true;
  if (item.audience === 'rooms') {
    if (!residentRoomId) return false;
    return Array.isArray(item.roomIds) && item.roomIds.includes(residentRoomId);
  }
  return false;
}

export function isAnnouncementVisibleToResident(
  item: Pick<AnnouncementLike, 'status' | 'startsAt' | 'endsAt' | 'audience' | 'roomIds'>,
  residentRoomId: string | null | undefined,
  now = Date.now()
): boolean {
  return (
    isAnnouncementActiveWindow(item, now) &&
    matchesResidentAudience(item, residentRoomId)
  );
}

export function filterAnnouncementsForResident<
  T extends Pick<AnnouncementLike, 'status' | 'startsAt' | 'endsAt' | 'audience' | 'roomIds'>,
>(items: readonly T[], residentRoomId: string | null | undefined, now = Date.now()): T[] {
  return items.filter((item) => isAnnouncementVisibleToResident(item, residentRoomId, now));
}

function getAnnouncementSortTimestamp(
  item: Pick<AnnouncementLike, 'startsAt' | '$createdAt'>
): number {
  return parseTimestamp(item.startsAt) ?? parseTimestamp(item.$createdAt) ?? 0;
}

export function isPinnedBarCategory(category: AnnouncementCategory): boolean {
  return category === 'urgent' || category === 'maintenance';
}

function compareNoticeBoardOrder(a: AnnouncementLike, b: AnnouncementLike): number {
  const aPinned = Boolean(a.pinned);
  const bPinned = Boolean(b.pinned);
  if (aPinned !== bPinned) return aPinned ? -1 : 1;
  const aUrgent = a.category === 'urgent';
  const bUrgent = b.category === 'urgent';
  if (aUrgent !== bUrgent) return aUrgent ? -1 : 1;
  return getAnnouncementSortTimestamp(b) - getAnnouncementSortTimestamp(a);
}

function comparePinnedBarOrder(a: AnnouncementLike, b: AnnouncementLike): number {
  if (a.category !== b.category) {
    if (a.category === 'urgent') return -1;
    if (b.category === 'urgent') return 1;
  }
  return compareNoticeBoardOrder(a, b);
}

/**
 * Splits resident-visible active announcements into Concept A (pinned top bar
 * for urgent + currently-active maintenance) and Concept B (Notice Board card
 * containing all active announcements, sorted pinned-first, then urgent, then newest).
 */
export function partitionPortalAnnouncements<T extends AnnouncementLike>(
  items: readonly T[],
  residentRoomId: string | null | undefined,
  now = Date.now()
): { pinnedBar: T[]; noticeBoard: T[] } {
  const visible = filterAnnouncementsForResident(items, residentRoomId, now);
  const pinnedBar: T[] = [];
  const noticeBoard: T[] = [...visible];

  for (const item of visible) {
    if (isPinnedBarCategory(item.category)) {
      pinnedBar.push(item);
    }
  }

  pinnedBar.sort(comparePinnedBarOrder);
  noticeBoard.sort(compareNoticeBoardOrder);

  return { pinnedBar, noticeBoard };
}

export function sortAnnouncementsForDashboard<T extends AnnouncementLike>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => {
    const aTime = parseTimestamp(a.$updatedAt) ?? getAnnouncementSortTimestamp(a);
    const bTime = parseTimestamp(b.$updatedAt) ?? getAnnouncementSortTimestamp(b);
    return bTime - aTime;
  });
}

export function isAnnouncementDismissible(
  item: Pick<AnnouncementLike, 'category'>
): boolean {
  return item.category !== 'urgent';
}

export function getAnnouncementDismissKey(
  id: string,
  updatedAt?: string | null
): string {
  return `kosan:announcement:dismissed:${id}:${updatedAt || 'v1'}`;
}

export function isAnnouncementDismissedFromBar(
  item: Pick<AnnouncementLike, '$id' | '$updatedAt' | 'category'>,
  dismissedKeys: Readonly<Record<string, boolean>>
): boolean {
  if (!isPinnedBarCategory(item.category) || !isAnnouncementDismissible(item)) {
    return false;
  }
  const key = getAnnouncementDismissKey(item.$id, item.$updatedAt);
  return Boolean(dismissedKeys[key]);
}

export function filterVisiblePinnedBarAnnouncements<
  T extends Pick<AnnouncementLike, '$id' | '$updatedAt' | 'category'>,
>(
  items: readonly T[],
  dismissedKeys: Readonly<Record<string, boolean>>,
  options: { ready?: boolean } = {}
): T[] {
  const ready = options.ready ?? true;
  return items.filter((item) => {
    if (!ready && isAnnouncementDismissible(item)) {
      return false;
    }
    return !isAnnouncementDismissedFromBar(item, dismissedKeys);
  });
}

export function selectCollapsedNoticeBoardItems<
  T extends Pick<AnnouncementLike, '$id' | '$updatedAt' | 'category'>,
>(
  items: readonly T[],
  dismissedKeys: Readonly<Record<string, boolean>>,
  limit = 2
): T[] {
  const result: T[] = [];
  for (let index = 0; index < items.length; index += 1) {
    const item = items[index];
    if (index < limit || isAnnouncementDismissedFromBar(item, dismissedKeys)) {
      result.push(item);
    }
  }
  return result;
}

export function formatPinnedBarExtraLabel(
  extraItems: readonly Pick<AnnouncementLike, 'category'>[]
): string {
  if (extraItems.length === 0) return '';
  const firstCategory = extraItems[0].category;
  const allSameCategory = extraItems.every((item) => item.category === firstCategory);
  if (allSameCategory) {
    return `+${extraItems.length} ${firstCategory}`;
  }
  return `+${extraItems.length} more`;
}

export const PORTAL_NOTICE_BOARD_HEADING_ID = 'portal-notice-board-heading';

export function getAnnouncementAnchorId(id: string): string {
  return `announcement-${id}`;
}

export function getAnnouncementBarActionId(id: string): string {
  return `announcement-bar-action-${id}`;
}

export function canModifyAnnouncement(
  role: 'admin' | 'staff' | 'tenant' | null,
  userId: string | null | undefined,
  createdBy: string | null | undefined
): boolean {
  if (role === 'admin') return true;
  if (role === 'staff') {
    return Boolean(userId && createdBy && userId === createdBy);
  }
  return false;
}

function asRecord(body: unknown): Record<string, unknown> | null {
  return typeof body === 'object' && body !== null && !Array.isArray(body)
    ? (body as Record<string, unknown>)
    : null;
}

/**
 * Validates and normalizes an announcement payload sent to `/api/operator/announcements*`.
 * Rejects server-managed ownership fields (`createdBy`, `createdByName`, `$id`, `$permissions`)
 * with 403 so tampered payloads fail loudly.
 */
export function sanitizeAnnouncementPayload(
  body: unknown,
  options: { nowIso?: string; existing?: Partial<SanitizedAnnouncementPayload> } = {}
): AnnouncementPolicyResult<SanitizedAnnouncementPayload> {
  const raw = asRecord(body);
  if (!raw) {
    return { ok: false, status: 400, error: 'Invalid request body.' };
  }

  const allowedSet = new Set<string>(ANNOUNCEMENT_MUTABLE_FIELDS);
  for (const key of Object.keys(raw)) {
    if (!allowedSet.has(key)) {
      return {
        ok: false,
        status: 403,
        error: `Field "${key}" cannot be set by the client.`,
        field: key,
      };
    }
  }

  const existing = options.existing;
  const hasField = (key: keyof SanitizedAnnouncementPayload) =>
    Object.prototype.hasOwnProperty.call(raw, key);

  // title
  const rawTitle = hasField('title') ? raw.title : existing?.title;
  if (typeof rawTitle !== 'string' || !rawTitle.trim()) {
    return { ok: false, status: 400, error: 'Title is required.', field: 'title' };
  }
  const title = rawTitle.trim();
  if (title.length > MAX_ANNOUNCEMENT_TITLE_LENGTH) {
    return {
      ok: false,
      status: 400,
      error: `Title must be at most ${MAX_ANNOUNCEMENT_TITLE_LENGTH} characters.`,
      field: 'title',
    };
  }

  // body
  const rawBody = hasField('body') ? raw.body : existing?.body;
  if (typeof rawBody !== 'string' || !rawBody.trim()) {
    return { ok: false, status: 400, error: 'Message is required.', field: 'body' };
  }
  const messageBody = rawBody.trim();
  if (messageBody.length > MAX_ANNOUNCEMENT_BODY_LENGTH) {
    return {
      ok: false,
      status: 400,
      error: `Message must be at most ${MAX_ANNOUNCEMENT_BODY_LENGTH} characters.`,
      field: 'body',
    };
  }

  // category
  const rawCategory = hasField('category') ? raw.category : existing?.category;
  if (
    typeof rawCategory !== 'string' ||
    !ANNOUNCEMENT_CATEGORIES.includes(rawCategory as AnnouncementCategory)
  ) {
    return { ok: false, status: 400, error: 'Select a valid category.', field: 'category' };
  }
  const category = rawCategory as AnnouncementCategory;

  // service (optional)
  const rawService = hasField('service') ? raw.service : existing?.service ?? null;
  let service: AnnouncementService | null = null;
  if (rawService !== null && rawService !== undefined && rawService !== '') {
    if (
      typeof rawService !== 'string' ||
      !ANNOUNCEMENT_SERVICES.includes(rawService as AnnouncementService)
    ) {
      return { ok: false, status: 400, error: 'Invalid affected service.', field: 'service' };
    }
    service = rawService as AnnouncementService;
  }

  // status
  const rawStatus = hasField('status') ? raw.status : existing?.status ?? 'published';
  if (
    typeof rawStatus !== 'string' ||
    !ANNOUNCEMENT_STATUSES.includes(rawStatus as AnnouncementStatus)
  ) {
    return { ok: false, status: 400, error: 'Invalid announcement status.', field: 'status' };
  }
  const status = rawStatus as AnnouncementStatus;

  // startsAt
  const rawStartsAt = hasField('startsAt') ? raw.startsAt : existing?.startsAt;
  let startsAt: string;
  if (rawStartsAt === undefined || rawStartsAt === null || rawStartsAt === '') {
    startsAt = options.nowIso ?? new Date().toISOString();
  } else if (typeof rawStartsAt === 'string') {
    const startMs = parseTimestamp(rawStartsAt);
    if (startMs === null) {
      return { ok: false, status: 400, error: 'Invalid start date/time.', field: 'startsAt' };
    }
    startsAt = new Date(startMs).toISOString();
  } else {
    return { ok: false, status: 400, error: 'Invalid start date/time.', field: 'startsAt' };
  }

  // endsAt
  const rawEndsAt = hasField('endsAt') ? raw.endsAt : existing?.endsAt ?? null;
  let endsAt: string | null = null;
  if (rawEndsAt !== null && rawEndsAt !== undefined && rawEndsAt !== '') {
    if (typeof rawEndsAt !== 'string') {
      return { ok: false, status: 400, error: 'Invalid end date/time.', field: 'endsAt' };
    }
    const endMs = parseTimestamp(rawEndsAt);
    if (endMs === null) {
      return { ok: false, status: 400, error: 'Invalid end date/time.', field: 'endsAt' };
    }
    if (endMs <= Date.parse(startsAt)) {
      return {
        ok: false,
        status: 400,
        error: 'End time must be after start time.',
        field: 'endsAt',
      };
    }
    endsAt = new Date(endMs).toISOString();
  }

  // pinned
  const rawPinned = hasField('pinned') ? raw.pinned : existing?.pinned ?? false;
  if (typeof rawPinned !== 'boolean') {
    return { ok: false, status: 400, error: 'Pinned must be true or false.', field: 'pinned' };
  }
  const pinned = rawPinned;

  // audience + roomIds
  const rawAudience = hasField('audience') ? raw.audience : existing?.audience ?? 'all';
  if (
    typeof rawAudience !== 'string' ||
    !ANNOUNCEMENT_AUDIENCES.includes(rawAudience as AnnouncementAudience)
  ) {
    return { ok: false, status: 400, error: 'Select a valid audience.', field: 'audience' };
  }
  const audience = rawAudience as AnnouncementAudience;

  let roomIds: string[] = [];
  if (audience === 'rooms') {
    const rawRooms = hasField('roomIds') ? raw.roomIds : existing?.roomIds ?? [];
    if (!Array.isArray(rawRooms)) {
      return { ok: false, status: 400, error: 'Select at least one target room.', field: 'roomIds' };
    }
    const deduped = new Set<string>();
    for (const id of rawRooms) {
      if (typeof id !== 'string' || !VALID_ID_REGEX.test(id.trim())) {
        return { ok: false, status: 400, error: 'Invalid target room ID.', field: 'roomIds' };
      }
      deduped.add(id.trim());
    }
    roomIds = [...deduped];
    if (roomIds.length === 0) {
      return { ok: false, status: 400, error: 'Select at least one target room.', field: 'roomIds' };
    }
  }

  return {
    ok: true,
    data: {
      title,
      body: messageBody,
      category,
      service,
      startsAt,
      endsAt,
      pinned,
      audience,
      roomIds,
      status,
    },
  };
}
