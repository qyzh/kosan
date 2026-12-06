import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canModifyAnnouncement,
  filterAnnouncementsForResident,
  filterVisiblePinnedBarAnnouncements,
  formatPinnedBarExtraLabel,
  getAnnouncementAnchorId,
  getAnnouncementBarActionId,
  getAnnouncementDerivedState,
  getAnnouncementDismissKey,
  isAnnouncementDismissedFromBar,
  isAnnouncementDismissible,
  isAnnouncementVisibleToResident,
  matchesResidentAudience,
  partitionPortalAnnouncements,
  PORTAL_NOTICE_BOARD_HEADING_ID,
  sanitizeAnnouncementPayload,
  selectCollapsedNoticeBoardItems,
} from '../src/lib/announcements.ts';

const NOW = Date.parse('2026-12-06T12:00:00.000Z');
const ONE_HOUR_MS = 60 * 60 * 1000;

function makeAnnouncement(overrides = {}) {
  return {
    $id: 'ann-1',
    $createdAt: '2026-12-06T10:00:00.000Z',
    $updatedAt: '2026-12-06T10:00:00.000Z',
    title: 'Water shutoff',
    body: 'Pipe repair on Floor 2.',
    category: 'info',
    service: null,
    startsAt: new Date(NOW - ONE_HOUR_MS).toISOString(),
    endsAt: new Date(NOW + ONE_HOUR_MS).toISOString(),
    pinned: false,
    audience: 'all',
    roomIds: [],
    status: 'published',
    createdBy: 'staff-1',
    createdByName: 'Pak Hendra',
    ...overrides,
  };
}

test('getAnnouncementDerivedState derives draft, archived, scheduled, live, and expired', () => {
  assert.equal(getAnnouncementDerivedState(makeAnnouncement({ status: 'draft' }), NOW), 'draft');
  assert.equal(
    getAnnouncementDerivedState(makeAnnouncement({ status: 'archived' }), NOW),
    'archived'
  );
  assert.equal(
    getAnnouncementDerivedState(
      makeAnnouncement({ startsAt: new Date(NOW + 1000).toISOString() }),
      NOW
    ),
    'scheduled'
  );
  assert.equal(
    getAnnouncementDerivedState(
      makeAnnouncement({
        startsAt: new Date(NOW).toISOString(),
        endsAt: new Date(NOW + 1000).toISOString(),
      }),
      NOW
    ),
    'live'
  );
  assert.equal(
    getAnnouncementDerivedState(
      makeAnnouncement({
        startsAt: new Date(NOW - 2000).toISOString(),
        endsAt: new Date(NOW).toISOString(),
      }),
      NOW
    ),
    'expired'
  );
  assert.equal(
    getAnnouncementDerivedState(
      makeAnnouncement({
        startsAt: new Date(NOW - 2000).toISOString(),
        endsAt: null,
      }),
      NOW
    ),
    'live'
  );
});

test('isAnnouncementVisibleToResident enforces published status, active window, and room audience', () => {
  // Drafts and archived notices are never visible
  assert.equal(
    isAnnouncementVisibleToResident(makeAnnouncement({ status: 'draft' }), 'room-1', NOW),
    false
  );
  assert.equal(
    isAnnouncementVisibleToResident(makeAnnouncement({ status: 'archived' }), 'room-1', NOW),
    false
  );

  // Scheduled or expired notices are not visible
  assert.equal(
    isAnnouncementVisibleToResident(
      makeAnnouncement({ startsAt: new Date(NOW + 5000).toISOString() }),
      'room-1',
      NOW
    ),
    false
  );
  assert.equal(
    isAnnouncementVisibleToResident(
      makeAnnouncement({ endsAt: new Date(NOW - 1).toISOString() }),
      'room-1',
      NOW
    ),
    false
  );

  // All-resident notice is visible even if resident has no room yet
  assert.equal(
    isAnnouncementVisibleToResident(makeAnnouncement({ audience: 'all' }), null, NOW),
    true
  );

  // Room-targeted notice is visible only to residents in roomIds
  const targeted = makeAnnouncement({ audience: 'rooms', roomIds: ['room-201', 'room-204'] });
  assert.equal(matchesResidentAudience(targeted, 'room-204'), true);
  assert.equal(matchesResidentAudience(targeted, 'room-101'), false);
  assert.equal(matchesResidentAudience(targeted, null), false);
  assert.equal(isAnnouncementVisibleToResident(targeted, 'room-201', NOW), true);
  assert.equal(isAnnouncementVisibleToResident(targeted, 'room-101', NOW), false);
});

