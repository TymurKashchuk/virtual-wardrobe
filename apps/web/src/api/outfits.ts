import { apiFetch } from './client'
import type {
  CreateOutfitRequest,
  CreateShareLinkRequest,
  OutfitDto,
  OutfitFilterParams,
  OutfitSummaryDto,
  PagedResult,
  ShareLinkResponse,
  ShareLinkStatusResponse,
  ToggleFavoriteResponse,
  UpdateOutfitRequest,
} from './types'

export function getOutfits(
  params: OutfitFilterParams = {},
): Promise<PagedResult<OutfitSummaryDto>> {
  const query = new URLSearchParams()

  if (params.search?.trim()) {
    query.set('search', params.search.trim())
  }
  if (params.isFavorite !== undefined) {
    query.set('isFavorite', String(params.isFavorite))
  }
  if (params.style !== undefined) {
    query.set('style', String(params.style))
  }
  if (params.page) {
    query.set('page', String(params.page))
  }
  if (params.pageSize) {
    query.set('pageSize', String(params.pageSize))
  }

  const queryString = query.toString()
  return apiFetch<PagedResult<OutfitSummaryDto>>(
    queryString ? `/api/v1/outfits?${queryString}` : '/api/v1/outfits',
  )
}

export function getOutfit(id: string): Promise<OutfitDto> {
  return apiFetch<OutfitDto>(`/api/v1/outfits/${id}`)
}

export function createOutfit(payload: CreateOutfitRequest): Promise<OutfitDto> {
  return apiFetch<OutfitDto>('/api/v1/outfits', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function updateOutfit(
  id: string,
  payload: UpdateOutfitRequest,
): Promise<OutfitDto> {
  return apiFetch<OutfitDto>(`/api/v1/outfits/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

export function deleteOutfit(id: string): Promise<void> {
  return apiFetch<void>(`/api/v1/outfits/${id}`, {
    method: 'DELETE',
  })
}

export function duplicateOutfit(id: string): Promise<OutfitDto> {
  return apiFetch<OutfitDto>(`/api/v1/outfits/${id}/duplicate`, {
    method: 'POST',
  })
}

export function toggleOutfitFavorite(id: string): Promise<ToggleFavoriteResponse> {
  return apiFetch<ToggleFavoriteResponse>(`/api/v1/outfits/${id}/favorite`, {
    method: 'POST',
  })
}

export function getOutfitShareStatus(id: string): Promise<ShareLinkStatusResponse> {
  return apiFetch<ShareLinkStatusResponse>(`/api/v1/outfits/${id}/share`)
}

export function createOutfitShareLink(
  id: string,
  payload: CreateShareLinkRequest,
): Promise<ShareLinkResponse> {
  return apiFetch<ShareLinkResponse>(`/api/v1/outfits/${id}/share`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function revokeOutfitShareLink(id: string): Promise<void> {
  return apiFetch<void>(`/api/v1/outfits/${id}/share`, {
    method: 'DELETE',
  })
}
