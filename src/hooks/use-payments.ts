'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createPayment,
  deletePayment,
  generateMonthlyBills,
  listPayments,
  updatePayment,
} from '@/lib/api/payments';
import type { PaymentCreateInput, PaymentUpdateInput } from '@/lib/types';

export const PAYMENTS_QUERY_KEY = ['payments'] as const;

export function usePayments(enabled = true) {
  return useQuery({
    queryKey: PAYMENTS_QUERY_KEY,
    queryFn: listPayments,
    enabled,
  });
}

export function useCreatePayment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: PaymentCreateInput) => createPayment(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: PAYMENTS_QUERY_KEY });
    },
  });
}

export function useGenerateMonthlyBills() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ period, inputs }: { period: string; inputs: PaymentCreateInput[] }) =>
      generateMonthlyBills(period, inputs),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: PAYMENTS_QUERY_KEY });
    },
  });
}

export function useUpdatePayment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ rowId, input }: { rowId: string; input: PaymentUpdateInput }) =>
      updatePayment(rowId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: PAYMENTS_QUERY_KEY });
    },
  });
}

export function useDeletePayment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (rowId: string) => deletePayment(rowId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: PAYMENTS_QUERY_KEY });
    },
  });
}
