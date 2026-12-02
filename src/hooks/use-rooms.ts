'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createRoom, deleteRoom, listRooms, updateRoom } from '@/lib/api/rooms';
import type { RoomMutationInput } from '@/lib/types';

export const ROOMS_QUERY_KEY = ['rooms'] as const;

export function useRooms(enabled = true) {
  return useQuery({
    queryKey: ROOMS_QUERY_KEY,
    queryFn: listRooms,
    enabled,
  });
}

export function useCreateRoom() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: RoomMutationInput) => createRoom(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ROOMS_QUERY_KEY });
    },
  });
}

export function useUpdateRoom() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ rowId, input }: { rowId: string; input: Partial<RoomMutationInput> }) =>
      updateRoom(rowId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ROOMS_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ['tenants'] });
    },
  });
}

export function useDeleteRoom() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (rowId: string) => deleteRoom(rowId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ROOMS_QUERY_KEY });
    },
  });
}
