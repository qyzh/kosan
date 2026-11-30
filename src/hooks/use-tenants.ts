'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createTenant, deleteTenant, listTenants, updateTenant } from '@/lib/api/tenants';
import type { TenantMutationInput } from '@/lib/types';

export const TENANTS_QUERY_KEY = ['tenants'] as const;

export function useTenants(enabled = true) {
  return useQuery({
    queryKey: TENANTS_QUERY_KEY,
    queryFn: listTenants,
    enabled,
  });
}

export function useCreateTenant() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: TenantMutationInput) => createTenant(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: TENANTS_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ['rooms'] });
    },
  });
}

export function useUpdateTenant() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ rowId, input }: { rowId: string; input: TenantMutationInput }) =>
      updateTenant(rowId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: TENANTS_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ['rooms'] });
    },
  });
}

export function useDeleteTenant() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (rowId: string) => deleteTenant(rowId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: TENANTS_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ['rooms'] });
    },
  });
}
