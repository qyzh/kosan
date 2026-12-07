import { z } from 'zod';
import {
  ANNOUNCEMENT_AUDIENCES,
  ANNOUNCEMENT_CATEGORIES,
  ANNOUNCEMENT_SERVICES,
  ANNOUNCEMENT_STATUSES,
  MAX_ANNOUNCEMENT_BODY_LENGTH,
  MAX_ANNOUNCEMENT_TITLE_LENGTH,
} from './announcements';
import {
  PAYMENT_METHODS,
  ROOM_STATUSES,
  ROOM_TYPES,
  TENANT_STATUSES,
  TICKET_CATEGORIES,
  TICKET_PRIORITIES,
  TICKET_STATUSES,
} from './types';
import { isEmailIdentifier, isValidLoginId } from './user-handles';
import { isValidBillId } from './bills';

/** Optional related bill (`payments` row ID); empty means no bill. */
const optionalBillIdSchema = z
  .string()
  .trim()
  .refine((v) => v === '' || isValidBillId(v), 'Select a valid bill')
  .optional()
  .default('');

const emailCheckSchema = z.string().email();

export const loginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(1, 'Email or User ID is required')
    .refine(
      (value) =>
        isEmailIdentifier(value)
          ? emailCheckSchema.safeParse(value).success
          : isValidLoginId(value),
      'Enter a valid email address or User ID (e.g. budi#482)'
    ),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

export type LoginFormValues = z.infer<typeof loginSchema>;

export const roomFormSchema = z.object({
  number: z
    .string()
    .trim()
    .min(1, 'Room number is required')
    .max(16, 'Room number must be at most 16 characters'),
  floor: z
    .string()
    .trim()
    .refine((v) => v === '' || /^-?\d+$/.test(v), 'Floor must be a whole number')
    .refine((v) => {
      if (v === '') return true;
      const n = Number(v);
      return n >= 0 && n <= 99;
    }, 'Floor must be between 0 and 99'),
  type: z.enum(ROOM_TYPES, { error: 'Select a valid room type' }),
  pricePerMonth: z
    .string()
    .trim()
    .min(1, 'Monthly price is required')
    .refine((v) => /^\d+$/.test(v), 'Price must be a positive whole number')
    .refine((v) => Number(v) > 0, 'Price must be greater than 0'),
  status: z.enum(ROOM_STATUSES, { error: 'Select a valid room status' }),
  facilities: z.string().trim().max(1000, 'Facilities note is too long'),
  note: z.string().trim().max(2000, 'Note is too long'),
});

export type RoomFormValues = z.infer<typeof roomFormSchema>;

export const tenantFormSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Tenant name is required')
      .max(100, 'Name must be at most 100 characters'),
    phone: z
      .string()
      .trim()
      .min(6, 'Phone number must be at least 6 characters')
      .max(20, 'Phone number must be at most 20 characters'),
    idNumber: z
      .string()
      .trim()
      .min(6, 'ID number (NIK / KTP) is required')
      .max(32, 'ID number must be at most 32 characters'),
    origin: z.string().trim().max(100, 'Origin must be at most 100 characters'),
    moveInDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Move-in date must be YYYY-MM-DD'),
    moveOutDate: z
      .string()
      .trim()
      .refine(
        (v) => v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v),
        'Move-out date must be YYYY-MM-DD'
      ),
    dueDay: z
      .string()
      .trim()
      .min(1, 'Billing due day is required')
      .refine((v) => /^\d+$/.test(v), 'Due day must be a whole number')
      .refine((v) => {
        const n = Number(v);
        return n >= 1 && n <= 28;
      }, 'Due day must be between 1 and 28'),
    status: z.enum(TENANT_STATUSES, { error: 'Select a valid tenant status' }),
    room: z.string().trim(),
    userId: z
      .string()
      .trim()
      .max(64, 'Appwrite User ID must be at most 64 characters')
      .refine(
        (v) => v === '' || /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(v),
        'User ID may only contain letters, numbers, dots, hyphens, and underscores'
      ),
    loginId: z
      .string()
      .trim()
      .refine(
        (v) => v === '' || isValidLoginId(v),
        'Login User ID must follow <handle>#<3-digits> (e.g. budi#482)'
      ),
  })
  .superRefine((values, ctx) => {
    if (values.moveOutDate && values.moveOutDate < values.moveInDate) {
      ctx.addIssue({
        code: 'custom',
        path: ['moveOutDate'],
        message: 'Move-out date cannot be earlier than move-in date',
      });
    }
  });

