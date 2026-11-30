'use client';

import * as React from 'react';
import { AppwriteException, type Models } from 'appwrite';
import { useQueryClient } from '@tanstack/react-query';
import { account, APPWRITE_CONFIG, isAppwriteConfigured, teams } from '@/lib/appwrite';
import { getTenantByUserId } from '@/lib/api/tenants';
import type { TenantRow } from '@/lib/types';
import { getAppwriteErrorMessage } from '@/lib/utils';

export type AuthStatus =
  | 'loading'
  | 'misconfigured'
  | 'unauthenticated'
  | 'unlinked'
  | 'tenant'
  | 'authorized'
  | 'error';

interface AuthContextValue {
  status: AuthStatus;
  user: Models.User<Models.Preferences> | null;
  adminTeam: Models.Team<Models.Preferences> | null;
  tenantProfile: TenantRow | null;
  errorMessage: string | null;
  login: (email: string, password: string) => Promise<AuthStatus>;
  logout: () => Promise<void>;
  refreshAuth: () => Promise<AuthStatus>;
}

const AuthContext = React.createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = React.useState<AuthStatus>('loading');
  const [user, setUser] = React.useState<Models.User<Models.Preferences> | null>(null);
  const [adminTeam, setAdminTeam] = React.useState<Models.Team<Models.Preferences> | null>(null);
  const [tenantProfile, setTenantProfile] = React.useState<TenantRow | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const refreshAuth = React.useCallback(async (): Promise<AuthStatus> => {
    if (!isAppwriteConfigured()) {
      setUser(null);
      setAdminTeam(null);
      setTenantProfile(null);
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
        setTenantProfile(null);
        setStatus('unauthenticated');
        return 'unauthenticated';
      }

      setUser(null);
      setAdminTeam(null);
      setTenantProfile(null);
      setErrorMessage(getAppwriteErrorMessage(error, 'Unable to reach Appwrite authentication.'));
      setStatus('error');
      return 'error';
    }

    setUser(currentUser);

    try {
      const team = await teams.get({ teamId: APPWRITE_CONFIG.adminTeamId });
      setAdminTeam(team);
      setTenantProfile(null);
      setStatus('authorized');
      return 'authorized';
    } catch (error) {
      const isNotAdmin =
        error instanceof AppwriteException &&
        (error.code === 401 || error.code === 403 || error.code === 404);

      if (!isNotAdmin) {
        setAdminTeam(null);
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
  }, []);

  React.useEffect(() => {
    void refreshAuth();
  }, [refreshAuth]);

  const login = React.useCallback(
    async (email: string, password: string): Promise<AuthStatus> => {
      if (!isAppwriteConfigured()) {
        throw new Error(
          'Appwrite client is not configured. Set NEXT_PUBLIC_APPWRITE_ENDPOINT and NEXT_PUBLIC_APPWRITE_PROJECT_ID.'
        );
      }

      try {
        await account.createEmailPasswordSession({ email, password });
      } catch (error) {
        if (error instanceof AppwriteException && error.type === 'user_session_already_exists') {
          await account.deleteSession({ sessionId: 'current' });
          await account.createEmailPasswordSession({ email, password });
        } else {
          throw error;
        }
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
      setTenantProfile(null);
      setErrorMessage(null);
      setStatus('unauthenticated');
    }
  }, [queryClient]);

  const value = React.useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      adminTeam,
      tenantProfile,
      errorMessage,
      login,
      logout,
      refreshAuth,
    }),
    [status, user, adminTeam, tenantProfile, errorMessage, login, logout, refreshAuth]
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