test('filterAnnouncementsForResident excludes hidden items cleanly', () => {
  const items = [
    makeAnnouncement({ $id: 'live-all' }),
    makeAnnouncement({ $id: 'draft', status: 'draft' }),
    makeAnnouncement({ $id: 'room-204', audience: 'rooms', roomIds: ['room-204'] }),
    makeAnnouncement({ $id: 'room-101', audience: 'rooms', roomIds: ['room-101'] }),
  ];
  const visible = filterAnnouncementsForResident(items, 'room-204', NOW);
  assert.deepEqual(
    visible.map((i) => i.$id),
    ['live-all', 'room-204']
  );
});

test('partitionPortalAnnouncements puts all active items on noticeBoard (pinned -> urgent -> newest) and urgent/maintenance subset on pinnedBar', () => {
  const items = [
    makeAnnouncement({
      $id: 'maint-pinned',
      category: 'maintenance',
      service: 'wifi',
      pinned: true,
      startsAt: new Date(NOW - 1000).toISOString(),
    }),
    makeAnnouncement({
      $id: 'urgent-pinned',
      category: 'urgent',
      service: 'water',
      pinned: true,
      startsAt: new Date(NOW - 15000).toISOString(),
    }),
    makeAnnouncement({
      $id: 'urgent-unpinned',
      category: 'urgent',
      service: 'electricity',
      pinned: false,
      startsAt: new Date(NOW - 5000).toISOString(),
    }),
    makeAnnouncement({
      $id: 'general-old',
      category: 'general',
      pinned: false,
      startsAt: new Date(NOW - 10000).toISOString(),
    }),
    makeAnnouncement({
      $id: 'info-new',
      category: 'info',
      pinned: false,
      startsAt: new Date(NOW - 2000).toISOString(),
    }),
    makeAnnouncement({
      $id: 'general-pinned',
      category: 'general',
      pinned: true,
      startsAt: new Date(NOW - 20000).toISOString(),
    }),
    makeAnnouncement({
      $id: 'scheduled-urgent',
      category: 'urgent',
      startsAt: new Date(NOW + 60000).toISOString(),
    }),
    makeAnnouncement({
      $id: 'other-room-maint',
      category: 'maintenance',
      audience: 'rooms',
      roomIds: ['room-101'],
      startsAt: new Date(NOW - 500).toISOString(),
    }),
  ];

  const { pinnedBar, noticeBoard } = partitionPortalAnnouncements(items, 'room-204', NOW);
  assert.deepEqual(
    pinnedBar.map((i) => i.$id),
    ['urgent-pinned', 'urgent-unpinned', 'maint-pinned']
  );
  assert.deepEqual(
    noticeBoard.map((i) => i.$id),
    ['urgent-pinned', 'maint-pinned', 'general-pinned', 'urgent-unpinned', 'info-new', 'general-old']
  );
});

