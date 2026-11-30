'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createRoomAddon,
  deleteRoomAddon,
  listRoomAddons,
  updateRoomAddon,
} from '@/lib/api/room-addons';
import type { RoomAddonMutationInput, RoomAddonUpdateInput } from '@/lib/types';

export const ROOM_ADDONS_QUERY_KEY = ['room-addons'] as const;

export function useRoomAddons(enabled = true) {
  return useQuery({
    queryKey: ROOM_ADDONS_QUERY_KEY,
    queryFn: listRoomAddons,
    enabled,
  });
}

export function useCreateRoomAddon() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: RoomAddonMutationInput) => createRoomAddon(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ROOM_ADDONS_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ['rooms'] });
    },
  });
}

export function useUpdateRoomAddon() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ rowId, input }: { rowId: string; input: RoomAddonUpdateInput }) =>
      updateRoomAddon(rowId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ROOM_ADDONS_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ['rooms'] });
    },
  });
}

export function useDeleteRoomAddon() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (rowId: string) => deleteRoomAddon(rowId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ROOM_ADDONS_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ['rooms'] });
    },
  });
}
