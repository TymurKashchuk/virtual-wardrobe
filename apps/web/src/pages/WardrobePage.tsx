import { useMemo, useState } from 'react'
import { Plus, RotateCcw, Search, Shirt, WashingMachine } from 'lucide-react'
import { ApiError } from '../api/client'
import { ItemAvailabilityStatus, type ItemDto } from '../api/types'
import { AddItemModal } from '../components/AddItemModal'
import { AppHeader } from '../components/AppHeader'
import { ItemCard } from '../components/ItemCard'
import { ItemDetailModal } from '../components/ItemDetailModal'
import { WardrobeSummaryBar } from '../components/WardrobeSummaryBar'
import { useDebouncedValue } from '../hooks/useDebouncedValue'
import {
  useCategories,
  useClearLaundry,
  useColors,
  useInfiniteItems,
  useUpdateItemAvailability,
  useWardrobeSummary,
} from '../hooks/useWardrobeQueries'
import { hasSeason, SEASON_OPTIONS, toggleSeasonBit } from '../utils/seasons'

function toggleId(list: number[], id: number): number[] {
  return list.includes(id) ? list.filter((item) => item !== id) : [...list, id]
}

export function WardrobePage() {
  const [selectedCategories, setSelectedCategories] = useState<number[]>([])
  const [selectedColors, setSelectedColors] = useState<number[]>([])
  const [selectedSeasons, setSelectedSeasons] = useState<number>(0)
  const [selectedAvailability, setSelectedAvailability] =
    useState<ItemAvailabilityStatus | null>(null)
  const [searchInput, setSearchInput] = useState('')
  const [sortBy, setSortBy] = useState<'newest' | 'name'>('newest')
  const [isAddOpen, setIsAddOpen] = useState(false)
  const [selectedItem, setSelectedItem] = useState<ItemDto | null>(null)
  const [togglingItemId, setTogglingItemId] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const debouncedSearch = useDebouncedValue(searchInput, 300)

  const { data: categories = [] } = useCategories()
  const { data: colors = [] } = useColors()
  const { data: summary } = useWardrobeSummary()

  const updateAvailabilityMutation = useUpdateItemAvailability()
  const clearLaundryMutation = useClearLaundry()

  const filters = useMemo(
    () => ({
      categoryIds: selectedCategories,
      colorIds: selectedColors,
      seasons: selectedSeasons > 0 ? selectedSeasons : undefined,
      availabilityStatus: selectedAvailability ?? undefined,
      search: debouncedSearch,
      sortBy,
    }),
    [selectedCategories, selectedColors, selectedSeasons, selectedAvailability, debouncedSearch, sortBy],
  )

  const {
    data,
    isLoading,
    isError,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useInfiniteItems(filters)

  const items = useMemo(
    () => data?.pages.flatMap((page) => page.items) ?? [],
    [data],
  )
  const totalCount = data?.pages[0]?.totalCount ?? 0

  const hasActiveFilters =
    selectedCategories.length > 0 ||
    selectedColors.length > 0 ||
    selectedSeasons > 0 ||
    selectedAvailability !== null ||
    debouncedSearch.trim().length > 0

  const resetFilters = () => {
    setSelectedCategories([])
    setSelectedColors([])
    setSelectedSeasons(0)
    setSelectedAvailability(null)
    setSearchInput('')
  }

  const handleToggleLaundry = async (item: ItemDto) => {
    setActionError(null)
    setTogglingItemId(item.id)
    const nextStatus =
      item.availabilityStatus === ItemAvailabilityStatus.InLaundry
        ? ItemAvailabilityStatus.Available
        : ItemAvailabilityStatus.InLaundry
    try {
      await updateAvailabilityMutation.mutateAsync({
        id: item.id,
        status: nextStatus,
      })
    } catch (err) {
      setActionError(
        err instanceof ApiError
          ? err.message
          : 'Не вдалося оновити статус прання.',
      )
    } finally {
      setTogglingItemId(null)
    }
  }

  const handleClearLaundry = async () => {
    setActionError(null)
    try {
      await clearLaundryMutation.mutateAsync()
    } catch (err) {
      setActionError(
        err instanceof ApiError
          ? err.message
          : 'Не вдалося повернути речі з прання.',
      )
    }
  }

  const inLaundryCount = summary?.inLaundryCount ?? 0
  const archivedCount = summary?.archivedCount ?? 0

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <AppHeader
        actions={
          <button
            type="button"
            onClick={() => setIsAddOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
          >
            <Plus className="h-3.5 w-3.5" />
            Додати річ
          </button>
        }
      />

      <main className="mx-auto max-w-5xl space-y-4 px-4 py-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold tracking-tight">Моя шафа</h1>
            <p className="text-xs text-slate-500">Показано: {totalCount} речей</p>
          </div>
        </div>
        {summary && (
          <WardrobeSummaryBar
            summary={summary}
            selectedCategoryIds={selectedCategories}
            onToggleCategory={(catId) =>
              setSelectedCategories((prev) => toggleId(prev, catId))
            }
          />
        )}

        {/* Search and sort bar */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Пошук за назвою..."
              className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <select
            aria-label="Сортування"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'newest' | 'name')}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-slate-900 focus:outline-none"
          >
            <option value="newest">Нові спочатку</option>
            <option value="name">За назвою (А–Я)</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-white p-1">
            {(
              [
                { value: null, label: 'Усі' },
                { value: ItemAvailabilityStatus.Available, label: 'Доступні' },
                {
                  value: ItemAvailabilityStatus.InLaundry,
                  label:
                    inLaundryCount > 0 ? `У пранні (${inLaundryCount})` : 'У пранні',
                },
                {
                  value: ItemAvailabilityStatus.Archived,
                  label:
                    archivedCount > 0 ? `Архів (${archivedCount})` : 'Архів',
                },
              ] as const
            ).map(({ value, label }) => {
              const active = selectedAvailability === value
              return (
                <button
                  key={String(value)}
                  type="button"
                  onClick={() => setSelectedAvailability(value)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                    active
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              )
            })}
          </div>

          {inLaundryCount > 0 && (
            <button
              type="button"
              disabled={clearLaundryMutation.isPending}
              onClick={() => void handleClearLaundry()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-medium text-sky-700 transition hover:bg-sky-100 disabled:opacity-50"
            >
              <WashingMachine className="h-3.5 w-3.5" />
              {clearLaundryMutation.isPending
                ? 'Повертаємо...'
                : `Повернути все з прання (${inLaundryCount})`}
            </button>
          )}
        </div>

        {actionError && (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
            {actionError}
          </div>
        )}

        {/* Category chips */}
        {categories.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {categories.map((category) => {
              const active = selectedCategories.includes(category.id)
              return (
                <button
                  key={category.id}
                  type="button"
                  onClick={() =>
                    setSelectedCategories((prev) => toggleId(prev, category.id))
                  }
                  className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                    active
                      ? 'bg-slate-900 text-white'
                      : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {category.nameUk}
                </button>
              )
            })}
          </div>
        )}

        {/* Season chips */}
        <div className="flex flex-wrap items-center gap-1.5">
          {SEASON_OPTIONS.map((season) => {
            const active = hasSeason(selectedSeasons, season.bit)
            return (
              <button
                key={season.bit}
                type="button"
                onClick={() =>
                  setSelectedSeasons((prev) =>
                    toggleSeasonBit(prev, season.bit, true),
                  )
                }
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                {season.label}
              </button>
            )
          })}
        </div>

        {/* Color chips */}
        {colors.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {colors.map((color) => {
              const active = selectedColors.includes(color.id)
              return (
                <button
                  key={color.id}
                  type="button"
                  onClick={() =>
                    setSelectedColors((prev) => toggleId(prev, color.id))
                  }
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs transition ${
                    active
                      ? 'bg-slate-900 text-white'
                      : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span
                    className="h-3 w-3 rounded-full border border-slate-300"
                    style={{ backgroundColor: color.hex }}
                  />
                  {color.nameUk}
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
        )}

        {/* Content states */}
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

        {isError && (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            Не вдалося завантажити речі. Перевірте підключення до API.
          </div>
        )}

        {!isLoading && !isError && items.length === 0 && (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
            <Shirt className="h-10 w-10 text-slate-300" />
            {hasActiveFilters ? (
              <>
                <p className="mt-3 text-sm font-medium text-slate-900">
                  За обраними фільтрами нічого не знайдено
                </p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
                >
                  Скинути фільтри
                </button>
              </>
            ) : (
              <>
                <p className="mt-3 text-sm font-medium text-slate-900">
                  Ваша шафа поки порожня
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Додайте першу річ, щоб почати збирати образи.
                </p>
                <button
                  type="button"
                  onClick={() => setIsAddOpen(true)}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Додати першу річ
                </button>
              </>
            )}
          </div>
        )}

        {!isLoading && !isError && items.length > 0 && (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {items.map((item) => (
                <ItemCard
                  key={item.id}
                  item={item}
                  isUpdatingAvailability={togglingItemId === item.id}
                  onSelect={(clicked) => setSelectedItem(clicked)}
                  onToggleLaundry={(clicked) => void handleToggleLaundry(clicked)}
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

      {isAddOpen && (
        <AddItemModal
          categories={categories}
          colors={colors}
          onClose={() => setIsAddOpen(false)}
        />
      )}

      {selectedItem && (
        <ItemDetailModal
          item={selectedItem}
          categories={categories}
          colors={colors}
          onUpdated={(updated) => setSelectedItem(updated)}
          onClose={() => setSelectedItem(null)}
        />
      )}
    </div>
  )
}
