'use client';

import * as React from 'react';
import { AppwriteException, type Models } from 'appwrite';
import { useQueryClient } from '@tanstack/react-query';
import { account, APPWRITE_CONFIG, isAppwriteConfigured, teams } from '@/lib/appwrite';
import { getTenantByUserId } from '@/lib/api/tenants';
import { ensureUserHandle, getUserHandleByAuthUserId } from '@/lib/api/user-handles';
import type { TenantRow, UserHandleRow } from '@/lib/types';
import { getRoleCapabilities, type AppRole, type RoleCapabilities } from '@/lib/roles';
import { isEmailIdentifier } from '@/lib/user-handles';
import { getAppwriteErrorMessage } from '@/lib/utils';
import { SESSION_EXPIRED_EVENT } from './query-provider';

export type AuthStatus =
  | 'loading'
  | 'misconfigured'
  | 'unauthenticated'
  | 'unlinked'
  | 'tenant'
  | 'staff'
  | 'authorized'
  | 'error';

interface AuthContextValue {
  status: AuthStatus;
  role: AppRole | null;
  capabilities: RoleCapabilities;
  user: Models.User<Models.Preferences> | null;
  adminTeam: Models.Team<Models.Preferences> | null;
  staffTeam: Models.Team<Models.Preferences> | null;
  tenantProfile: TenantRow | null;
  userHandle: UserHandleRow | null;
  errorMessage: string | null;
  login: (identifier: string, password: string) => Promise<AuthStatus>;
  logout: () => Promise<void>;
  refreshAuth: () => Promise<AuthStatus>;
  refreshUserHandle: () => Promise<UserHandleRow | null>;
}

function getAppRoleFromStatus(status: AuthStatus): AppRole | null {
  if (status === 'authorized') return 'admin';
  if (status === 'staff') return 'staff';
  if (status === 'tenant') return 'tenant';
  return null;
}

const AuthContext = React.createContext<AuthContextValue | undefined>(undefined);

