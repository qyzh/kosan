'use client';

import * as React from 'react';
import {
  getAnnouncementDismissKey,
  isAnnouncementDismissible,
  isPinnedBarCategory,
} from '@/lib/announcements';
import type { AnnouncementRow } from '@/lib/types';

export function useDismissedAnnouncements(items: readonly AnnouncementRow[]) {
  const [dismissedKeys, setDismissedKeys] = React.useState<Record<string, boolean>>({});
  const [hydratedSignature, setHydratedSignature] = React.useState<string | null>(null);

  const dismissibleKeyList = React.useMemo(() => {
    const keys: string[] = [];
    for (const item of items) {
      if (isPinnedBarCategory(item.category) && isAnnouncementDismissible(item)) {
        keys.push(getAnnouncementDismissKey(item.$id, item.$updatedAt));
      }
    }
    return keys;
  }, [items]);

  const signature = React.useMemo(() => dismissibleKeyList.join('|'), [dismissibleKeyList]);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const keys = signature ? signature.split('|') : [];
    const next: Record<string, boolean> = {};
    for (const key of keys) {
      try {
        if (window.localStorage.getItem(key) === '1') {
          next[key] = true;
        }
      } catch {
        // Ignore storage read errors in restricted browsing contexts.
      }
    }
    setDismissedKeys(next);
    setHydratedSignature(signature);
  }, [signature]);

  const dismissItem = React.useCallback((item: AnnouncementRow) => {
    if (!isPinnedBarCategory(item.category) || !isAnnouncementDismissible(item)) return;
    const key = getAnnouncementDismissKey(item.$id, item.$updatedAt);
    setDismissedKeys((prev) => ({ ...prev, [key]: true }));
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(key, '1');
      } catch {
        // Ignore storage write errors in restricted browsing contexts.
      }
    }
  }, []);

  const restoreItem = React.useCallback((item: AnnouncementRow) => {
    const key = getAnnouncementDismissKey(item.$id, item.$updatedAt);
    setDismissedKeys((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem(key);
      } catch {
        // Ignore storage write errors in restricted browsing contexts.
      }
    }
  }, []);

  const ready = hydratedSignature === signature;

  return { dismissedKeys, ready, dismissItem, restoreItem };
}
