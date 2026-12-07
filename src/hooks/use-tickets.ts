'use client';

import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { appwriteClient, APPWRITE_CONFIG } from '@/lib/appwrite';
import {
  createPortalTicket,
  createTicket,
  deleteTicket,
  getTicketById,
  listMyTickets,
  listTicketMessages,
  listTickets,
  listTicketsForPayment,
  sendOperatorTicketMessage,
  sendPortalTicketMessage,
  updateTicket,
  type PortalTicketCreateInput,
  type TicketMessageInput,
} from '@/lib/api/tickets';
import type { TicketCreateInput, TicketUpdateInput } from '@/lib/types';

export const TICKETS_QUERY_KEY = ['tickets'] as const;

export function myTicketsQueryKey(userId: string) {
  return ['tickets', 'mine', userId] as const;
}

export function ticketQueryKey(rowId: string) {
  return ['tickets', 'detail', rowId] as const;
}

export function ticketMessagesQueryKey(rowId: string) {
  return ['tickets', 'messages', rowId] as const;
}

export function ticketsForPaymentQueryKey(paymentId: string) {
  return ['tickets', 'for-payment', paymentId] as const;
}

/** Tickets linked to one bill (operators). */
export function useTicketsForPayment(paymentId: string | null | undefined, enabled = true) {
  return useQuery({
    queryKey: ticketsForPaymentQueryKey(paymentId ?? 'none'),
    queryFn: () => listTicketsForPayment(paymentId!),
    enabled: Boolean(paymentId) && enabled,
  });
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

export function useTicket(rowId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ticketQueryKey(rowId ?? 'anonymous'),
    queryFn: () => getTicketById(rowId!),
    enabled: Boolean(rowId) && enabled,
    retry: false,
  });
}

/**
 * Subscribes to Appwrite Realtime for the ticket and its messages. Any event
 * refreshes the open conversation without a full page reload. A failing
 * subscription (misconfigured endpoint or missing table) is non-fatal; the
 * messages query also has a light polling fallback.
 */
export function useTicketMessagesRealtime(rowId: string | undefined, enabled = true) {
  const queryClient = useQueryClient();

  React.useEffect(() => {
    if (!rowId || !enabled || !APPWRITE_CONFIG.endpoint) return;

    const unsubscribers: Array<() => void> = [];
    const channels = [
      `databases.${APPWRITE_CONFIG.databaseId}.tables.${APPWRITE_CONFIG.tables.tickets}.rows`,
      `databases.${APPWRITE_CONFIG.databaseId}.tables.${APPWRITE_CONFIG.tables.ticketMessages}.rows`,
    ];

    for (const channel of channels) {
      try {
        unsubscribers.push(
          appwriteClient.subscribe(channel, () => {
            void queryClient.invalidateQueries({ queryKey: ticketMessagesQueryKey(rowId) });
            void queryClient.invalidateQueries({ queryKey: ticketQueryKey(rowId) });
            void queryClient.invalidateQueries({ queryKey: TICKETS_QUERY_KEY });
          })
        );
      } catch {
        // A channel may be unavailable to this role; others still stay live.
      }
    }

    return () => {
      for (const unsubscribe of unsubscribers) {
        try {
          unsubscribe();
        } catch {
          // Ignore teardown errors from a closed connection.
        }
      }
    };
  }, [rowId, enabled, queryClient]);
}

export function useTicketMessages(rowId: string | undefined, enabled = true) {
  useTicketMessagesRealtime(rowId, enabled);
  return useQuery({
    queryKey: ticketMessagesQueryKey(rowId ?? 'anonymous'),
    queryFn: () => listTicketMessages(rowId!),
    enabled: Boolean(rowId) && enabled,
    refetchInterval: 10000,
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
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: TICKETS_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ticketQueryKey(variables.rowId) });
    },
  });
}

export function useDeleteTicket() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (rowId: string) => deleteTicket(rowId),
    onSuccess: (_data, rowId) => {
      queryClient.invalidateQueries({ queryKey: TICKETS_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ticketQueryKey(rowId) });
      queryClient.invalidateQueries({ queryKey: ticketMessagesQueryKey(rowId) });
    },
  });
}

export function useSendPortalTicketMessage(rowId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: TicketMessageInput) => sendPortalTicketMessage(rowId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ticketMessagesQueryKey(rowId) });
      queryClient.invalidateQueries({ queryKey: ticketQueryKey(rowId) });
      queryClient.invalidateQueries({ queryKey: TICKETS_QUERY_KEY });
    },
  });
}

export function useSendOperatorTicketMessage(rowId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: TicketMessageInput) => sendOperatorTicketMessage(rowId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ticketMessagesQueryKey(rowId) });
      queryClient.invalidateQueries({ queryKey: ticketQueryKey(rowId) });
      queryClient.invalidateQueries({ queryKey: TICKETS_QUERY_KEY });
    },
  });
}
