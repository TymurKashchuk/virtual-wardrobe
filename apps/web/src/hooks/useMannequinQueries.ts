import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  createMannequin,
  deleteMannequin,
  getMannequins,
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

export function useVirtualTryOn() {
  return useMutation({
    mutationFn: (payload: VirtualTryOnPayload) => requestVirtualTryOn(payload),
  })
}
