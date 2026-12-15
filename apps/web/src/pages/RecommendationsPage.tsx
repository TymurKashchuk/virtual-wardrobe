import { useCallback, useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  CloudSun,
  MapPin,
  Pin,
  RefreshCw,
  RotateCcw,
  Sparkles,
  WashingMachine,
  X,
} from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { ApiError } from '../api/client'
import {
  CLOTHING_STYLE_LABELS,
  type ClothingStyle,
  type RecommendedOutfitDto,
  type WeatherContextDto,
} from '../api/types'
import { AppHeader } from '../components/AppHeader'
import { LocationPickerModal } from '../components/LocationPickerModal'
import { RecommendedOutfitCard } from '../components/RecommendedOutfitCard'
import { SaveRecommendationModal } from '../components/SaveRecommendationModal'
import { useProfile } from '../hooks/useProfileQueries'
import { useGenerateRecommendations } from '../hooks/useRecommendationsQueries'

export function RecommendationsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const anchorItemId = searchParams.get('anchorItemId')

  const [selectedStyle, setSelectedStyle] = useState<ClothingStyle | null>(null)
  const [includeLaundry, setIncludeLaundry] = useState(false)
  const [useWeather, setUseWeather] = useState(false)
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false)
  const [outfits, setOutfits] = useState<RecommendedOutfitDto[]>([])
  const [missingRequirements, setMissingRequirements] = useState<string[]>([])
  const [hasLaundryExcluded, setHasLaundryExcluded] = useState(false)
  const [availabilityNotice, setAvailabilityNotice] = useState<string | null>(null)
  const [weatherContext, setWeatherContext] = useState<WeatherContextDto | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [seenHashes, setSeenHashes] = useState<string[]>([])
  const [savedHashes, setSavedHashes] = useState<Set<string>>(() => new Set())
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [saveTarget, setSaveTarget] = useState<{
    outfit: RecommendedOutfitDto
    asFavorite: boolean
  } | null>(null)

  const { data: profile } = useProfile()
  const hasLocation = Boolean(profile?.cityLat != null && profile?.cityLon != null)

  const { mutate: generate, isPending } = useGenerateRecommendations()
  const requestSeqRef = useRef(0)

  const runGenerate = useCallback(
    (
      style: ClothingStyle | null,
      anchorId: string | null,
      excludeHashes: string[],
      withLaundry: boolean,
      withWeather: boolean,
    ) => {
      const seq = ++requestSeqRef.current

      generate(
        {
          style,
          anchorItemId: anchorId,
          excludeHashes: excludeHashes.length > 0 ? excludeHashes : undefined,
          count: 5,
          includeLaundry: withLaundry || undefined,
          useWeather: withWeather || undefined,
        },
        {
          onSuccess: (response) => {
            if (seq !== requestSeqRef.current) {
              return
            }

            setErrorMessage(null)
            setOutfits(response.outfits)
            setMissingRequirements(response.missingRequirements)
            setHasLaundryExcluded(response.hasLaundryExcluded)
            setAvailabilityNotice(response.availabilityNotice)
            setWeatherContext(response.weatherContext)
            setHasMore(response.hasMore)

            const newHashes = response.outfits.map((o) => o.combinationHash)
            setSeenHashes(
              Array.from(new Set([...excludeHashes, ...newHashes])),
            )
          },
          onError: (err) => {
            if (seq !== requestSeqRef.current) {
              return
            }

            setOutfits([])
            setMissingRequirements([])
            setHasLaundryExcluded(false)
            setAvailabilityNotice(null)
            setWeatherContext(null)
            setHasMore(false)
            setErrorMessage(
              err instanceof ApiError
                ? err.message
                : 'Не вдалося згенерувати рекомендації. Перевірте підключення до API.',
            )
          },
        },
      )
    },
    [generate],
  )

  useEffect(() => {
    runGenerate(selectedStyle, anchorItemId, [], includeLaundry, useWeather)
  }, [selectedStyle, anchorItemId, includeLaundry, useWeather, runGenerate])

  const handleToggleWeather = () => {
    if (useWeather) {
      setUseWeather(false)
      setSeenHashes([])
      return
    }
    if (!hasLocation) {
      setIsLocationModalOpen(true)
      return
    }
    setUseWeather(true)
    setSeenHashes([])
  }

  const handleStyleChange = (style: ClothingStyle | null) => {
    if (style === selectedStyle) {
      return
    }
    setSelectedStyle(style)
    setIncludeLaundry(false)
    setSeenHashes([])
  }

  const handleClearAnchor = () => {
    const next = new URLSearchParams(searchParams)
    next.delete('anchorItemId')
    setSearchParams(next, { replace: true })
  }

  const handleDismiss = (combinationHash: string) => {
    setOutfits((prev) =>
      prev.filter((o) => o.combinationHash !== combinationHash),
    )
    setSeenHashes((prev) =>
      prev.includes(combinationHash) ? prev : [...prev, combinationHash],
    )
  }

  const handleSaved = (combinationHash: string) => {
    setSavedHashes((prev) => {
      const next = new Set(prev)
      next.add(combinationHash)
      return next
    })
  }

  const handleLoadMore = () => {
    runGenerate(selectedStyle, anchorItemId, seenHashes, includeLaundry, useWeather)
  }

  const handleRestart = () => {
    setSeenHashes([])
    runGenerate(selectedStyle, anchorItemId, [], includeLaundry, useWeather)
  }

  const handleIncludeLaundry = (nextValue: boolean) => {
    setSeenHashes([])
    setIncludeLaundry(nextValue)
  }

  const anchorItemName = anchorItemId
    ? outfits[0]?.items.find((i) => i.id === anchorItemId)?.name
    : undefined

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <AppHeader
        actions={
          <button
            type="button"
            onClick={handleLoadMore}
            disabled={isPending || missingRequirements.length > 0 || !hasMore}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isPending ? 'animate-spin' : ''}`}
            />
            Інші варіанти
          </button>
        }
      />

      <main className="mx-auto max-w-5xl space-y-5 px-4 py-5">
        <div>
          <h1 className="text-xl font-bold tracking-tight">
            Рекомендації образів
          </h1>
          <p className="text-xs text-slate-500">
            Автоматичний підбір комбінацій із вашої шафи
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleStyleChange(null)}
            className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
              selectedStyle === null
                ? 'bg-slate-900 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            Усі стилі
          </button>

          {Object.entries(CLOTHING_STYLE_LABELS).map(([value, label]) => {
            const numericStyle = Number(value) as ClothingStyle
            const active = selectedStyle === numericStyle
            return (
              <button
                key={value}
                type="button"
                onClick={() => handleStyleChange(numericStyle)}
                className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                {label}
              </button>
            )
          })}

          <button
            type="button"
            onClick={handleToggleWeather}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition ${
              useWeather
                ? 'bg-sky-600 text-white hover:bg-sky-700'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            <CloudSun className="h-3.5 w-3.5" />
            Враховувати погоду
          </button>
        </div>

        {useWeather && weatherContext && (
          weatherContext.weatherUnavailable ? (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
              <div className="flex items-center gap-2">
                <CloudSun className="h-4 w-4 shrink-0 text-amber-600" />
                <span>Погода тимчасово недоступна — показано звичайний підбір.</span>
              </div>
              <button
                type="button"
                onClick={() => setIsLocationModalOpen(true)}
                className="shrink-0 font-medium underline hover:text-amber-700"
              >
                Змінити місто
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-950">
              <div className="space-y-0.5">
                <div className="flex flex-wrap items-center gap-2 font-medium">
                  <CloudSun className="h-4 w-4 shrink-0 text-sky-600" />
                  <span>{weatherContext.cityName}</span>
                  {weatherContext.temperatureC != null && (
                    <span className="font-bold">
                      {weatherContext.temperatureC > 0
                        ? `+${weatherContext.temperatureC}`
                        : weatherContext.temperatureC}
                      °C
                    </span>
                  )}
                  {weatherContext.feelsLikeC != null && (
                    <span className="text-sky-700">
                      (відчувається як{' '}
                      {weatherContext.feelsLikeC > 0
                        ? `+${weatherContext.feelsLikeC}`
                        : weatherContext.feelsLikeC}
                      °C)
                    </span>
                  )}
                  {weatherContext.descriptionUk && (
                    <span className="text-sky-700">· {weatherContext.descriptionUk}</span>
                  )}
                </div>
                {weatherContext.advisoryUk && (
                  <p className="text-sky-800">{weatherContext.advisoryUk}</p>
                )}
              </div>

              <button
                type="button"
                onClick={() => setIsLocationModalOpen(true)}
                className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-white px-2.5 py-1 text-[11px] font-medium text-sky-800 hover:bg-sky-100"
              >
                <MapPin className="h-3 w-3" />
                Змінити місто
              </button>
            </div>
          )
        )}

        {anchorItemId && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
            <div className="flex items-center gap-2">
              <Pin className="h-4 w-4 shrink-0 text-amber-600" />
              <span>
                {anchorItemName
                  ? `Образи підібрано з річчю «${anchorItemName}»`
                  : 'Образи підібрано навколо обраної речі'}
              </span>
            </div>
            <button
              type="button"
              onClick={handleClearAnchor}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-medium text-amber-800 hover:bg-amber-100"
            >
              <X className="h-3.5 w-3.5" />
              Скинути
            </button>
          </div>
        )}

        {availabilityNotice && (
          <div className="flex items-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs text-sky-900">
            <WashingMachine className="h-4 w-4 shrink-0 text-sky-600" />
            <span>{availabilityNotice}</span>
          </div>
        )}

        {includeLaundry && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs text-sky-900">
            <div className="flex items-center gap-2">
              <WashingMachine className="h-4 w-4 shrink-0 text-sky-600" />
              <span>Показано варіанти з урахуванням речей у пранні</span>
            </div>
            <button
              type="button"
              onClick={() => handleIncludeLaundry(false)}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-medium text-sky-800 hover:bg-sky-100"
            >
              <X className="h-3.5 w-3.5" />
              Сховати
            </button>
          </div>
        )}

        {isPending && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div
                key={idx}
                className="h-72 animate-pulse rounded-2xl bg-slate-200"
              />
            ))}
          </div>
        )}

        {!isPending && errorMessage && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {!isPending && !errorMessage && missingRequirements.length > 0 && (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
            <Sparkles className="h-10 w-10 text-slate-300" />
            <p className="mt-3 text-sm font-semibold text-slate-900">
              Поки недостатньо речей для підбору образів
            </p>
            <ul className="mt-2 space-y-1 text-xs text-slate-600">
              {missingRequirements.map((req) => (
                <li key={req}>• {req}</li>
              ))}
            </ul>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {useWeather && (
                <button
                  type="button"
                  onClick={() => {
                    setUseWeather(false)
                    setSeenHashes([])
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-4 py-2 text-xs font-medium text-sky-700 hover:bg-sky-100"
                >
                  <CloudSun className="h-3.5 w-3.5" />
                  Вимкнути погодний фільтр
                </button>
              )}
              {hasLaundryExcluded && !includeLaundry && (
                <button
                  type="button"
                  onClick={() => handleIncludeLaundry(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-4 py-2 text-xs font-medium text-sky-700 hover:bg-sky-100"
                >
                  <WashingMachine className="h-3.5 w-3.5" />
                  Показати з урахуванням речей у пранні
                </button>
              )}
              <Link
                to="/wardrobe"
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
              >
                Перейти до шафи
              </Link>
            </div>
          </div>
        )}

        {!isPending &&
          !errorMessage &&
          missingRequirements.length === 0 &&
          outfits.length === 0 && (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
              <Sparkles className="h-10 w-10 text-slate-300" />
              <p className="mt-3 text-sm font-semibold text-slate-900">
                {seenHashes.length > 0
                  ? 'Ви переглянули всі доступні варіанти'
                  : 'Не вдалося знайти сумісні комбінації'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {seenHashes.length > 0
                  ? 'Можете скинути історію перегляду або змінити фільтр стилю.'
                  : 'Спробуйте обрати інший стиль або додати більше речей у шафу.'}
              </p>
              {seenHashes.length > 0 && (
                <button
                  type="button"
                  onClick={handleRestart}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Показати знову
                </button>
              )}
            </div>
          )}

        {!isPending && outfits.length > 0 && (
          <>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {outfits.map((outfit) => (
                <RecommendedOutfitCard
                  key={outfit.combinationHash}
                  outfit={outfit}
                  isSaved={savedHashes.has(outfit.combinationHash)}
                  onSave={(target, asFavorite) =>
                    setSaveTarget({ outfit: target, asFavorite })
                  }
                  onDismiss={handleDismiss}
                />
              ))}
            </div>

            {hasMore && (
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  onClick={handleLoadMore}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-xs font-medium text-slate-700 shadow-xs hover:bg-slate-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Показати інші варіанти
                </button>
              </div>
            )}
          </>
        )}
      </main>

      {saveTarget && (
        <SaveRecommendationModal
          outfit={saveTarget.outfit}
          defaultFavorite={saveTarget.asFavorite}
          defaultStyle={selectedStyle}
          onSaved={handleSaved}
          onClose={() => setSaveTarget(null)}
        />
      )}

      {isLocationModalOpen && (
        <LocationPickerModal
          currentCityName={profile?.cityName}
          onSaved={() => {
            setSeenHashes([])
            if (useWeather) {
              runGenerate(selectedStyle, anchorItemId, [], includeLaundry, true)
            } else {
              setUseWeather(true)
            }
          }}
          onClose={() => setIsLocationModalOpen(false)}
        />
      )}
    </div>
  )
}
