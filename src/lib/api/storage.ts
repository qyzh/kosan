import { ID, Permission, Role, type Models } from 'appwrite';
import { APPWRITE_CONFIG, storage } from '@/lib/appwrite';

const { adminTeamId, bucketId } = APPWRITE_CONFIG;

export const MAX_TICKET_ATTACHMENT_BYTES = 5 * 1024 * 1024; // 5 MiB
export const ALLOWED_TICKET_ATTACHMENT_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'pdf'] as const;
export const TICKET_ATTACHMENT_ACCEPT =
  'image/jpeg,image/png,image/webp,image/gif,application/pdf';

export function validateTicketAttachment(file: File): string | null {
  if (file.size <= 0) {
    return 'Selected file is empty.';
  }
  if (file.size > MAX_TICKET_ATTACHMENT_BYTES) {
    return 'File is too large. Maximum allowed size is 5 MB.';
  }
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (
    !ALLOWED_TICKET_ATTACHMENT_EXTENSIONS.includes(
      ext as (typeof ALLOWED_TICKET_ATTACHMENT_EXTENSIONS)[number]
    )
  ) {
    return 'Unsupported file type. Allowed formats: JPG, PNG, WEBP, GIF, or PDF.';
  }
  return null;
}

export async function uploadTicketAttachment(
  file: File,
  ownerUserId: string
): Promise<Models.File> {
  const validationError = validateTicketAttachment(file);
  if (validationError) {
    throw new Error(validationError);
  }

  return storage.createFile({
    bucketId,
    fileId: ID.unique(),
    file,
    permissions: [
      Permission.read(Role.user(ownerUserId)),
      Permission.read(Role.team(adminTeamId)),
      Permission.update(Role.team(adminTeamId)),
      Permission.delete(Role.team(adminTeamId)),
    ],
  });
}

export async function getTicketAttachmentFile(fileId: string): Promise<Models.File> {
  return storage.getFile({ bucketId, fileId });
}

export function getTicketAttachmentViewUrl(fileId: string): string {
  return storage.getFileView({ bucketId, fileId });
}

export function getTicketAttachmentDownloadUrl(fileId: string): string {
  return storage.getFileDownload({ bucketId, fileId });
}

export async function deleteTicketAttachment(fileId: string): Promise<void> {
  await storage.deleteFile({ bucketId, fileId });
}