export type TenantFormValues = z.infer<typeof tenantFormSchema>;

/**
 * Resident-editable profile fields only. `.strict()` rejects lease/identity
 * fields and link overrides instead of silently ignoring them.
 */
export const residentProfileUpdateSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Name is required')
      .max(100, 'Name must be at most 100 characters'),
    phone: z
      .string()
      .trim()
      .min(6, 'Phone number must be at least 6 characters')
      .max(20, 'Phone number must be at most 20 characters'),
    origin: z.string().trim().max(100, 'Origin must be at most 100 characters'),
    avatarFileId: z
      .string()
      .trim()
      .regex(/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/, 'Invalid avatar file ID')
      .nullable()
      .optional(),
  })
  .strict();

export type ResidentProfileUpdateValues = z.infer<typeof residentProfileUpdateSchema>;

export const accountAvatarUpdateSchema = z
  .object({
    avatarFileId: z
      .string()
      .trim()
      .regex(/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/, 'Invalid avatar file ID')
      .nullable(),
  })
  .strict();

export type AccountAvatarUpdateValues = z.infer<typeof accountAvatarUpdateSchema>;

export const passwordChangeSchema = z
  .object({
    currentPassword: z.string().min(8, 'Current password must be at least 8 characters'),
    newPassword: z
      .string()
      .min(8, 'New password must be at least 8 characters')
      .max(72, 'New password must be at most 72 characters'),
  })
  .strict();

export type PasswordChangeValues = z.infer<typeof passwordChangeSchema>;

export const addonFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Add-on name is required')
    .max(100, 'Name must be at most 100 characters'),
  description: z.string().trim().max(1000, 'Description is too long'),
  pricePerMonth: z
    .string()
    .trim()
    .min(1, 'Monthly price is required')
    .refine((v) => /^\d+$/.test(v), 'Price must be a non-negative whole number'),
  isActive: z.boolean(),
});

export type AddonFormValues = z.infer<typeof addonFormSchema>;

export const roomAddonFormSchema = z.object({
  addon: z.string().trim().min(1, 'Select an add-on from the catalog'),
  customPricePerMonth: z
    .string()
    .trim()
    .refine(
      (v) => v === '' || /^\d+$/.test(v),
      'Custom price must be a non-negative whole number'
    ),
  notes: z.string().trim().max(1000, 'Notes are too long'),
  isActive: z.boolean(),
});

export type RoomAddonFormValues = z.infer<typeof roomAddonFormSchema>;

export const ticketCreateSchema = z.object({
  category: z.enum(TICKET_CATEGORIES, { error: 'Select a ticket category' }),
  title: z
    .string()
    .trim()
    .min(3, 'Title must be at least 3 characters')
    .max(160, 'Title must be at most 160 characters'),
  description: z
    .string()
    .trim()
    .min(5, 'Describe the issue or request in at least 5 characters')
    .max(4000, 'Description is too long'),
  priority: z.enum(TICKET_PRIORITIES, { error: 'Select a valid priority' }),
  room: z.string().trim(),
  tenant: z.string().trim(),
  paymentId: optionalBillIdSchema,
});

export type TicketCreateFormValues = z.infer<typeof ticketCreateSchema>;

export const ticketManageSchema = z.object({
  status: z.enum(TICKET_STATUSES, { error: 'Select a valid ticket status' }),
  priority: z.enum(TICKET_PRIORITIES, { error: 'Select a valid priority' }),
  adminNotes: z.string().trim().max(4000, 'Admin notes are too long'),
  paymentId: optionalBillIdSchema,
});

export type TicketManageFormValues = z.infer<typeof ticketManageSchema>;

