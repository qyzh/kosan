import type {
  AnnouncementCategory,
  AnnouncementDerivedState,
  AnnouncementService,
  AnnouncementStatus,
  PaymentDerivedStatus,
  PaymentMethod,
  RoomStatus,
  RoomType,
  TenantStatus,
  TicketCategory,
  TicketPriority,
  TicketStatus,
} from './types';

const idrFormatter = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
});

const dateFormatter = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

const dateTimeFormatter = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

export function formatIDR(amount: number): string {
  return idrFormatter.format(amount);
}

export function toDateInputValue(isoValue: string | null | undefined): string {
  if (!isoValue) return '';
  return isoValue.slice(0, 10);
}

export function formatDate(isoValue: string | null | undefined): string {
  if (!isoValue) return '—';
  const datePart = isoValue.slice(0, 10);
  const parsed = new Date(`${datePart}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return datePart;
  return dateFormatter.format(parsed);
}

export function formatDateTime(isoValue: string | null | undefined): string {
  if (!isoValue) return '—';
  const parsed = new Date(isoValue);
  if (Number.isNaN(parsed.getTime())) return isoValue.slice(0, 16);
  return dateTimeFormatter.format(parsed);
}

export function formatRelativeAge(isoValue: string | null | undefined, now = Date.now()): string {
  if (!isoValue) return '—';
  const parsed = new Date(isoValue);
  if (Number.isNaN(parsed.getTime())) return '—';
  const minutes = Math.max(0, Math.floor((now - parsed.getTime()) / 60000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  return `${Math.floor(months / 12)}y ago`;
}

export const ROOM_TYPE_LABELS: Record<RoomType, string> = {
  studio: 'Studio',
  '1br': '1 Bedroom',
  '2br': '2 Bedroom',
};

export const ROOM_STATUS_LABELS: Record<RoomStatus, string> = {
  empty: 'Vacant',
  occupied: 'Occupied',
  maintenance: 'Maintenance',
};

export const TENANT_STATUS_LABELS: Record<TenantStatus, string> = {
  active: 'Active',
  moved_out: 'Moved Out',
};

export const TICKET_CATEGORY_LABELS: Record<TicketCategory, string> = {
  repair: 'Broken / Repair',
  replacement: 'Replacement',
  key_request: 'Duplicate Room Key',
  billing: 'Payment / Bill Issue',
  other: 'Other',
};

export const TICKET_PRIORITY_LABELS: Record<TicketPriority, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
};

export const TICKET_STATUS_LABELS: Record<TicketStatus, string> = {
  open: 'Open',
  in_progress: 'In Progress',
  resolved: 'Resolved',
  closed: 'Closed',
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  transfer: 'Bank Transfer',
  cash: 'Cash',
  other: 'Other',
};

export const PAYMENT_STATUS_LABELS: Record<PaymentDerivedStatus, string> = {
  paid: 'Paid',
  unpaid: 'Unpaid',
  overdue: 'Overdue',
};

export const ANNOUNCEMENT_CATEGORY_LABELS: Record<AnnouncementCategory, string> = {
  general: 'General',
  info: 'Info',
  maintenance: 'Maintenance',
  urgent: 'Urgent',
};

export const ANNOUNCEMENT_SERVICE_LABELS: Record<AnnouncementService, string> = {
  wifi: 'Wi-Fi',
  water: 'Water',
  electricity: 'Electricity',
  building: 'Building',
};

export const ANNOUNCEMENT_STATUS_LABELS: Record<AnnouncementStatus, string> = {
  draft: 'Draft',
  published: 'Published',
  archived: 'Archived',
};

export const ANNOUNCEMENT_DERIVED_STATE_LABELS: Record<AnnouncementDerivedState, string> = {
  live: 'Live',
  scheduled: 'Scheduled',
  draft: 'Draft',
  expired: 'Expired',
  archived: 'Archived',
};

const shortTimeFormatter = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
});

const shortDayMonthTimeFormatter = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

export function formatAnnouncementWindow(
  startsAt: string | null | undefined,
  endsAt: string | null | undefined
): string {
  const start = startsAt ? new Date(startsAt) : null;
  const end = endsAt ? new Date(endsAt) : null;
  const validStart = start && !Number.isNaN(start.getTime()) ? start : null;
  const validEnd = end && !Number.isNaN(end.getTime()) ? end : null;

  if (validStart && validEnd) {
    const sameDay =
      validStart.getFullYear() === validEnd.getFullYear() &&
      validStart.getMonth() === validEnd.getMonth() &&
      validStart.getDate() === validEnd.getDate();
    if (sameDay) {
      return `${shortDayMonthTimeFormatter.format(validStart)}–${shortTimeFormatter.format(validEnd)}`;
    }
    return `${shortDayMonthTimeFormatter.format(validStart)} → ${shortDayMonthTimeFormatter.format(validEnd)}`;
  }
  if (validEnd) {
    return `Until ${shortDayMonthTimeFormatter.format(validEnd)}`;
  }
  if (validStart) {
    return `From ${shortDayMonthTimeFormatter.format(validStart)}`;
  }
  return 'Active now';
}

const periodFormatter = new Intl.DateTimeFormat('en-GB', {
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

export function formatPeriodLabel(period: string): string {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) {
    return period;
  }
  const [year, month] = period.split('-').map(Number);
  return periodFormatter.format(new Date(Date.UTC(year, month - 1, 1)));
}
