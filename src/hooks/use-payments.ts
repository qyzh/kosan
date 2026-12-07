'use client';

import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/components/providers/auth-provider';
import {
  createPayment,
  deletePayment,
  generateMonthlyBills,
  getMyBill,
  getPaymentById,
  listMyBills,
  listPayments,
  updatePayment,
  updatePaymentAsOperator,
} from '@/lib/api/payments';
import { isBillOwnedByTenant, sortBillsNewestFirst, toBillSummary } from '@/lib/bills';
import type { BillSummary, PaymentCreateInput, PaymentUpdateInput } from '@/lib/types';

export const PAYMENTS_QUERY_KEY = ['payments'] as const;

export function usePayments(enabled = true) {
  return useQuery({
    queryKey: PAYMENTS_QUERY_KEY,
    queryFn: listPayments,
    enabled,
  });
}

export function paymentQueryKey(rowId: string) {
  return ['payments', 'detail', rowId] as const;
}

export const MY_BILLS_QUERY_KEY = ['my-bills'] as const;

export function myBillQueryKey(rowId: string) {
  return ['my-bills', 'detail', rowId] as const;
}

/** Operators: one bill read directly from `payments` (`null` when deleted). */
export function usePayment(rowId: string | null | undefined, enabled = true) {
  return useQuery({
    queryKey: paymentQueryKey(rowId ?? 'none'),
    queryFn: () => getPaymentById(rowId!),
    enabled: Boolean(rowId) && enabled,
    retry: false,
  });
}

const NO_BILLS: BillSummary[] = [];

/**
 * Operators: one tenant's bills as picker options, from the cached
 * `payments` list (staff and admin can read it).
 */
export function useTenantBills(tenantId: string | null | undefined, enabled = true) {
  const query = usePayments(enabled);
  const bills = React.useMemo(() => {
    if (!tenantId || !query.data) return NO_BILLS;
    return sortBillsNewestFirst(
      query.data.filter((row) => isBillOwnedByTenant(row, tenantId)).map(toBillSummary)
    );
  }, [query.data, tenantId]);
  return { bills, isLoading: query.isLoading, isError: query.isError };
}

/** Residents: own bills through `/api/portal/payments`. */
export function useMyBills(enabled = true) {
  return useQuery({
    queryKey: MY_BILLS_QUERY_KEY,
    queryFn: listMyBills,
    enabled,
    retry: false,
  });
}

/** Residents: one own bill through `/api/portal/payments/[id]` (`null` when gone). */
export function useMyBill(rowId: string | null | undefined, enabled = true) {
  return useQuery({
    queryKey: myBillQueryKey(rowId ?? 'none'),
    queryFn: () => getMyBill(rowId!),
    enabled: Boolean(rowId) && enabled,
    retry: false,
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