async function createSessionWithReplace(createFn: () => Promise<unknown>): Promise<void> {
  try {
    await createFn();
  } catch (error) {
    if (error instanceof AppwriteException && error.type === 'user_session_already_exists') {
      await account.deleteSession({ sessionId: 'current' });
      await createFn();
    } else {
      throw error;
    }
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = React.useState<AuthStatus>('loading');
  const [user, setUser] = React.useState<Models.User<Models.Preferences> | null>(null);
  const [adminTeam, setAdminTeam] = React.useState<Models.Team<Models.Preferences> | null>(null);
  const [staffTeam, setStaffTeam] = React.useState<Models.Team<Models.Preferences> | null>(null);
  const [tenantProfile, setTenantProfile] = React.useState<TenantRow | null>(null);
  const [userHandle, setUserHandle] = React.useState<UserHandleRow | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const syncUserHandle = React.useCallback(
    async (authUserId: string, email: string): Promise<UserHandleRow | null> => {
      try {
        const handle = await ensureUserHandle(authUserId, email);
        setUserHandle(handle);
        return handle;
      } catch {
        // Gracefully tolerate missing user_handles table before npm run setup is run.
        setUserHandle(null);
        return null;
      }
    },
    []
  );

  const refreshUserHandle = React.useCallback(async (): Promise<UserHandleRow | null> => {
    if (!user?.$id) {
      setUserHandle(null);
      return null;
    }
    try {
      const latest = await getUserHandleByAuthUserId(user.$id);
      if (latest) {
        setUserHandle(latest);
        return latest;
      }
      const ensured = await ensureUserHandle(user.$id, user.email);
      setUserHandle(ensured);
      return ensured;
    } catch {
      return userHandle;
    }
  }, [user, userHandle]);

  const refreshAuth = React.useCallback(async (): Promise<AuthStatus> => {
    if (!isAppwriteConfigured()) {
      setUser(null);
      setAdminTeam(null);
      setStaffTeam(null);
      setTenantProfile(null);
      setUserHandle(null);
      setErrorMessage(
        'Missing NEXT_PUBLIC_APPWRITE_ENDPOINT or NEXT_PUBLIC_APPWRITE_PROJECT_ID in environment.'
      );
      setStatus('misconfigured');
      return 'misconfigured';
    }

    setErrorMessage(null);

    let currentUser: Models.User<Models.Preferences>;
    try {
      currentUser = await account.get();
    } catch (error) {
      if (error instanceof AppwriteException && error.code === 401) {
        setUser(null);
        setAdminTeam(null);
        setStaffTeam(null);
        setTenantProfile(null);
        setUserHandle(null);
        setStatus('unauthenticated');
        return 'unauthenticated';
      }

      setUser(null);
      setAdminTeam(null);
      setStaffTeam(null);
      setTenantProfile(null);
      setUserHandle(null);
      setErrorMessage(getAppwriteErrorMessage(error, 'Unable to reach Appwrite authentication.'));
      setStatus('error');
      return 'error';
    }

    setUser(currentUser);
    void syncUserHandle(currentUser.$id, currentUser.email);

    try {
      const team = await teams.get({ teamId: APPWRITE_CONFIG.adminTeamId });
      setAdminTeam(team);
      setStaffTeam(null);
      setTenantProfile(null);
      setStatus('authorized');
      return 'authorized';
    } catch (error) {
      const isNotAdmin =
        error instanceof AppwriteException &&
        (error.code === 401 || error.code === 403 || error.code === 404);

      if (!isNotAdmin) {
        setAdminTeam(null);
        setStaffTeam(null);
        setTenantProfile(null);
        setErrorMessage(
          getAppwriteErrorMessage(error, 'Failed to verify kos-admin team membership.')
        );
        setStatus('error');
        return 'error';
      }
    }

    setAdminTeam(null);

    try {
      const team = await teams.get({ teamId: APPWRITE_CONFIG.staffTeamId });
      setStaffTeam(team);
      setTenantProfile(null);
      setStatus('staff');
      return 'staff';
    } catch (error) {
      const isNotStaff =
        error instanceof AppwriteException &&
        (error.code === 401 || error.code === 403 || error.code === 404);

      if (!isNotStaff) {
        setStaffTeam(null);
        setTenantProfile(null);
        setErrorMessage(
          getAppwriteErrorMessage(error, 'Failed to verify kos-staff team membership.')
        );
        setStatus('error');
        return 'error';
      }
    }

    setStaffTeam(null);

    try {
      const linkedTenant = await getTenantByUserId(currentUser.$id);
      if (linkedTenant) {
        setTenantProfile(linkedTenant);
        setStatus('tenant');
        return 'tenant';
      }
      setTenantProfile(null);
      setStatus('unlinked');
      return 'unlinked';
    } catch (error) {
      if (
        error instanceof AppwriteException &&
        (error.code === 401 || error.code === 403)
      ) {
        setTenantProfile(null);
        setStatus('unlinked');
        return 'unlinked';
      }

      setTenantProfile(null);
      setErrorMessage(getAppwriteErrorMessage(error, 'Failed to check tenant room link.'));
      setStatus('error');
      return 'error';
    }
  }, [syncUserHandle]);

  React.useEffect(() => {
    void refreshAuth();
  }, [refreshAuth]);

  React.useEffect(() => {
    function handleSessionExpired() {
      queryClient.clear();
      void refreshAuth();
    }
    window.addEventListener(SESSION_EXPIRED_EVENT, handleSessionExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, handleSessionExpired);
  }, [queryClient, refreshAuth]);

  const login = React.useCallback(
    async (identifier: string, password: string): Promise<AuthStatus> => {
      if (!isAppwriteConfigured()) {
        throw new Error(
          'Appwrite client is not configured. Set NEXT_PUBLIC_APPWRITE_ENDPOINT and NEXT_PUBLIC_APPWRITE_PROJECT_ID.'
        );
      }

      const trimmedIdentifier = identifier.trim();
      if (isEmailIdentifier(trimmedIdentifier)) {
        await createSessionWithReplace(() =>
          account.createEmailPasswordSession({ email: trimmedIdentifier, password })
        );
      } else {
        const response = await fetch('/api/auth/login-by-id', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifier: trimmedIdentifier, password }),
        });

        let payload: { userId?: string; secret?: string; error?: string } | null = null;
        try {
          payload = (await response.json()) as {
            userId?: string;
            secret?: string;
            error?: string;
          };
        } catch {
          payload = null;
        }

        if (!response.ok || !payload?.userId || !payload?.secret) {
          throw new Error(payload?.error || 'Invalid credentials.');
        }

        const { userId, secret } = payload;
        await createSessionWithReplace(() => account.createSession({ userId, secret }));
      }

      queryClient.clear();
      return refreshAuth();
    },
    [queryClient, refreshAuth]
  );

  const logout = React.useCallback(async () => {
    try {
      await account.deleteSession({ sessionId: 'current' });
    } catch (error) {
      if (!(error instanceof AppwriteException && error.code === 401)) {
        throw error;
      }
    } finally {
      queryClient.clear();
      setUser(null);
      setAdminTeam(null);
      setStaffTeam(null);
      setTenantProfile(null);
      setUserHandle(null);
      setErrorMessage(null);
      setStatus('unauthenticated');
    }
  }, [queryClient]);

  const role = React.useMemo(() => getAppRoleFromStatus(status), [status]);
  const capabilities = React.useMemo(() => getRoleCapabilities(role), [role]);

  const value = React.useMemo<AuthContextValue>(
    () => ({
      status,
      role,
      capabilities,
      user,
      adminTeam,
      staffTeam,
      tenantProfile,
      userHandle,
      errorMessage,
      login,
      logout,
      refreshAuth,
      refreshUserHandle,
    }),
    [
      status,
      role,
      capabilities,
      user,
      adminTeam,
      staffTeam,
      tenantProfile,
      userHandle,
      errorMessage,
      login,
      logout,
      refreshAuth,
      refreshUserHandle,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = React.useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
