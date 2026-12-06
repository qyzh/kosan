'use client';

import * as React from 'react';
import { Pin } from 'lucide-react';
import {
  getAnnouncementAnchorId,
  isAnnouncementDismissedFromBar,
  PORTAL_NOTICE_BOARD_HEADING_ID,
  selectCollapsedNoticeBoardItems,
} from '@/lib/announcements';
import { formatAnnouncementWindow, formatRelativeAge } from '@/lib/format';
import type { AnnouncementRow } from '@/lib/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { NoticeBoardNote } from '@/components/ui/notice';
import {
  AnnouncementCategoryBadge,
  AnnouncementServiceBadge,
  AnnouncementWindowLabel,
} from '@/components/announcements/announcement-badges';

export interface NoticeBoardFocusRequest {
  id: string;
  nonce: number;
}

interface PortalNoticeBoardProps {
  items: AnnouncementRow[];
  nowMs?: number;
  dismissedKeys?: Readonly<Record<string, boolean>>;
  onRestoreToBar?: (item: AnnouncementRow) => void;
  focusRequest?: NoticeBoardFocusRequest | null;
}

export function PortalNoticeBoard({
  items,
  nowMs,
  dismissedKeys,
  onRestoreToBar,
  focusRequest,
}: PortalNoticeBoardProps) {
  const [showAll, setShowAll] = React.useState(false);
  const [highlightedId, setHighlightedId] = React.useState<string | null>(null);
  const lastHandledNonceRef = React.useRef<number | null>(null);
  const highlightTimerRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    return () => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  const collapsedItems = React.useMemo(
    () => selectCollapsedNoticeBoardItems(items, dismissedKeys ?? {}),
    [items, dismissedKeys]
  );
  const hasHiddenItems = collapsedItems.length < items.length;
  const visibleItems = showAll ? items : collapsedItems;

  React.useEffect(() => {
    if (!focusRequest || lastHandledNonceRef.current === focusRequest.nonce) {
      return;
    }

    const targetExists = items.some((item) => item.$id === focusRequest.id);
    if (!targetExists) return;

    const isTargetVisible = visibleItems.some((item) => item.$id === focusRequest.id);
    if (!isTargetVisible && !showAll) {
      setShowAll(true);
      return;
    }

    lastHandledNonceRef.current = focusRequest.nonce;

    const el = document.getElementById(getAnnouncementAnchorId(focusRequest.id));
    if (el) {
      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      el.scrollIntoView({
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
        block: 'center',
      });
      el.focus({ preventScroll: true });
    }

    setHighlightedId(focusRequest.id);
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightedId((current) => (current === focusRequest.id ? null : current));
      highlightTimerRef.current = null;
    }, 1800);
  }, [focusRequest, items, visibleItems, showAll]);

  if (items.length === 0) return null;

  return (
    <Card tone="brand">
      <CardHeader
        bordered
        hatch
        className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0 p-4 sm:p-5"
      >
        <div className="flex items-start gap-2.5">
          <Pin className="mt-1 size-4 shrink-0 text-foreground" aria-hidden="true" />
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle
                id={PORTAL_NOTICE_BOARD_HEADING_ID}
                tabIndex={-1}
                className="font-serif text-lg font-medium"
              >
                Notice Board
              </CardTitle>
              <Badge variant="brand">
                {items.length} active
              </Badge>
            </div>
            <CardDescription className="text-xs">
              All active updates from kos management
            </CardDescription>
          </div>
        </div>

        {hasHiddenItems ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            touch
            onClick={() => setShowAll((prev) => !prev)}
          >
            {showAll
              ? collapsedItems.length === 2
                ? 'Show top 2'
                : 'Show fewer'
              : `View all (${items.length})`}
          </Button>
        ) : null}
      </CardHeader>

      <CardContent className="p-4 sm:p-5">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {visibleItems.map((item) => {
            const authorRoleLabel = item.createdByRole === 'staff' ? 'Staff' : 'Admin';
            const age = formatRelativeAge(item.startsAt || item.$createdAt, nowMs);
            const windowLabel = formatAnnouncementWindow(item.startsAt, item.endsAt);
            const isDismissedFromBar = dismissedKeys
              ? isAnnouncementDismissedFromBar(item, dismissedKeys)
              : false;

            return (
              <NoticeBoardNote
                key={item.$id}
                id={getAnnouncementAnchorId(item.$id)}
                tabIndex={-1}
                category={item.category}
                highlighted={highlightedId === item.$id}
              >
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <AnnouncementCategoryBadge category={item.category} />
                    {item.service ? (
                      <AnnouncementServiceBadge service={item.service} />
                    ) : null}
                  </div>
                  <span className="font-mono text-xs text-neutral-foreground">
                    {item.pinned ? `Pinned · ${age}` : age}
                  </span>
                </div>

                <h3 className="mb-1 text-sm font-semibold text-foreground">{item.title}</h3>
                <p className="mb-2.5 whitespace-pre-wrap text-xs leading-relaxed text-neutral-foreground">
                  {item.body}
                </p>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-border pt-2 text-xs text-neutral-foreground">
                  <span>
                    Posted by <strong className="text-foreground">{item.createdByName}</strong> (
                    {authorRoleLabel})
                  </span>
                  <AnnouncementWindowLabel>{windowLabel}</AnnouncementWindowLabel>
                </div>

                {isDismissedFromBar && onRestoreToBar ? (
                  <div className="mt-1.5 flex justify-end">
                    <Button
                      type="button"
                      variant="ghost-muted"
                      size="xs"
                      touch
                      onClick={() => onRestoreToBar(item)}
                    >
                      Show in top bar again
                    </Button>
                  </div>
                ) : null}
              </NoticeBoardNote>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
