'use client';

import * as React from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  getAvatarFallbackTone,
  getAvatarInitials,
} from '@/lib/avatar';
import { readPrefsAvatarFileId } from '@/lib/api/profile';
import { getAvatarObjectUrl } from '@/lib/api/storage';

export interface AccountAvatarProps {
  /** Explicit pointer (e.g. another resident's avatar in the directory). */
  avatarFileId?: string | null;
  /** Display name used for the initials fallback and accessible label. */
  name?: string | null;
  email?: string | null;
  size?: 'sm' | 'md' | 'lg';
}

/**
 * Renders a signed-in user's avatar when available, with a deterministic
 * colored-initials fallback. Prefers an explicit pointer, then the canonical
 * user_handles value, then the account.prefs fallback.
 */
export function AccountAvatar({
  avatarFileId,
  name,
  email,
  size = 'md',
}: AccountAvatarProps) {
  const { user, userHandle } = useAuth();
  // An explicit `null` means "no avatar"; only `undefined` falls back to the
  // signed-in user's canonical/prefs values.
  const resolvedFileId =
    avatarFileId !== undefined
      ? avatarFileId
      : (userHandle?.avatarFileId ?? readPrefsAvatarFileId(user?.prefs));
  const label = name?.trim() || user?.name || email || user?.email || 'User';

  const [objectUrl, setObjectUrl] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!resolvedFileId) {
      setObjectUrl(null);
      return;
    }

    let cancelled = false;
    let createdUrl: string | null = null;

    getAvatarObjectUrl(resolvedFileId)
      .then((url) => {
        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        createdUrl = url;
        setObjectUrl(url);
      })
      .catch(() => {
        if (!cancelled) setObjectUrl(null);
      });

    return () => {
      cancelled = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [resolvedFileId]);

  const content = (
    <>
      {objectUrl ? <AvatarImage src={objectUrl} alt={`${label}'s avatar`} /> : null}
      <AvatarFallback
        tone={getAvatarFallbackTone(label)}
        aria-label={`${label} avatar fallback`}
      >
        {getAvatarInitials(label)}
      </AvatarFallback>
    </>
  );

  if (size === 'sm') {
    return <Avatar className="size-7">{content}</Avatar>;
  }
  if (size === 'lg') {
    return <Avatar className="size-12">{content}</Avatar>;
  }
  return <Avatar className="size-9">{content}</Avatar>;
}
