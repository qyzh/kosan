'use client';

import * as React from 'react';
import { ChevronDown, ChevronUp, X } from 'lucide-react';
import {
  getAnnouncementDismissKey,
  isAnnouncementDismissible,
} from '@/lib/announcements';
import {
  ANNOUNCEMENT_SERVICE_LABELS,
  formatAnnouncementWindow,
  formatRelativeAge,
} from '@/lib/format';
import type { AnnouncementRow } from '@/lib/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { NoticeBarItem } from '@/components/ui/notice';
import {
  AnnouncementCategoryBadge,
  AnnouncementCategoryIcon,
} from '@/components/announcements/announcement-badges';

interface PortalPinnedNoticeBarProps {
  items: AnnouncementRow[];
  nowMs?: number;
}

export function PortalPinnedNoticeBar({ items, nowMs }: PortalPinnedNoticeBarProps) {
  const [expandedIds, setExpandedIds] = React.useState<Record<string, boolean>>({});
  const [dismissedKeys, setDismissedKeys] = React.useState<Record<string, boolean>>({});
  const [showAll, setShowAll] = React.useState(false);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const next: Record<string, boolean> = {};
    for (const item of items) {
      if (!isAnnouncementDismissible(item)) continue;
      const key = getAnnouncementDismissKey(item.$id, item.$updatedAt);
      try {
        if (window.localStorage.getItem(key) === '1') {
          next[key] = true;
        }
      } catch {
        // Ignore storage read errors in restricted browsing contexts.
      }
    }
    setDismissedKeys(next);
  }, [items]);

  const visibleItems = React.useMemo(
    () =>
      items.filter((item) => {
        if (!isAnnouncementDismissible(item)) return true;
        const key = getAnnouncementDismissKey(item.$id, item.$updatedAt);
        return !dismissedKeys[key];
      }),
    [items, dismissedKeys]
  );

  if (visibleItems.length === 0) return null;

  const primaryItem = visibleItems[0];
  const extraItems = visibleItems.slice(1);
  const displayedItems = showAll ? visibleItems : [primaryItem];

  function toggleExpanded(id: string) {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function handleDismiss(item: AnnouncementRow) {
    if (!isAnnouncementDismissible(item)) return;
    const key = getAnnouncementDismissKey(item.$id, item.$updatedAt);
    setDismissedKeys((prev) => ({ ...prev, [key]: true }));
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(key, '1');
      } catch {
        // Ignore storage write errors in restricted browsing contexts.
      }
    }
  }

  return (
    <section aria-label="Pinned alerts" className="border-b border-border bg-card">
      {displayedItems.map((item, index) => {
        const isPrimary = index === 0;
        const isExpanded = Boolean(expandedIds[item.$id]);
        const dismissible = isAnnouncementDismissible(item);
        const authorRoleLabel = item.createdByRole === 'staff' ? 'Staff' : 'Admin';
        const windowLabel = formatAnnouncementWindow(item.startsAt, item.endsAt);

        return (
          <NoticeBarItem key={item.$id} category={item.category} surface="banner">
            <div className="mx-auto max-w-5xl">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                  <AnnouncementCategoryIcon category={item.category} />
                  <AnnouncementCategoryBadge category={item.category} />
                  <span className="text-xs font-semibold sm:text-sm">{item.title}</span>
                  <Badge
                    variant={item.category === 'urgent' ? 'destructive-soft' : 'neutral'}
                    size="xs"
                    font="mono"
                  >
                    {windowLabel}
                  </Badge>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    touch
                    aria-expanded={isExpanded}
                    onClick={() => toggleExpanded(item.$id)}
                  >
                    {isExpanded ? (
                      <>
                        Show less
                        <ChevronUp className="size-3" />
                      </>
                    ) : (
                      <>
                        Read more
                        <ChevronDown className="size-3" />
                      </>
                    )}
                  </Button>

                  {isPrimary && extraItems.length > 0 ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      touch
                      aria-expanded={showAll}
                      onClick={() => setShowAll((prev) => !prev)}
                    >
                      {showAll ? 'Hide extra' : `+${extraItems.length} more`}
                    </Button>
                  ) : null}

                  {dismissible ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      touch
                      aria-label={`Dismiss ${item.title}`}
                      onClick={() => handleDismiss(item)}
                    >
                      <X className="size-3.5" />
                    </Button>
                  ) : (
                    <Badge variant="destructive-soft" size="xs">
                      Pinned
                    </Badge>
                  )}
                </div>
              </div>

              {isExpanded ? (
                <div className="mt-2.5 space-y-1.5 border-t border-dashed border-current pt-2 text-xs leading-relaxed">
                  <p className="whitespace-pre-wrap">{item.body}</p>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 opacity-90">
                    <span>
                      Audience:{' '}
                      <strong>
                        {item.audience === 'rooms' ? 'Selected rooms' : 'All residents'}
                      </strong>
                    </span>
                    {item.service ? (
                      <span>
                        Service: <strong>{ANNOUNCEMENT_SERVICE_LABELS[item.service]}</strong>
                      </span>
                    ) : null}
                    <span>
                      Posted by <strong>{item.createdByName}</strong> ({authorRoleLabel}),{' '}
                      {formatRelativeAge(item.startsAt || item.$createdAt, nowMs)}
                    </span>
                  </div>
                </div>
              ) : null}
            </div>
          </NoticeBarItem>
        );
      })}
    </section>
  );
}
