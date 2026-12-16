import { ApiError } from './client'
import type { ApiErrorPayload, SharedOutfitDto } from './types'

async function parsePublicError(response: Response): Promise<ApiError> {
  let payload: ApiErrorPayload | null = null
  try {
    payload = (await response.json()) as ApiErrorPayload
  } catch {
    // Non-JSON error response
  }

  return new ApiError(
    response.status,
    payload?.message ?? `Помилка запиту (${response.status})`,
    payload?.error,
    payload?.errors,
  )
}

export async function getSharedOutfit(token: string): Promise<SharedOutfitDto> {
  const response = await fetch(`/api/v1/shared/outfits/${encodeURIComponent(token)}`, {
    method: 'GET',
    credentials: 'omit',
  })

  if (!response.ok) {
    throw await parsePublicError(response)
  }

  return (await response.json()) as SharedOutfitDto
}

export async function fetchPublicBlob(
  url: string,
  signal?: AbortSignal,
): Promise<Blob> {
  const response = await fetch(url, {
    method: 'GET',
    credentials: 'omit',
    signal,
  })

  if (!response.ok) {
    throw await parsePublicError(response)
  }

  return response.blob()
}
