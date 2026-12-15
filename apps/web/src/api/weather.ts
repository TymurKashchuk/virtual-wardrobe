import { apiFetch } from './client'
import type { CitySearchResultDto, CurrentWeatherDto } from './types'

export function searchCities(query: string): Promise<CitySearchResultDto[]> {
  const trimmed = query.trim()
  if (trimmed.length < 2) {
    return Promise.resolve([])
  }

  const params = new URLSearchParams({ q: trimmed })
  return apiFetch<CitySearchResultDto[]>(`/api/v1/weather/cities?${params.toString()}`)
}

export function getCurrentWeather(): Promise<CurrentWeatherDto> {
  return apiFetch<CurrentWeatherDto>('/api/v1/weather/current')
}
