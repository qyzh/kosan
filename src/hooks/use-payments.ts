'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/components/providers/auth-provider';
import {
  createPayment,
  deletePayment,
  generateMonthlyBills,
  listPayments,
  updatePayment,
  updatePaymentAsOperator,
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

/**
 * Admins update bills directly; kos-staff record settlements through the
 * server route because they have no table-level update on `payments`.
 */
export function useUpdatePayment() {
  const queryClient = useQueryClient();
  const { capabilities } = useAuth();
  const isAdmin = capabilities.isAdmin;
  return useMutation({
    mutationFn: ({ rowId, input }: { rowId: string; input: PaymentUpdateInput }) =>
      isAdmin ? updatePayment(rowId, input) : updatePaymentAsOperator(rowId, input),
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
