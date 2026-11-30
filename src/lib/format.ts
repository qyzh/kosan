import type {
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
