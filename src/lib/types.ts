import type { Models } from 'appwrite';

export const ANNOUNCEMENT_CATEGORIES = ['general', 'info', 'maintenance', 'urgent'] as const;
export type AnnouncementCategory = (typeof ANNOUNCEMENT_CATEGORIES)[number];

export const ANNOUNCEMENT_SERVICES = ['wifi', 'water', 'electricity', 'building'] as const;
export type AnnouncementService = (typeof ANNOUNCEMENT_SERVICES)[number];

export const ANNOUNCEMENT_AUDIENCES = ['all', 'rooms'] as const;
export type AnnouncementAudience = (typeof ANNOUNCEMENT_AUDIENCES)[number];

export const ANNOUNCEMENT_STATUSES = ['draft', 'published', 'archived'] as const;
export type AnnouncementStatus = (typeof ANNOUNCEMENT_STATUSES)[number];

export const ANNOUNCEMENT_DERIVED_STATES = [
  'live',
  'scheduled',
  'draft',
  'expired',
  'archived',
] as const;
export type AnnouncementDerivedState = (typeof ANNOUNCEMENT_DERIVED_STATES)[number];

export const ROOM_TYPES = ['studio', '1br', '2br'] as const;
export type RoomType = (typeof ROOM_TYPES)[number];

export const ROOM_STATUSES = ['empty', 'occupied', 'maintenance'] as const;
export type RoomStatus = (typeof ROOM_STATUSES)[number];

export const TENANT_STATUSES = ['active', 'moved_out'] as const;
export type TenantStatus = (typeof TENANT_STATUSES)[number];

export const TICKET_CATEGORIES = [
  'repair',
  'replacement',
  'key_request',
  'billing',
  'other',
] as const;
export type TicketCategory = (typeof TICKET_CATEGORIES)[number];

export const TICKET_PRIORITIES = ['low', 'medium', 'high'] as const;
export type TicketPriority = (typeof TICKET_PRIORITIES)[number];

export const TICKET_STATUSES = ['open', 'in_progress', 'resolved', 'closed'] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

export const TICKET_SENDER_ROLES = ['admin', 'staff', 'tenant'] as const;
export type TicketSenderRole = (typeof TICKET_SENDER_ROLES)[number];

