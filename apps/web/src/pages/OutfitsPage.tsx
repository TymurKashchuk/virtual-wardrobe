import { useMemo, useState } from 'react'
import {
  Layers,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Star,
} from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { ApiError } from '../api/client'
import { CLOTHING_STYLE_LABELS, type ClothingStyle } from '../api/types'
import { AppHeader } from '../components/AppHeader'
import { OutfitCard } from '../components/OutfitCard'
import { OutfitDetailModal } from '../components/OutfitDetailModal'
import { useDebouncedValue } from '../hooks/useDebouncedValue'
import {
  useInfiniteOutfits,
  useToggleOutfitFavorite,
} from '../hooks/useOutfitsQueries'

export function OutfitsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const onlyFavorites = searchParams.get('favorites') === '1'

  const [searchInput, setSearchInput] = useState('')
  const [selectedStyle, setSelectedStyle] = useState<ClothingStyle | null>(null)
  const [selectedOutfitId, setSelectedOutfitId] = useState<string | null>(null)
  const [togglingId, setTogglingId] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const setOnlyFavorites = (nextFavorites: boolean) => {
    const next = new URLSearchParams(searchParams)
    if (nextFavorites) {
      next.set('favorites', '1')
    } else {
      next.delete('favorites')
    }
    setSearchParams(next, { replace: true })
  }

  const debouncedSearch = useDebouncedValue(searchInput, 300)

  const filters = useMemo(
    () => ({
      search: debouncedSearch || undefined,
      isFavorite: onlyFavorites ? true : undefined,
      style: selectedStyle ?? undefined,
    }),
    [debouncedSearch, onlyFavorites, selectedStyle],
  )

  const {
    data,
    isLoading,
    isError,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useInfiniteOutfits(filters)

  const toggleFavoriteMutation = useToggleOutfitFavorite()

  const outfits = useMemo(
    () => data?.pages.flatMap((page) => page.items) ?? [],
    [data],
  )
  const totalCount = data?.pages[0]?.totalCount ?? 0

  const hasActiveFilters =
    onlyFavorites || selectedStyle !== null || debouncedSearch.trim().length > 0

  const resetFilters = () => {
    setSearchInput('')
    setOnlyFavorites(false)
    setSelectedStyle(null)
  }

  const handleToggleFavorite = async (outfitId: string) => {
    setActionError(null)
    setTogglingId(outfitId)
    try {
      await toggleFavoriteMutation.mutateAsync(outfitId)
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : 'Не вдалося оновити обране.',
      )
    } finally {
      setTogglingId(null)
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <AppHeader
        actions={
          <Link
            to="/outfits/new"
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
          >
            <Plus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Створити образ</span>
          </Link>
        }
      />

      <main className="mx-auto max-w-5xl space-y-4 px-4 py-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold tracking-tight">
              {onlyFavorites ? 'Обрані образи' : 'Мої образи'}
            </h1>
            <p className="text-xs text-slate-500">Знайдено: {totalCount}</p>
          </div>
        </div>
        {/* Search & Favorites toggle */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Пошук за назвою образу..."
              className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
            <button
              type="button"
              onClick={() => setOnlyFavorites(false)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                !onlyFavorites
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Усі
            </button>
            <button
              type="button"
              onClick={() => setOnlyFavorites(true)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                onlyFavorites
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Star
                className={`h-3.5 w-3.5 ${
                  onlyFavorites ? 'fill-amber-400 text-amber-400' : 'text-amber-500'
                }`}
              />
              Обране
            </button>
          </div>
        </div>

        {/* Style chips */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedStyle(null)}
            className={`rounded-full px-3 py-1 text-xs font-medium transition ${
              selectedStyle === null
                ? 'bg-slate-900 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            Усі стилі
          </button>

          {Object.entries(CLOTHING_STYLE_LABELS).map(([value, label]) => {
            const styleValue = Number(value) as ClothingStyle
            const active = selectedStyle === styleValue
            return (
              <button
                key={value}
                type="button"
                onClick={() =>
                  setSelectedStyle((prev) =>
                    prev === styleValue ? null : styleValue,
                  )
                }
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                {label}
              </button>
            )
          })}

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-200/70"
            >
              <RotateCcw className="h-3 w-3" />
              Скинути
            </button>
          )}
        </div>

        {actionError && (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
            {actionError}
          </div>
        )}

        {/* Loading skeleton */}
        {isLoading && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            {Array.from({ length: 8 }).map((_, idx) => (
              <div
                key={idx}
                className="aspect-[3/4] animate-pulse rounded-2xl bg-slate-200"
              />
            ))}
          </div>
        )}

        {/* Error state */}
        {isError && (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            Не вдалося завантажити образи. Перевірте підключення до API.
          </div>
        )}

        {/* Empty states */}
        {!isLoading && !isError && outfits.length === 0 && (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
            <Layers className="h-10 w-10 text-slate-300" />
            {hasActiveFilters ? (
              <>
                <p className="mt-3 text-sm font-medium text-slate-900">
                  {onlyFavorites && selectedStyle === null && !debouncedSearch.trim()
                    ? 'У вас поки немає обраних образів'
                    : 'За обраними фільтрами образів не знайдено'}
                </p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
                >
                  Показати всі образи
                </button>
              </>
            ) : (
              <>
                <p className="mt-3 text-sm font-medium text-slate-900">
                  У вас поки немає збережених образів
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Складіть образ вручну в конструкторі або згенеруйте рекомендації на основі вашої шафи.
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  <Link
                    to="/outfits/new"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Створити образ
                  </Link>
                  <Link
                    to="/recommendations"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                    Підібрати автоматично
                  </Link>
                </div>
              </>
            )}
          </div>
        )}

        {/* Outfits grid */}
        {!isLoading && !isError && outfits.length > 0 && (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {outfits.map((outfit) => (
                <OutfitCard
                  key={outfit.id}
                  outfit={outfit}
                  isTogglingFavorite={togglingId === outfit.id}
                  onSelect={(clicked) => setSelectedOutfitId(clicked.id)}
                  onToggleFavorite={(id) => void handleToggleFavorite(id)}
                />
              ))}
            </div>

            {hasNextPage && (
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  disabled={isFetchingNextPage}
                  onClick={() => void fetchNextPage()}
                  className="rounded-xl border border-slate-200 bg-white px-5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                >
                  {isFetchingNextPage ? 'Завантаження...' : 'Завантажити ще'}
                </button>
              </div>
            )}
          </>
        )}
      </main>

      {selectedOutfitId && (
        <OutfitDetailModal
          outfitId={selectedOutfitId}
          onDuplicated={(newId) => setSelectedOutfitId(newId)}
          onClose={() => setSelectedOutfitId(null)}
        />
      )}
    </div>
  )
}
