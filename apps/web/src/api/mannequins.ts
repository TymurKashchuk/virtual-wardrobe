import { apiFetch } from './client'
import type {
  CreateMannequinPayload,
  MannequinDto,
  MannequinListResponse,
  TryOnStatusResponse,
  UpdateMannequinPayload,
  VirtualTryOnPayload,
  VirtualTryOnResponse,
} from './types'

export function getMannequins(): Promise<MannequinListResponse> {
  return apiFetch<MannequinListResponse>('/api/v1/mannequins')
}

export function createMannequin(
  payload: CreateMannequinPayload,
): Promise<MannequinDto> {
  return apiFetch<MannequinDto>('/api/v1/mannequins', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
}

export function updateMannequin(
  id: string,
  payload: UpdateMannequinPayload,
): Promise<MannequinDto> {
  return apiFetch<MannequinDto>(`/api/v1/mannequins/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
}

export function deleteMannequin(id: string): Promise<void> {
  return apiFetch<void>(`/api/v1/mannequins/${id}`, {
    method: 'DELETE',
  })
}

export function setDefaultMannequin(id: string): Promise<MannequinDto> {
  return apiFetch<MannequinDto>(`/api/v1/mannequins/${id}/default`, {
    method: 'POST',
  })
}

export function getTryOnStatus(
  payload: VirtualTryOnPayload,
): Promise<TryOnStatusResponse> {
  return apiFetch<TryOnStatusResponse>('/api/v1/fitting-room/try-on/status', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
}

export function requestVirtualTryOn(
  payload: VirtualTryOnPayload,
): Promise<VirtualTryOnResponse> {
  return apiFetch<VirtualTryOnResponse>('/api/v1/fitting-room/try-on', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
}
