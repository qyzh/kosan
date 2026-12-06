import { AlertTriangle, Info, Megaphone, Wrench } from 'lucide-react';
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

export function AnnouncementCategoryBadge({
  category,
  size = 'xs',
}: {
  category: AnnouncementCategory;
  size?: 'default' | 'xs';
}) {
  if (category === 'urgent') {
    return (
      <Badge variant="destructive" size={size}>
        <AlertTriangle />
        {ANNOUNCEMENT_CATEGORY_LABELS[category]}
      </Badge>
    );
  }
  if (category === 'maintenance') {
    return (
      <Badge variant="warning" size={size}>
        <BadgeDot />
        {ANNOUNCEMENT_CATEGORY_LABELS[category]}
      </Badge>
    );
  }
  if (category === 'info') {
    return (
      <Badge variant="info" size={size}>
        <BadgeDot />
        {ANNOUNCEMENT_CATEGORY_LABELS[category]}
      </Badge>
    );
  }
  return (
    <Badge variant="neutral" size={size}>
      {ANNOUNCEMENT_CATEGORY_LABELS[category]}
    </Badge>
  );
}

export function AnnouncementServiceBadge({
  service,
  size = 'xs',
}: {
  service: AnnouncementService;
  size?: 'default' | 'xs';
}) {
  return (
    <Badge variant="neutral" size={size}>
      {ANNOUNCEMENT_SERVICE_LABELS[service]}
    </Badge>
  );
}

export function AnnouncementStateBadge({
  state,
  size = 'xs',
}: {
  state: AnnouncementDerivedState;
  size?: 'default' | 'xs';
}) {
  if (state === 'live') {
    return (
      <Badge variant="success" size={size}>
        <BadgeDot />
        {ANNOUNCEMENT_DERIVED_STATE_LABELS[state]}
      </Badge>
    );
  }
  if (state === 'scheduled') {
    return (
      <Badge variant="info" size={size}>
        <BadgeDot />
        {ANNOUNCEMENT_DERIVED_STATE_LABELS[state]}
      </Badge>
    );
  }
  if (state === 'expired') {
    return (
      <Badge variant="outline" size={size}>
        {ANNOUNCEMENT_DERIVED_STATE_LABELS[state]}
      </Badge>
    );
  }
  if (state === 'archived') {
    return (
      <Badge variant="secondary" size={size}>
        {ANNOUNCEMENT_DERIVED_STATE_LABELS[state]}
      </Badge>
    );
  }
  return (
    <Badge variant="neutral" size={size}>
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