export const ticketMessageCreateSchema = z
  .object({
    body: z
      .string()
      .trim()
      .max(4000, 'Message must be at most 4000 characters')
      .optional()
      .default(''),
    attachmentFileId: z
      .string()
      .trim()
      .max(64, 'Invalid attachment reference')
      .nullable()
      .optional()
      .transform((value) => (value ? value : null)),
    isInternal: z.boolean().optional().default(false),
  })
  .superRefine((values, ctx) => {
    if (!values.body && !values.attachmentFileId) {
      ctx.addIssue({
        code: 'custom',
        path: ['body'],
        message: 'Write a message or attach a photo/file.',
      });
    }
  });

export type TicketMessageCreateValues = z.infer<typeof ticketMessageCreateSchema>;

export const PERIOD_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

export const paymentCreateSchema = z.object({
  tenant: z.string().trim().min(1, 'Select a tenant'),
  period: z
    .string()
    .trim()
    .regex(PERIOD_REGEX, 'Period must be YYYY-MM (e.g. 2026-11)'),
  amount: z
    .string()
    .trim()
    .min(1, 'Bill amount is required')
    .refine((v) => /^\d+$/.test(v), 'Amount must be a positive whole number')
    .refine((v) => Number(v) > 0, 'Amount must be greater than 0'),
  dueDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Due date must be YYYY-MM-DD'),
  paidDate: z
    .string()
    .trim()
    .refine(
      (v) => v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v),
      'Paid date must be YYYY-MM-DD'
    ),
  method: z.union([z.literal(''), z.enum(PAYMENT_METHODS)]),
  note: z.string().trim().max(2000, 'Note is too long'),
});

export type PaymentCreateFormValues = z.infer<typeof paymentCreateSchema>;

export const paymentManageSchema = z.object({
  paidDate: z
    .string()
    .trim()
    .refine(
      (v) => v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v),
      'Paid date must be YYYY-MM-DD'
    ),
  method: z.union([z.literal(''), z.enum(PAYMENT_METHODS)]),
  note: z.string().trim().max(2000, 'Note is too long'),
});

export type PaymentManageFormValues = z.infer<typeof paymentManageSchema>;

export const announcementFormSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, 'Title is required')
      .max(
        MAX_ANNOUNCEMENT_TITLE_LENGTH,
        `Title must be at most ${MAX_ANNOUNCEMENT_TITLE_LENGTH} characters`
      ),
    body: z
      .string()
      .trim()
      .min(1, 'Message is required')
      .max(
        MAX_ANNOUNCEMENT_BODY_LENGTH,
        `Message must be at most ${MAX_ANNOUNCEMENT_BODY_LENGTH} characters`
      ),
    category: z.enum(ANNOUNCEMENT_CATEGORIES, { error: 'Select a valid category' }),
    service: z.union([z.literal(''), z.enum(ANNOUNCEMENT_SERVICES)]),
    startsAt: z.string().trim(),
    endsAt: z.string().trim(),
    pinned: z.boolean(),
    audience: z.enum(ANNOUNCEMENT_AUDIENCES, { error: 'Select an audience' }),
    roomIds: z.array(z.string().trim()),
    status: z.enum(ANNOUNCEMENT_STATUSES),
  })
  .superRefine((values, ctx) => {
    if (values.startsAt && Number.isNaN(Date.parse(values.startsAt))) {
      ctx.addIssue({
        code: 'custom',
        path: ['startsAt'],
        message: 'Enter a valid start date and time',
      });
    }
    if (values.endsAt) {
      const endMs = Date.parse(values.endsAt);
      if (Number.isNaN(endMs)) {
        ctx.addIssue({
          code: 'custom',
          path: ['endsAt'],
          message: 'Enter a valid end date and time',
        });
      } else {
        const startMs = values.startsAt ? Date.parse(values.startsAt) : Date.now();
        if (!Number.isNaN(startMs) && endMs <= startMs) {
          ctx.addIssue({
            code: 'custom',
            path: ['endsAt'],
            message: 'End date/time must be after start date/time',
          });
        }
      }
    }
    if (values.audience === 'rooms' && values.roomIds.length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['roomIds'],
        message: 'Select at least one target room',
      });
    }
  });

export type AnnouncementFormValues = z.infer<typeof announcementFormSchema>;
