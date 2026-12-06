import { account } from '@/lib/appwrite';
import { patchWithAppwriteJwt } from '@/lib/api/jwt-fetch';
import type {
  AccountAvatarUpdateValues,
  ResidentProfileUpdateValues,
} from '@/lib/schemas';

export interface ResidentProfileUpdateResponse {
  profile: { name: string; phone: string; origin: string };
  avatarFileId?: string | null;
  avatar: { synced: boolean; warning?: string };
}

export interface AccountAvatarUpdateResponse extends AccountAvatarUpdateValues {
  synced: boolean;
  warning?: string;
}

/** Reads the per-session avatar fallback kept in Appwrite Auth preferences. */
export function readPrefsAvatarFileId(
  prefs: { [key: string]: unknown } | null | undefined
): string | null {
  const value = prefs?.avatarFileId;
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

/** Saves an avatar pointer to both Auth prefs (always) and user_handles (best effort). */
export async function updateAccountAvatar(
  avatarFileId: string | null
): Promise<AccountAvatarUpdateResponse> {
  try {
    await account.updatePrefs({ avatarFileId: avatarFileId ?? '' });
  } catch {
    // Preferences are a fallback only; the server route remains authoritative.
  }
  return patchWithAppwriteJwt<AccountAvatarUpdateResponse>('/api/profile/avatar', {
    avatarFileId,
  });
}

export async function updateResidentProfile(
  values: ResidentProfileUpdateValues
): Promise<ResidentProfileUpdateResponse> {
  return patchWithAppwriteJwt<ResidentProfileUpdateResponse>('/api/portal/profile', values);
}

export async function changeOwnPassword(
  currentPassword: string,
  newPassword: string
): Promise<void> {
  await account.updatePassword(newPassword, currentPassword);
}
