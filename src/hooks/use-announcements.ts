'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createAnnouncement,
  deleteAnnouncement,
  listAnnouncements,
  listPortalAnnouncements,
  updateAnnouncement,
} from '@/lib/api/announcements';
import type { AnnouncementMutationInput } from '@/lib/types';

export const ANNOUNCEMENTS_QUERY_KEY = ['announcements'] as const;
export const PORTAL_ANNOUNCEMENTS_QUERY_KEY = ['announcements', 'portal'] as const;

export function useAnnouncements(enabled = true) {
  return useQuery({
    queryKey: ANNOUNCEMENTS_QUERY_KEY,
    queryFn: listAnnouncements,
    enabled,
  });
}

export function usePortalAnnouncements(enabled = true) {
  return useQuery({
    queryKey: PORTAL_ANNOUNCEMENTS_QUERY_KEY,
    queryFn: listPortalAnnouncements,
    enabled,
    refetchInterval: 60000,
  });
}

export function useCreateAnnouncement() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: AnnouncementMutationInput) => createAnnouncement(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ANNOUNCEMENTS_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: PORTAL_ANNOUNCEMENTS_QUERY_KEY });
    },
  });
}

export function useUpdateAnnouncement() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      rowId,
      input,
    }: {
      rowId: string;
      input: Partial<AnnouncementMutationInput>;
    }) => updateAnnouncement(rowId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ANNOUNCEMENTS_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: PORTAL_ANNOUNCEMENTS_QUERY_KEY });
    },
  });
}

export function useDeleteAnnouncement() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (rowId: string) => deleteAnnouncement(rowId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ANNOUNCEMENTS_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: PORTAL_ANNOUNCEMENTS_QUERY_KEY });
    },
  });
}
