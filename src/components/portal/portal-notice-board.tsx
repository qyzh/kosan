'use client';

import * as React from 'react';
import { Pin } from 'lucide-react';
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

interface PortalNoticeBoardProps {
  items: AnnouncementRow[];
  nowMs?: number;
}

export function PortalNoticeBoard({ items, nowMs }: PortalNoticeBoardProps) {
  const [showAll, setShowAll] = React.useState(false);

  if (items.length === 0) return null;

  const visibleItems = showAll ? items : items.slice(0, 2);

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
              <CardTitle className="font-serif text-lg font-medium">Notice Board</CardTitle>
              <Badge variant="brand">
                {items.length} active
              </Badge>
            </div>
            <CardDescription className="text-xs">
              Pinned &amp; active updates from kos management
            </CardDescription>
          </div>
        </div>

        {items.length > 2 ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            touch
            onClick={() => setShowAll((prev) => !prev)}
          >
            {showAll ? 'Show top 2' : `View all (${items.length})`}
          </Button>
        ) : null}
      </CardHeader>

      <CardContent className="p-4 sm:p-5">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {visibleItems.map((item) => {
            const authorRoleLabel = item.createdByRole === 'staff' ? 'Staff' : 'Admin';
            const age = formatRelativeAge(item.startsAt || item.$createdAt, nowMs);
            const windowLabel = formatAnnouncementWindow(item.startsAt, item.endsAt);

            return (
              <NoticeBoardNote key={item.$id} category={item.category}>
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
              </NoticeBoardNote>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
