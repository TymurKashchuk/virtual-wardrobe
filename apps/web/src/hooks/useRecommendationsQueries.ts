import { useMutation } from '@tanstack/react-query'
import { generateRecommendations } from '../api/recommendations'
import type { RecommendationRequest } from '../api/types'

export function useGenerateRecommendations() {
  return useMutation({
    mutationFn: (payload: RecommendationRequest = {}) =>
      generateRecommendations(payload),
  })
}
