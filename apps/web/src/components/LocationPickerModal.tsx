import { useState } from 'react'
import { LocateFixed, MapPin, Search, X } from 'lucide-react'
import { ApiError } from '../api/client'
import type { CitySearchResultDto } from '../api/types'
import { useDebouncedValue } from '../hooks/useDebouncedValue'
import { useUpdateLocation } from '../hooks/useProfileQueries'
import { useCitySearch } from '../hooks/useWeatherQueries'
import { formatCityDisplayName } from '../utils/seasons'

interface LocationPickerModalProps {
  currentCityName?: string | null
  onSaved?: () => void
  onClose: () => void
}

export function LocationPickerModal({
  currentCityName,
  onSaved,
  onClose,
}: LocationPickerModalProps) {
  const [query, setQuery] = useState('')
  const [geoLoading, setGeoLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const debouncedQuery = useDebouncedValue(query, 300)
  const { data: cities = [], isFetching: isSearching } = useCitySearch(debouncedQuery)
  const updateLocationMutation = useUpdateLocation()

  const isBusy = geoLoading || updateLocationMutation.isPending

  const handleSelectCity = async (city: CitySearchResultDto) => {
    setError(null)
    try {
      await updateLocationMutation.mutateAsync({
        cityName: formatCityDisplayName(city.name, city.admin1, city.country),
        latitude: city.latitude,
        longitude: city.longitude,
      })
      onSaved?.()
      onClose()
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Не вдалося зберегти місто.',
      )
    }
  }

  const handleUseGeolocation = () => {
    if (!('geolocation' in navigator)) {
      setError('Ваш браузер не підтримує геолокацію. Оберіть місто вручну.')
      return
    }

    setError(null)
    setGeoLoading(true)

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = Number(position.coords.latitude.toFixed(4))
        const lon = Number(position.coords.longitude.toFixed(4))

        updateLocationMutation
          .mutateAsync({
            cityName: 'Поточна локація',
            latitude: lat,
            longitude: lon,
          })
          .then(() => {
            onSaved?.()
            onClose()
          })
          .catch((err: unknown) => {
            setError(
              err instanceof ApiError
                ? err.message
                : 'Не вдалося зберегти координати.',
            )
          })
          .finally(() => {
            setGeoLoading(false)
          })
      },
      () => {
        setGeoLoading(false)
        setError('Доступ до геолокації відхилено. Ви можете знайти місто в пошуку нижче.')
      },
      { timeout: 8000, maximumAge: 5 * 60 * 1000 },
    )
  }

  const handleClearLocation = async () => {
    setError(null)
    try {
      await updateLocationMutation.mutateAsync({
        cityName: null,
        latitude: null,
        longitude: null,
      })
      onClose()
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Не вдалося очистити локацію.',
      )
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="location-picker-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isBusy) {
          onClose()
        }
      }}
    >
      <div className="w-full max-w-md overflow-hidden rounded-t-2xl bg-white shadow-xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h2 id="location-picker-title" className="text-base font-bold text-slate-900">
            Локація для погоди
          </h2>
          <button
            type="button"
            disabled={isBusy}
            onClick={onClose}
            aria-label="Закрити"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          {currentCityName && (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-700">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <MapPin className="h-3.5 w-3.5 text-slate-500" />
                {currentCityName}
              </span>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleClearLocation()}
                className="text-red-600 hover:underline disabled:opacity-50"
              >
                Очистити
              </button>
            </div>
          )}

          <button
            type="button"
            disabled={isBusy}
            onClick={handleUseGeolocation}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
          >
            <LocateFixed className="h-4 w-4 text-sky-600" />
            {geoLoading ? 'Визначаємо координати...' : 'Визначити мою локацію автоматично'}
          </button>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Або введіть назву міста (наприклад, Київ)..."
              className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
            />
          </div>

          {debouncedQuery.trim().length >= 2 && (
            <div className="max-h-56 space-y-1 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/70 p-1.5">
              {isSearching && (
                <p className="px-3 py-2 text-xs text-slate-500">Шукаємо міста...</p>
              )}

              {!isSearching && cities.length === 0 && (
                <p className="px-3 py-2 text-xs text-slate-500">
                  Міст за запитом «{debouncedQuery.trim()}» не знайдено.
                </p>
              )}

              {!isSearching &&
                cities.map((city) => {
                  const fullLabel = formatCityDisplayName(
                    city.name,
                    city.admin1,
                    city.country,
                  )
                  return (
                    <button
                      key={`${city.name}-${city.latitude}-${city.longitude}`}
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleSelectCity(city)}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs text-slate-800 hover:bg-white hover:shadow-2xs disabled:opacity-50"
                    >
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span className="line-clamp-1">{fullLabel}</span>
                    </button>
                  )
                })}
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              {error}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
