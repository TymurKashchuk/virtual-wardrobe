import { apiFetch } from './client'
import type { RecommendationRequest, RecommendationResponse } from './types'

export function generateRecommendations(
  payload: RecommendationRequest = {},
): Promise<RecommendationResponse> {
  return apiFetch<RecommendationResponse>('/api/v1/recommendations', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}
