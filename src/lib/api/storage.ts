import { ID, Permission, Role, type Models } from 'appwrite';
import { APPWRITE_CONFIG, storage } from '@/lib/appwrite';

const { adminTeamId, staffTeamId, bucketId } = APPWRITE_CONFIG;

export const MAX_KOS_FILE_BYTES = 5 * 1024 * 1024; // 5 MiB
export const ALLOWED_KOS_FILE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'pdf'] as const;
export const KOS_FILE_ACCEPT =
  'image/jpeg,image/png,image/webp,image/gif,application/pdf';

// Aliases preserved for existing ticket attachment components
export const MAX_TICKET_ATTACHMENT_BYTES = MAX_KOS_FILE_BYTES;
export const ALLOWED_TICKET_ATTACHMENT_EXTENSIONS = ALLOWED_KOS_FILE_EXTENSIONS;
export const TICKET_ATTACHMENT_ACCEPT = KOS_FILE_ACCEPT;

export function validateKosFile(file: File): string | null {
  if (file.size <= 0) {
    return 'Selected file is empty.';
  }
  if (file.size > MAX_KOS_FILE_BYTES) {
    return 'File is too large. Maximum allowed size is 5 MB.';
  }
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (
    !ALLOWED_KOS_FILE_EXTENSIONS.includes(
      ext as (typeof ALLOWED_KOS_FILE_EXTENSIONS)[number]
    )
  ) {
    return 'Unsupported file type. Allowed formats: JPG, PNG, WEBP, GIF, or PDF.';
  }
  return null;
}

export const validateTicketAttachment = validateKosFile;

/**
 * Uploads a private operational file (payment transfer proof or tenant ID scan)
 * to `kos-files`, readable by `kos-admin` and `kos-staff`, with delete restricted to `kos-admin`.
 */
export async function uploadAdminPrivateFile(file: File): Promise<Models.File> {
  const validationError = validateKosFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  return storage.createFile({
    bucketId,
    fileId: ID.unique(),
    file,
    permissions: [
      Permission.read(Role.team(adminTeamId)),
      Permission.update(Role.team(adminTeamId)),
      Permission.delete(Role.team(adminTeamId)),
      Permission.read(Role.team(staffTeamId)),
    ],
  });
}

export async function uploadTicketAttachment(
  file: File,
  ownerUserId: string
): Promise<Models.File> {
  const validationError = validateKosFile(file);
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
      Permission.read(Role.team(staffTeamId)),
    ],
  });
}

export async function getKosFile(fileId: string): Promise<Models.File> {
  return storage.getFile({ bucketId, fileId });
}

export function getKosFileViewUrl(fileId: string): string {
  return storage.getFileView({ bucketId, fileId });
}

export function getKosFileDownloadUrl(fileId: string): string {
  return storage.getFileDownload({ bucketId, fileId });
}

export async function deleteKosFile(fileId: string): Promise<void> {
  await storage.deleteFile({ bucketId, fileId });
}

export const getTicketAttachmentFile = getKosFile;
export const getTicketAttachmentViewUrl = getKosFileViewUrl;
export const getTicketAttachmentDownloadUrl = getKosFileDownloadUrl;
export const deleteTicketAttachment = deleteKosFile;
