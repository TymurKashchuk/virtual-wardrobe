import { useQuery } from '@tanstack/react-query'
import { getCurrentWeather, searchCities } from '../api/weather'

export const WEATHER_CURRENT_KEY = ['weather', 'current'] as const

export function useCitySearch(query: string) {
  const trimmed = query.trim()

  return useQuery({
    queryKey: ['weather', 'cities', trimmed.toLowerCase()],
    queryFn: () => searchCities(trimmed),
    enabled: trimmed.length >= 2,
    staleTime: 60 * 60 * 1000,
  })
}

export function useCurrentWeather(enabled: boolean) {
  return useQuery({
    queryKey: WEATHER_CURRENT_KEY,
    queryFn: getCurrentWeather,
    enabled,
    staleTime: 15 * 60 * 1000,
    retry: false,
  })
}