test('bar dismissal only hides maintenance from pinnedBar while keeping it on noticeBoard', () => {
  const maint = makeAnnouncement({
    $id: 'maint-1',
    category: 'maintenance',
    startsAt: new Date(NOW - 1000).toISOString(),
  });
  const urgent = makeAnnouncement({
    $id: 'urgent-1',
    category: 'urgent',
    startsAt: new Date(NOW - 2000).toISOString(),
  });
  const general = makeAnnouncement({
    $id: 'general-1',
    category: 'general',
    startsAt: new Date(NOW - 3000).toISOString(),
  });

  const { pinnedBar, noticeBoard } = partitionPortalAnnouncements(
    [maint, urgent, general],
    'room-204',
    NOW
  );
  const dismissedKeys = {
    [getAnnouncementDismissKey(maint.$id, maint.$updatedAt)]: true,
    [getAnnouncementDismissKey(urgent.$id, urgent.$updatedAt)]: true,
    [getAnnouncementDismissKey(general.$id, general.$updatedAt)]: true,
  };

  assert.equal(isAnnouncementDismissedFromBar(maint, dismissedKeys), true);
  assert.equal(isAnnouncementDismissedFromBar(urgent, dismissedKeys), false);
  assert.equal(isAnnouncementDismissedFromBar(general, dismissedKeys), false);

  assert.deepEqual(
    filterVisiblePinnedBarAnnouncements(pinnedBar, dismissedKeys).map((i) => i.$id),
    ['urgent-1']
  );
  assert.deepEqual(
    noticeBoard.map((i) => i.$id),
    ['urgent-1', 'maint-1', 'general-1']
  );
  assert.equal(getAnnouncementAnchorId('ann-42'), 'announcement-ann-42');
  assert.equal(getAnnouncementBarActionId('ann-42'), 'announcement-bar-action-ann-42');
  assert.equal(PORTAL_NOTICE_BOARD_HEADING_ID, 'portal-notice-board-heading');
});

test('filterVisiblePinnedBarAnnouncements hides dismissible items until ready=true', () => {
  const maint = makeAnnouncement({ $id: 'maint-1', category: 'maintenance' });
  const urgent = makeAnnouncement({ $id: 'urgent-1', category: 'urgent' });

  assert.deepEqual(
    filterVisiblePinnedBarAnnouncements([urgent, maint], {}, { ready: false }).map((i) => i.$id),
    ['urgent-1']
  );
  assert.deepEqual(
    filterVisiblePinnedBarAnnouncements([urgent, maint], {}, { ready: true }).map((i) => i.$id),
    ['urgent-1', 'maint-1']
  );
});

test('selectCollapsedNoticeBoardItems keeps top 2 plus any bar-dismissed maintenance items', () => {
  const items = [
    makeAnnouncement({ $id: 'urgent-1', category: 'urgent' }),
    makeAnnouncement({ $id: 'general-1', category: 'general' }),
    makeAnnouncement({ $id: 'info-1', category: 'info' }),
    makeAnnouncement({ $id: 'maint-3', category: 'maintenance' }),
    makeAnnouncement({ $id: 'urgent-2', category: 'urgent' }),
  ];

  assert.deepEqual(
    selectCollapsedNoticeBoardItems(items, {}).map((i) => i.$id),
    ['urgent-1', 'general-1']
  );

  const dismissedKeys = {
    [getAnnouncementDismissKey('maint-3', items[3].$updatedAt)]: true,
    [getAnnouncementDismissKey('info-1', items[2].$updatedAt)]: true,
    [getAnnouncementDismissKey('urgent-2', items[4].$updatedAt)]: true,
  };

  assert.deepEqual(
    selectCollapsedNoticeBoardItems(items, dismissedKeys).map((i) => i.$id),
    ['urgent-1', 'general-1', 'maint-3']
  );
});

test('formatPinnedBarExtraLabel labels uniform categories or falls back to more when mixed', () => {
  assert.equal(formatPinnedBarExtraLabel([]), '');
  assert.equal(formatPinnedBarExtraLabel([{ category: 'maintenance' }]), '+1 maintenance');
  assert.equal(
    formatPinnedBarExtraLabel([{ category: 'maintenance' }, { category: 'maintenance' }]),
    '+2 maintenance'
  );
  assert.equal(formatPinnedBarExtraLabel([{ category: 'urgent' }]), '+1 urgent');
  assert.equal(
    formatPinnedBarExtraLabel([{ category: 'urgent' }, { category: 'maintenance' }]),
    '+2 more'
  );
});

