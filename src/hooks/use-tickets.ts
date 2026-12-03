'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createPortalTicket,
  createTicket,
  deleteTicket,
  listMyTickets,
  listTickets,
  updateTicket,
  type PortalTicketCreateInput,
} from '@/lib/api/tickets';
import type { TicketCreateInput, TicketUpdateInput } from '@/lib/types';

export const TICKETS_QUERY_KEY = ['tickets'] as const;

export function myTicketsQueryKey(userId: string) {
  return ['tickets', 'mine', userId] as const;
}

export function useTickets(enabled = true) {
  return useQuery({
    queryKey: TICKETS_QUERY_KEY,
    queryFn: listTickets,
    enabled,
  });
}

export function useMyTickets(userId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: myTicketsQueryKey(userId ?? 'anonymous'),
    queryFn: () => listMyTickets(userId!),
    enabled: Boolean(userId) && enabled,
  });
}

export function useCreateTicket() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: TicketCreateInput) => createTicket(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: TICKETS_QUERY_KEY });
    },
  });
}

export function useCreatePortalTicket() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: PortalTicketCreateInput) => createPortalTicket(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: TICKETS_QUERY_KEY });
    },
  });
}

export function useUpdateTicket() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ rowId, input }: { rowId: string; input: TicketUpdateInput }) =>
      updateTicket(rowId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: TICKETS_QUERY_KEY });
    },
  });
}

export function useDeleteTicket() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (rowId: string) => deleteTicket(rowId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: TICKETS_QUERY_KEY });
    },
  });
}
