import * as React from 'react';
import { AlertTriangle, Info, Megaphone, Wrench } from 'lucide-react';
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

export function AnnouncementCategoryIcon({
  category,
}: {
  category: AnnouncementCategory;
}) {
  if (category === 'urgent') {
    return <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />;
  }
  if (category === 'maintenance') {
    return <Wrench className="size-4 shrink-0" aria-hidden="true" />;
  }
  if (category === 'info') {
    return <Info className="size-4 shrink-0" aria-hidden="true" />;
  }
  return <Megaphone className="size-4 shrink-0" aria-hidden="true" />;
}

/**
 * Active window ("6 Dec, 17:42 → 7 Dec, 18:44") as plain secondary mono text.
 * Used in the pinned bar, notice board and previews so it never competes with
 * the real status badges.
 */
export function AnnouncementWindowLabel({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn('font-mono text-xs leading-4 opacity-80', className)}
    >
      {children}
    </span>
  );
}
