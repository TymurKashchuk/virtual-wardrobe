import { apiFetch } from './client'
import type {
  AnalyzeItemResponse,
  CategoryDto,
  ClearLaundryResponse,
  ClothingSeason,
  ClothingStyle,
  ColorDto,
  GarmentTypeDto,
  ItemAvailabilityResponse,
  ItemAvailabilityStatus,
  ItemDto,
  ItemFilterParams,
  OutfitSummaryDto,
  PagedResult,
  WardrobeSummaryDto,
} from './types'

export interface CreateItemPayload {
  name: string
  categoryId: number
  garmentTypeId?: number | null
  primaryColorId: number
  secondaryColorIds?: number[]
  style: ClothingStyle
  seasons?: ClothingSeason
  notes?: string
  photo: File
}

export interface UpdateItemPayload {
  name: string
  categoryId: number
  garmentTypeId?: number | null
  primaryColorId: number
  secondaryColorIds?: number[]
  style: ClothingStyle
  seasons?: ClothingSeason
  notes?: string
  newPhoto?: File
}

export function getCategories(): Promise<CategoryDto[]> {
  return apiFetch<CategoryDto[]>('/api/v1/categories', { skipAuthRefresh: true })
}

export function getGarmentTypes(): Promise<GarmentTypeDto[]> {
  return apiFetch<GarmentTypeDto[]>('/api/v1/garment-types', { skipAuthRefresh: true })
}

export function getColors(): Promise<ColorDto[]> {
  return apiFetch<ColorDto[]>('/api/v1/colors', { skipAuthRefresh: true })
}

export function getItems(params: ItemFilterParams = {}): Promise<PagedResult<ItemDto>> {
  const query = new URLSearchParams()

  params.categoryIds?.forEach((id) => query.append('categoryIds', String(id)))
  params.colorIds?.forEach((id) => query.append('colorIds', String(id)))

  if (params.seasons !== undefined && params.seasons > 0) {
    query.set('seasons', String(params.seasons))
  }

  if (params.availabilityStatus !== undefined) {
    query.set('availabilityStatus', String(params.availabilityStatus))
  }

  if (params.search?.trim()) {
    query.set('search', params.search.trim())
  }
  if (params.sortBy) {
    query.set('sortBy', params.sortBy)
  }
  if (params.page) {
    query.set('page', String(params.page))
  }
  if (params.pageSize) {
    query.set('pageSize', String(params.pageSize))
  }

  const queryString = query.toString()
  return apiFetch<PagedResult<ItemDto>>(
    queryString ? `/api/v1/items?${queryString}` : '/api/v1/items',
  )
}

export function createItem(payload: CreateItemPayload): Promise<ItemDto> {
  const formData = new FormData()
  formData.append('name', payload.name)
  formData.append('categoryId', String(payload.categoryId))
  if (payload.garmentTypeId != null) {
    formData.append('garmentTypeId', String(payload.garmentTypeId))
  }
  formData.append('primaryColorId', String(payload.primaryColorId))
  payload.secondaryColorIds?.forEach((id) =>
    formData.append('secondaryColorIds', String(id)),
  )
  formData.append('style', String(payload.style))
  if (payload.seasons !== undefined) {
    formData.append('seasons', String(payload.seasons))
  }
  if (payload.notes?.trim()) {
    formData.append('notes', payload.notes.trim())
  }
  formData.append('photo', payload.photo)

  return apiFetch<ItemDto>('/api/v1/items', {
    method: 'POST',
    body: formData,
  })
}

export function updateItem(
  id: string,
  payload: UpdateItemPayload,
): Promise<ItemDto> {
  const formData = new FormData()
  formData.append('name', payload.name)
  formData.append('categoryId', String(payload.categoryId))
  if (payload.garmentTypeId != null) {
    formData.append('garmentTypeId', String(payload.garmentTypeId))
  }
  formData.append('primaryColorId', String(payload.primaryColorId))
  payload.secondaryColorIds?.forEach((secId) =>
    formData.append('secondaryColorIds', String(secId)),
  )
  formData.append('style', String(payload.style))
  if (payload.seasons !== undefined) {
    formData.append('seasons', String(payload.seasons))
  }
  if (payload.notes?.trim()) {
    formData.append('notes', payload.notes.trim())
  }
  if (payload.newPhoto) {
    formData.append('newPhoto', payload.newPhoto)
  }

  return apiFetch<ItemDto>(`/api/v1/items/${id}`, {
    method: 'PUT',
    body: formData,
  })
}

export function getWardrobeSummary(): Promise<WardrobeSummaryDto> {
  return apiFetch<WardrobeSummaryDto>('/api/v1/items/summary')
}

export function getItemOutfits(id: string): Promise<OutfitSummaryDto[]> {
  return apiFetch<OutfitSummaryDto[]>(`/api/v1/items/${id}/outfits`)
}

export function deleteItem(id: string): Promise<void> {
  return apiFetch<void>(`/api/v1/items/${id}`, { method: 'DELETE' })
}

export function updateItemAvailability(
  id: string,
  status: ItemAvailabilityStatus,
): Promise<ItemAvailabilityResponse> {
  return apiFetch<ItemAvailabilityResponse>(`/api/v1/items/${id}/availability`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  })
}

export function clearLaundry(): Promise<ClearLaundryResponse> {
  return apiFetch<ClearLaundryResponse>('/api/v1/items/laundry/clear', {
    method: 'POST',
  })
}

export function analyzeItemPhoto(
  photo: File,
  signal?: AbortSignal,
): Promise<AnalyzeItemResponse> {
  const formData = new FormData()
  formData.append('photo', photo)

  return apiFetch<AnalyzeItemResponse>('/api/v1/items/analyze', {
    method: 'POST',
    body: formData,
    signal,
  })
}

export function getItemThumbPath(id: string): string {
  return `/api/v1/items/${id}/thumb`
}

export function getItemPhotoPath(id: string): string {
  return `/api/v1/items/${id}/photo`
}

export function getItemCutoutPath(id: string): string {
  return `/api/v1/items/${id}/cutout`
}

export function getItemTexturePath(id: string): string {
  return `/api/v1/items/${id}/texture`
}
