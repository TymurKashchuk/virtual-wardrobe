import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  createMannequin,
  deleteMannequin,
  getMannequins,
  getTryOnStatus,
  requestVirtualTryOn,
  setDefaultMannequin,
  updateMannequin,
} from '../api/mannequins'
import type {
  CreateMannequinPayload,
  UpdateMannequinPayload,
  VirtualTryOnPayload,
} from '../api/types'

export function useMannequins() {
  return useQuery({
    queryKey: ['mannequins'],
    queryFn: getMannequins,
  })
}

export function useCreateMannequin() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: CreateMannequinPayload) => createMannequin(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['mannequins'] })
    },
  })
}

export interface UpdateMannequinVariables {
  id: string
  payload: UpdateMannequinPayload
}

export function useUpdateMannequin() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id, payload }: UpdateMannequinVariables) =>
      updateMannequin(id, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['mannequins'] })
    },
  })
}

export function useDeleteMannequin() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (id: string) => deleteMannequin(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['mannequins'] })
    },
  })
}

export function useSetDefaultMannequin() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (id: string) => setDefaultMannequin(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['mannequins'] })
    },
  })
}

export function useTryOnStatus(
  mannequinId: string | null,
  itemIds: string[],
  outfitId?: string,
) {
  const sortedIds = [...itemIds].sort()
  const enabled = Boolean(mannequinId) && sortedIds.length > 0

  return useQuery({
    queryKey: ['try-on-status', mannequinId, outfitId ?? null, sortedIds.join(',')],
    queryFn: () =>
      getTryOnStatus({
        mannequinId: mannequinId!,
        outfitId,
        itemIds: sortedIds,
      }),
    enabled,
    staleTime: 60 * 1000,
  })
}

export function useVirtualTryOn() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: VirtualTryOnPayload) => requestVirtualTryOn(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['try-on-status'] })
    },
  })
}