export const PAYMENT_METHODS = ['transfer', 'cash', 'other'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_DERIVED_STATUSES = ['paid', 'unpaid', 'overdue'] as const;
export type PaymentDerivedStatus = (typeof PAYMENT_DERIVED_STATUSES)[number];

export interface RoomRow extends Models.Row {
  number: string;
  floor?: number | null;
  type: RoomType;
  pricePerMonth: number;
  status: RoomStatus;
  facilities?: string | null;
  note?: string | null;
}

export interface RoomMutationInput {
  number: string;
  floor: number | null;
  type: RoomType;
  pricePerMonth: number;
  status: RoomStatus;
  facilities: string | null;
  note: string | null;
}

/**
 * In Appwrite TablesDB, a manyToOne relationship column may serialize either
 * as the related row's `$id` string or as an expanded row object (or `null`).
 */
export type RoomRelationshipValue = string | RoomRow | null | undefined;

export interface TenantRow extends Models.Row {
  name: string;
  phone: string;
  idNumber: string;
  origin?: string | null;
  moveInDate: string;
  moveOutDate?: string | null;
  dueDay: number;
  idScanFileId?: string | null;
  status: TenantStatus;
  room?: RoomRelationshipValue;
  userId?: string | null;
  roomNumberSnapshot?: string | null;
  /** Optional mirror of `user_handles.avatarFileId` when a deployment has it. */
  avatarFileId?: string | null;
}

export interface TenantMutationInput {
  name: string;
  phone: string;
  idNumber: string;
  origin: string | null;
  moveInDate: string;
  moveOutDate: string | null;
  dueDay: number;
  idScanFileId: string | null;
  status: TenantStatus;
  room: string | null;
  userId: string | null;
  roomNumberSnapshot: string | null;
}

export type TenantRelationshipValue = string | TenantRow | null | undefined;

export interface PaymentRow extends Models.Row {
  tenant?: TenantRelationshipValue;
  period: string;
  amount: number;
  dueDate: string;
  paidDate?: string | null;
  method?: PaymentMethod | null;
  proofFileId?: string | null;
  note?: string | null;
}

export interface PaymentCreateInput {
  tenant: string;
  period: string;
  amount: number;
  dueDate: string;
  paidDate?: string | null;
  method?: PaymentMethod | null;
  proofFileId?: string | null;
  note?: string | null;
}

/**
 * Deliberately excludes `amount`, `tenant`, and `period` so billing-time snapshots
 * cannot be overwritten after a bill has been issued.
 */
export interface PaymentUpdateInput {
  paidDate: string | null;
  method: PaymentMethod | null;
  proofFileId: string | null;
  note: string | null;
}

export interface TicketRow extends Models.Row {
  room?: RoomRelationshipValue;
  tenant?: TenantRelationshipValue;
  reporterUserId: string;
  roomNumberSnapshot?: string | null;
  category: TicketCategory;
  title: string;
  description: string;
  priority: TicketPriority;
  status: TicketStatus;
  attachmentFileId?: string | null;
  adminNotes?: string | null;
  resolvedAt?: string | null;
  /** Optional until `npm run setup` adds the chat summary columns. */
  lastMessageAt?: string | null;
  /** Optional until `npm run setup` adds the chat summary columns. */
  lastResponderRole?: TicketSenderRole | null;
  /**
   * Related bill: a plain `payments` row ID (not a relationship, because
   * residents cannot read `payments`). Optional until `npm run setup` adds it.
   */
  paymentId?: string | null;
  /** Billing period (`YYYY-MM`) of the related bill, kept if the bill is deleted. */
  paymentPeriodSnapshot?: string | null;
}

export interface TicketMessageRow extends Models.Row {
  ticketId: string;
  senderUserId: string;
  senderRole: TicketSenderRole;
  senderName: string;
  body?: string | null;
  attachmentFileId?: string | null;
  isInternal?: boolean | null;
}

export interface TicketCreateInput {
  room: string | null;
  tenant: string | null;
  reporterUserId: string;
  roomNumberSnapshot: string | null;
  category: TicketCategory;
  title: string;
  description: string;
  priority: TicketPriority;
  status?: TicketStatus;
  attachmentFileId?: string | null;
  adminNotes?: string | null;
  /** Related bill; only written when set, so tickets still save before setup re-runs. */
  paymentId?: string | null;
  paymentPeriodSnapshot?: string | null;
}

export interface TicketUpdateInput {
  priority: TicketPriority;
  status: TicketStatus;
  adminNotes: string | null;
  resolvedAt: string | null;
  /**
   * Set, change (`{ paymentId, paymentPeriodSnapshot }`) or clear (`null`) the
   * related bill. Leave `undefined` to keep the current link untouched.
   */
  bill?: TicketBillLink | null;
}

export interface TicketBillLink {
  paymentId: string;
  paymentPeriodSnapshot: string;
}

/**
 * What a resident may see of one of their own bills, from the portal routes.
 * Deliberately no proof file ID, note or tenant reference.
 */
export interface BillSummary {
  $id: string;
  period: string;
  amount: number;
  dueDate: string;
  paidDate: string | null;
  method: PaymentMethod | null;
  hasProof: boolean;
}

export interface RoomAddonRow extends Models.Row {
  room?: RoomRelationshipValue;
  addon?: AddonRelationshipValue;
  pairKey?: string | null;
  isActive: boolean;
  customPricePerMonth?: number | null;
  notes?: string | null;
}

export interface AddonRow extends Models.Row {
  name: string;
  description?: string | null;
  pricePerMonth: number;
  isActive: boolean;
}

export interface AddonMutationInput {
  name: string;
  description: string | null;
  pricePerMonth: number;
  isActive: boolean;
}

export type AddonRelationshipValue = string | AddonRow | null | undefined;

export interface RoomAddonMutationInput {
  room: string;
  addon: string;
  isActive: boolean;
  customPricePerMonth: number | null;
  notes: string | null;
}

export interface RoomAddonUpdateInput {
  isActive: boolean;
  customPricePerMonth: number | null;
  notes: string | null;
}

export interface UserHandleRow extends Models.Row {
  authUserId: string;
  loginId: string;
  customByAdmin?: boolean | null;
  /** Canonical per-Auth-user avatar pointer; may be absent until setup is re-run. */
  avatarFileId?: string | null;
}

export interface AnnouncementRow extends Models.Row {
  title: string;
  body: string;
  category: AnnouncementCategory;
  service?: AnnouncementService | null;
  startsAt: string;
  endsAt?: string | null;
  pinned?: boolean | null;
  audience: AnnouncementAudience;
  roomIds?: string[] | null;
  status: AnnouncementStatus;
  createdBy: string;
  createdByName: string;
  /**
   * Optional author role label enriched by the portal feed endpoint (`Admin` / `Staff`)
   * so residents see "Posted by <name> (Admin/Staff)".
   */
  createdByRole?: 'admin' | 'staff';
}

export interface AnnouncementMutationInput {
  title: string;
  body: string;
  category: AnnouncementCategory;
  service: AnnouncementService | null;
  startsAt: string;
  endsAt: string | null;
  pinned: boolean;
  audience: AnnouncementAudience;
  roomIds: string[];
  status: AnnouncementStatus;
}

function extractRelationshipId<T extends Models.Row>(
  value: string | T | null | undefined
): string | null {
  if (!value) return null;
  if (typeof value === 'string') return value;
  if (typeof value === 'object' && '$id' in value && typeof value.$id === 'string') {
    return value.$id;
  }
  return null;
}

export function extractRoomId(room: RoomRelationshipValue): string | null {
  return extractRelationshipId(room);
}

export function extractTenantId(tenant: TenantRelationshipValue): string | null {
  return extractRelationshipId(tenant);
}

export function extractTenantData(
  tenant: TenantRelationshipValue,
  tenantsById?: Map<string, TenantRow>
): TenantRow | null {
  if (!tenant) return null;
  if (typeof tenant === 'object' && '$id' in tenant && 'name' in tenant) {
    return tenant;
  }
  const id = extractTenantId(tenant);
  if (!id) return null;
  return tenantsById?.get(id) ?? null;
}

export function extractAddonId(addon: AddonRelationshipValue): string | null {
  return extractRelationshipId(addon);
}

export function extractAddonData(
  addon: AddonRelationshipValue,
  addonsById?: Map<string, AddonRow>
): AddonRow | null {
  if (!addon) return null;
  if (typeof addon === 'object' && '$id' in addon && 'pricePerMonth' in addon) {
    return addon;
  }
  const id = extractAddonId(addon);
  if (!id) return null;
  return addonsById?.get(id) ?? null;
}

export function extractRoomLabel(
  room: RoomRelationshipValue,
  roomsById?: Map<string, RoomRow>
): { id: string; number: string; type?: RoomType; floor?: number | null } | null {
  if (!room) return null;

  if (typeof room === 'object' && '$id' in room) {
    return {
      id: room.$id,
      number: room.number,
      type: room.type,
      floor: room.floor,
    };
  }

  if (typeof room === 'string') {
    const matched = roomsById?.get(room);
    if (matched) {
      return {
        id: matched.$id,
        number: matched.number,
        type: matched.type,
        floor: matched.floor,
      };
    }
    return { id: room, number: room };
  }

  return null;
}

/**
 * A ticket is waiting on admin/staff when the resident spoke last and the
 * ticket is still active. Summary columns may be absent before setup is re-run.
 */
export function isTicketWaitingOnAdmin(ticket: TicketRow): boolean {
  return (
    (ticket.status === 'open' || ticket.status === 'in_progress') &&
    ticket.lastResponderRole === 'tenant'
  );
}

export function getTicketLastActivity(ticket: TicketRow): string | null {
  return ticket.lastMessageAt ?? ticket.$updatedAt ?? ticket.$createdAt ?? null;
}
