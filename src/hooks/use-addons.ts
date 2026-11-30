'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createAddon, deleteAddon, listAddons, updateAddon } from '@/lib/api/addons';
import type { AddonMutationInput } from '@/lib/types';

export const ADDONS_QUERY_KEY = ['addons'] as const;

export function useAddons(enabled = true) {
  return useQuery({
    queryKey: ADDONS_QUERY_KEY,
    queryFn: listAddons,
    enabled,
  });
}

export function useCreateAddon() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: AddonMutationInput) => createAddon(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ADDONS_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ['room-addons'] });
    },
  });
}

export function useUpdateAddon() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ rowId, input }: { rowId: string; input: AddonMutationInput }) =>
      updateAddon(rowId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ADDONS_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ['room-addons'] });
      queryClient.invalidateQueries({ queryKey: ['rooms'] });
    },
  });
}

export function useDeleteAddon() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (rowId: string) => deleteAddon(rowId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ADDONS_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ['room-addons'] });
    },
  });
}
