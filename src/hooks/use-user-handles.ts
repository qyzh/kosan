'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  adminSetUserHandle,
  listUserHandles,
  updateOwnUserHandle,
} from '@/lib/api/user-handles';

export const USER_HANDLES_QUERY_KEY = ['user-handles'] as const;

export function useUserHandles(enabled = true) {
  return useQuery({
    queryKey: USER_HANDLES_QUERY_KEY,
    queryFn: listUserHandles,
    enabled,
  });
}

export function useUpdateOwnUserHandle() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      authUserId,
      handleBase,
      keepTag,
    }: {
      authUserId: string;
      handleBase: string;
      keepTag?: boolean;
    }) => updateOwnUserHandle(authUserId, { handleBase, keepTag }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: USER_HANDLES_QUERY_KEY });
    },
  });
}

export function useAdminSetUserHandle() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ authUserId, loginId }: { authUserId: string; loginId: string }) =>
      adminSetUserHandle(authUserId, { loginId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: USER_HANDLES_QUERY_KEY });
    },
  });
}
