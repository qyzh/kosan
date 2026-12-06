import * as React from 'react';
import { AlertTriangle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge, BadgeDot } from '@/components/ui/badge';
import {
  ANNOUNCEMENT_CATEGORY_LABELS,
  ANNOUNCEMENT_DERIVED_STATE_LABELS,
  ANNOUNCEMENT_SERVICE_LABELS,
} from '@/lib/format';
import type {
  AnnouncementCategory,
  AnnouncementDerivedState,
  AnnouncementService,
} from '@/lib/types';

export function AnnouncementCategoryBadge({ category }: { category: AnnouncementCategory }) {
  if (category === 'urgent') {
    return (
      <Badge variant="destructive">
        <AlertTriangle />
        {ANNOUNCEMENT_CATEGORY_LABELS[category]}
      </Badge>
    );
  }
  if (category === 'maintenance') {
    return (
      <Badge variant="warning">
        <BadgeDot />
        {ANNOUNCEMENT_CATEGORY_LABELS[category]}
      </Badge>
    );
  }
  if (category === 'info') {
    return (
      <Badge variant="info">
        <BadgeDot />
        {ANNOUNCEMENT_CATEGORY_LABELS[category]}
      </Badge>
    );
  }
  return (
    <Badge variant="neutral">
      {ANNOUNCEMENT_CATEGORY_LABELS[category]}
    </Badge>
  );
}

export function AnnouncementServiceBadge({ service }: { service: AnnouncementService }) {
  return (
    <Badge variant="neutral">
      {ANNOUNCEMENT_SERVICE_LABELS[service]}
    </Badge>
  );
}

export function AnnouncementStateBadge({ state }: { state: AnnouncementDerivedState }) {
  if (state === 'live') {
    return (
      <Badge variant="success">
        <BadgeDot />
        {ANNOUNCEMENT_DERIVED_STATE_LABELS[state]}
      </Badge>
    );
  }
  if (state === 'scheduled') {
    return (
      <Badge variant="info">
        <BadgeDot />
        {ANNOUNCEMENT_DERIVED_STATE_LABELS[state]}
      </Badge>
    );
  }
  if (state === 'expired') {
    return (
      <Badge variant="outline">
        {ANNOUNCEMENT_DERIVED_STATE_LABELS[state]}
      </Badge>
    );
  }
  if (state === 'archived') {
    return (
      <Badge variant="secondary">
        {ANNOUNCEMENT_DERIVED_STATE_LABELS[state]}
      </Badge>
    );
  }
  return (
    <Badge variant="neutral">
      {ANNOUNCEMENT_DERIVED_STATE_LABELS[state]}
    </Badge>
  );
}

const WINDOW_RANGE_SEPARATOR = ' → ';

/**
 * Active window ("6 Dec, 17:42 → 7 Dec, 18:44") as plain secondary mono text.
 * Used in the pinned bar, notice board and previews so it never competes with
 * the real status badges. Each date-time is kept on one line; a long range can
 * only wrap right after the arrow, never in the middle of a date.
 */
export function AnnouncementWindowLabel({
  children,
  className,
}: {
  children: string;
  className?: string;
}) {
  const separatorIndex = children.indexOf(WINDOW_RANGE_SEPARATOR);
  const parts =
    separatorIndex === -1
      ? [children]
      : [
          `${children.slice(0, separatorIndex)} →`,
          children.slice(separatorIndex + WINDOW_RANGE_SEPARATOR.length),
        ];

  return (
    <span className={cn('font-mono text-xs leading-4 opacity-80', className)}>
      {parts.map((part, index) => (
        <React.Fragment key={part}>
          {index > 0 ? ' ' : null}
          <span className="whitespace-nowrap">{part}</span>
        </React.Fragment>
      ))}
    </span>
  );
}