test('urgent notices are not dismissible while maintenance notices are keyed by id + updatedAt', () => {
  assert.equal(isAnnouncementDismissible({ category: 'urgent' }), false);
  assert.equal(isAnnouncementDismissible({ category: 'maintenance' }), true);
  assert.equal(
    getAnnouncementDismissKey('ann-42', '2026-12-06T10:00:00.000Z'),
    'kosan:announcement:dismissed:ann-42:2026-12-06T10:00:00.000Z'
  );
});

test('canModifyAnnouncement allows admin on all rows and staff on own rows only', () => {
  assert.equal(canModifyAnnouncement('admin', 'admin-1', 'staff-1'), true);
  assert.equal(canModifyAnnouncement('staff', 'staff-1', 'staff-1'), true);
  assert.equal(canModifyAnnouncement('staff', 'staff-1', 'staff-2'), false);
  assert.equal(canModifyAnnouncement('staff', 'staff-1', 'admin-1'), false);
  assert.equal(canModifyAnnouncement('tenant', 'tenant-1', 'tenant-1'), false);
  assert.equal(canModifyAnnouncement(null, 'staff-1', 'staff-1'), false);
});

test('sanitizeAnnouncementPayload validates fields, normalizes audience rooms, and blocks ownership spoofing', () => {
  const ok = sanitizeAnnouncementPayload(
    {
      title: '  Wi-Fi upgrade ',
      body: ' Floor 2 AP swap ',
      category: 'maintenance',
      service: 'wifi',
      startsAt: '2026-12-06T14:00:00.000Z',
      endsAt: '2026-12-06T16:00:00.000Z',
      pinned: true,
      audience: 'rooms',
      roomIds: ['room-201', 'room-204', 'room-201'],
      status: 'published',
    },
    { nowIso: '2026-12-06T12:00:00.000Z' }
  );
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.data, {
    title: 'Wi-Fi upgrade',
    body: 'Floor 2 AP swap',
    category: 'maintenance',
    service: 'wifi',
    startsAt: '2026-12-06T14:00:00.000Z',
    endsAt: '2026-12-06T16:00:00.000Z',
    pinned: true,
    audience: 'rooms',
    roomIds: ['room-201', 'room-204'],
    status: 'published',
  });

  // Switching audience to all clears roomIds
  const cleared = sanitizeAnnouncementPayload({
    title: 'Notice',
    body: 'Details',
    category: 'general',
    audience: 'all',
    roomIds: ['room-201'],
    status: 'draft',
  });
  assert.equal(cleared.ok, true);
  assert.deepEqual(cleared.data.roomIds, []);

  // Rejects client-supplied createdBy / createdByName
  for (const field of ['createdBy', 'createdByName', '$id', '$permissions']) {
    const spoofed = sanitizeAnnouncementPayload({
      title: 'Notice',
      body: 'Details',
      category: 'general',
      audience: 'all',
      status: 'published',
      [field]: 'other-user',
    });
    assert.equal(spoofed.ok, false, field);
    assert.equal(spoofed.status, 403, field);
    assert.equal(spoofed.field, field);
  }

  // Rejects endsAt <= startsAt
  const badWindow = sanitizeAnnouncementPayload({
    title: 'Notice',
    body: 'Details',
    category: 'general',
    startsAt: '2026-12-06T16:00:00.000Z',
    endsAt: '2026-12-06T14:00:00.000Z',
    audience: 'all',
    status: 'published',
  });
  assert.equal(badWindow.ok, false);
  assert.equal(badWindow.status, 400);
  assert.equal(badWindow.field, 'endsAt');

  // Rejects audience='rooms' with empty roomIds
  const emptyRooms = sanitizeAnnouncementPayload({
    title: 'Notice',
    body: 'Details',
    category: 'general',
    audience: 'rooms',
    roomIds: [],
    status: 'published',
  });
  assert.equal(emptyRooms.ok, false);
  assert.equal(emptyRooms.status, 400);
  assert.equal(emptyRooms.field, 'roomIds');
});
