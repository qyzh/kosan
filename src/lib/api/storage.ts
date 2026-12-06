import { ID, ImageGravity, Permission, Role, type Models } from 'appwrite';
import { account, APPWRITE_CONFIG, storage } from '@/lib/appwrite';
import { AVATAR_ACCEPT, validateAvatarFile } from '@/lib/avatar';
import {
  compressImage,
  formatByteSize,
  formatOptimizationNote,
  type ImageCompressPreset,
  type ImageCompressResult,
} from '@/lib/image-compress';

export {
  AVATAR_ACCEPT,
  AVATAR_EXTENSIONS,
  AVATAR_MAX_BYTES,
  AVATAR_MIME_TYPES,
  validateAvatarFile,
} from '@/lib/avatar';
export { formatByteSize, formatOptimizationNote, type ImageCompressResult };

export interface KosUploadOptions {
  onOptimized?: (result: ImageCompressResult) => void;
}

const { bucketId } = APPWRITE_CONFIG;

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

async function prepareFileForUpload(
  file: File,
  preset: ImageCompressPreset,
  validator: (candidate: File) => string | null,
  options?: KosUploadOptions
): Promise<File> {
  const initialValidationError = validator(file);
  if (initialValidationError) {
    throw new Error(initialValidationError);
  }

  const optimized = await compressImage(file, preset);
  const postValidationError = validator(optimized.file);
  if (postValidationError) {
    throw new Error(postValidationError);
  }

  options?.onOptimized?.(optimized);
  return optimized.file;
}

/**
 * Uploads a private operational file (payment transfer proof or tenant ID scan)
 * to `kos-files`, readable by `kos-admin` and `kos-staff`, with delete restricted to `kos-admin`.
 */
export async function uploadAdminPrivateFile(
  file: File,
  options?: KosUploadOptions
): Promise<Models.File> {
  const readyFile = await prepareFileForUpload(file, 'document', validateKosFile, options);

  return storage.createFile({
    bucketId,
    fileId: ID.unique(),
    file: readyFile,
    permissions: [],
  });
}

export async function uploadTicketAttachment(
  file: File,
  ownerUserId: string,
  options?: KosUploadOptions
): Promise<Models.File> {
  const readyFile = await prepareFileForUpload(file, 'ticket', validateKosFile, options);

  let permissions: string[] = [];
  try {
    const me = await account.get();
    if (me.$id === ownerUserId) {
      permissions = [Permission.read(Role.user(ownerUserId))];
    }
  } catch {
    permissions = [];
  }

  return storage.createFile({
    bucketId,
    fileId: ID.unique(),
    file: readyFile,
    permissions,
  });
}

/**
 * Uploads a ticket chat attachment. A client session cannot grant
 * `Role.team(...)` or another user's `Role.user(...)`, so signed-in users get
 * read access via `Role.users()` and the resident gets an explicit self-grant
 * when they upload from the portal.
 */
export async function uploadTicketChatAttachment(
  file: File,
  residentUserId?: string,
  options?: KosUploadOptions
): Promise<Models.File> {
  const readyFile = await prepareFileForUpload(file, 'ticket', validateKosFile, options);

  const permissions = [Permission.read(Role.users())];
  try {
    const me = await account.get();
    if (residentUserId && me.$id === residentUserId) {
      permissions.push(Permission.read(Role.user(residentUserId)));
    }
  } catch {
    // Keep the signed-in-user grant so staff can still preview the file.
  }

  return storage.createFile({
    bucketId,
    fileId: ID.unique(),
    file: readyFile,
    permissions,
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

/**
 * Uploads a signed-in user's avatar with per-file permissions: readable by any
 * signed-in user, but only the owner may update or delete it. Bytes never pass
 * through the server API key.
 */
export async function uploadAccountAvatar(
  file: File,
  authUserId: string,
  options?: KosUploadOptions
): Promise<Models.File> {
  const readyFile = await prepareFileForUpload(file, 'avatar', validateAvatarFile, options);

  const me = await account.get();
  if (me.$id !== authUserId) {
    throw new Error('You can only change your own avatar.');
  }

  return storage.createFile({
    bucketId,
    fileId: ID.unique(),
    file: readyFile,
    permissions: [
      Permission.read(Role.users()),
      Permission.update(Role.user(authUserId)),
      Permission.delete(Role.user(authUserId)),
    ],
  });
}

export async function deleteAccountAvatar(fileId: string, authUserId: string): Promise<void> {
  const me = await account.get();
  if (me.$id !== authUserId) {
    throw new Error('You can only remove your own avatar.');
  }
  await storage.deleteFile({ bucketId, fileId });
}

/**
 * Fetches an avatar through an authenticated Appwrite request and returns an
 * object URL, so private files in `kos-files` never rely on an unauthenticated
 * raw `<img>` request.
 */
export async function getAvatarObjectUrl(fileId: string): Promise<string> {
  const urls = [
    storage.getFilePreview({
      bucketId,
      fileId,
      width: 160,
      height: 160,
      gravity: ImageGravity.Center,
      quality: 85,
    }),
    storage.getFileView({ bucketId, fileId }),
  ];

  let lastError: unknown = new Error('Avatar image could not be loaded.');
  for (const url of urls) {
    try {
      let response = await fetch(url, { credentials: 'include' });
      if (!response.ok) {
        const { jwt } = await account.createJWT();
        const separator = url.includes('?') ? '&' : '?';
        response = await fetch(`${url}${separator}jwt=${encodeURIComponent(jwt)}`);
      }
      if (!response.ok) {
        throw new Error('Avatar image could not be loaded.');
      }
      return URL.createObjectURL(await response.blob());
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Avatar image could not be loaded.');
}
