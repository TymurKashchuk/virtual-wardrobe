import { useMemo, useState } from 'react'
import { Archive, Check, RotateCcw, Search, Shirt, WashingMachine, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { getItemThumbPath } from '../api/items'
import { ItemAvailabilityStatus, type CategoryDto, type ColorDto, type ItemDto } from '../api/types'
import { useDebouncedValue } from '../hooks/useDebouncedValue'
import { useInfiniteItems } from '../hooks/useWardrobeQueries'
import {
  getSelectedItemIds,
  getSlotItemCount,
  isOutfitSlotCode,
  MAX_ACCESSORIES_PER_OUTFIT,
  type OutfitSlotCode,
  type OutfitSlotsState,
} from '../utils/outfitBuilderSlots'
import { AuthImage } from './AuthImage'

interface OutfitItemPickerProps {
  categories: CategoryDto[]
  colors: ColorDto[]
  activeCategoryCode: OutfitSlotCode
  onChangeCategoryCode: (code: OutfitSlotCode) => void
  slots: OutfitSlotsState
  onToggleItem: (item: ItemDto) => void
  onCloseMobile?: () => void
}

export function OutfitItemPicker({
  categories,
  colors,
  activeCategoryCode,
  onChangeCategoryCode,
  slots,
  onToggleItem,
  onCloseMobile,
}: OutfitItemPickerProps) {
  const [searchInput, setSearchInput] = useState('')
  const [selectedColorIds, setSelectedColorIds] = useState<number[]>([])

  const debouncedSearch = useDebouncedValue(searchInput, 300)

  const sortedCategories = useMemo(
    () =>
      [...categories]
        .filter((cat) => isOutfitSlotCode(cat.code))
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [categories],
  )

  const activeCategory = useMemo(
    () => sortedCategories.find((cat) => cat.code === activeCategoryCode),
    [sortedCategories, activeCategoryCode],
  )

  const filters = useMemo(
    () => ({
      categoryIds: activeCategory ? [activeCategory.id] : undefined,
      colorIds: selectedColorIds.length > 0 ? selectedColorIds : undefined,
      search: debouncedSearch.trim() || undefined,
      sortBy: 'newest' as const,
    }),
    [activeCategory, selectedColorIds, debouncedSearch],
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

  const selectedIds = useMemo(() => getSelectedItemIds(slots), [slots])

  const hasActiveFilters =
    selectedColorIds.length > 0 || debouncedSearch.trim().length > 0

  const isAccessoriesFull =
    activeCategoryCode === 'accessories' &&
    slots.accessories.length >= MAX_ACCESSORIES_PER_OUTFIT

  const toggleColorFilter = (colorId: number) => {
    setSelectedColorIds((prev) =>
      prev.includes(colorId)
        ? prev.filter((id) => id !== colorId)
        : [...prev, colorId],
    )
  }

  const resetFilters = () => {
    setSearchInput('')
    setSelectedColorIds([])
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Вибір речей зі шафи
          </h2>
          <p className="text-xs text-slate-500">
            {activeCategoryCode === 'accessories'
              ? `Аксесуари: обрано ${slots.accessories.length} з ${MAX_ACCESSORIES_PER_OUTFIT}`
              : 'Натисніть на річ, щоб додати або прибрати'}
          </p>
        </div>

        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Закрити панель вибору"
            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
          >
            Готово
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <div className="space-y-3 border-b border-slate-100 px-4 py-3">
        <div
          role="tablist"
          aria-label="Категорії речей"
          className="flex flex-wrap gap-1.5"
        >
          {sortedCategories.map((category) => {
            if (!isOutfitSlotCode(category.code)) {
              return null
            }
            const code = category.code
            const isActive = code === activeCategoryCode
            const slotCount = getSlotItemCount(slots, code)

            return (
              <button
                key={category.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onChangeCategoryCode(code)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                  isActive
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <span>{category.nameUk}</span>
                {slotCount > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[10px] font-semibold ${
                      isActive
                        ? 'bg-white/20 text-white'
                        : 'bg-emerald-100 text-emerald-700'
                    }`}
                  >
                    {code === 'accessories'
                      ? `${slotCount}/${MAX_ACCESSORIES_PER_OUTFIT}`
                      : '✓'}
                  </span>
                )}
              </button>
            )
          })}
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Пошук речі за назвою..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {colors.map((color) => {
            const active = selectedColorIds.includes(color.id)
            return (
              <button
                key={color.id}
                type="button"
                onClick={() => toggleColorFilter(color.id)}
                title={color.nameUk}
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition ${
                  active
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                }`}
              >
                <span
                  className="h-2.5 w-2.5 rounded-full border border-slate-300"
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
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            >
              <RotateCcw className="h-3 w-3" />
              Скинути
            </button>
          )}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {isLoading ? (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-2">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="aspect-[3/4] animate-pulse rounded-xl bg-slate-100"
              />
            ))}
          </div>
        ) : isError ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-center text-xs text-red-700">
            Не вдалося завантажити речі. Спробуйте оновити сторінку.
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-8 text-center">
            <Shirt className="h-7 w-7 text-slate-400" />
            <p className="mt-2 text-xs font-medium text-slate-700">
              {hasActiveFilters
                ? 'За цими фільтрами речей не знайдено'
                : 'У цій категорії ще немає речей'}
            </p>
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={resetFilters}
                className="mt-3 inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Скинути фільтри
              </button>
            ) : (
              <Link
                to="/wardrobe"
                className="mt-3 inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
              >
                Перейти до шафи
              </Link>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-2">
              {items.map((item) => {
                const isSelected = selectedIds.has(item.id)
                const isDisabled = isAccessoriesFull && !isSelected
                const isInLaundry =
                  item.availabilityStatus === ItemAvailabilityStatus.InLaundry
                const isArchived =
                  item.availabilityStatus === ItemAvailabilityStatus.Archived

                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={isDisabled}
                    onClick={() => onToggleItem(item)}
                    title={
                      isDisabled
                        ? `Максимум ${MAX_ACCESSORIES_PER_OUTFIT} аксесуари в образі`
                        : item.name
                    }
                    className={`group flex flex-col overflow-hidden rounded-xl border text-left transition ${
                      isSelected
                        ? 'border-slate-900 bg-slate-50 ring-2 ring-slate-900/15'
                        : isDisabled
                          ? 'cursor-not-allowed border-slate-200 bg-white opacity-45'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:shadow-xs'
                    }`}
                  >
                    <div className="relative aspect-[3/4] w-full overflow-hidden bg-slate-100">
                      <AuthImage
                        src={getItemThumbPath(item.id)}
                        alt={item.name}
                        className={`h-full w-full object-cover transition group-hover:scale-[1.02] ${
                          isArchived
                            ? 'opacity-55 grayscale-[40%]'
                            : isInLaundry
                              ? 'opacity-75'
                              : ''
                        }`}
                      />
                      {isInLaundry && (
                        <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-0.5 rounded-full bg-sky-600/90 px-1.5 py-0.5 text-[10px] font-medium text-white">
                          <WashingMachine className="h-2.5 w-2.5" />
                          У пранні
                        </span>
                      )}
                      {isArchived && (
                        <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-0.5 rounded-full bg-slate-700/90 px-1.5 py-0.5 text-[10px] font-medium text-white">
                          <Archive className="h-2.5 w-2.5" />
                          Архів
                        </span>
                      )}
                      {isSelected && (
                        <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 text-white shadow-xs">
                          <Check className="h-3 w-3" />
                        </span>
                      )}
                    </div>

                    <div className="p-2">
                      <p className="truncate text-xs font-semibold text-slate-900">
                        {item.name}
                      </p>
                      <div className="mt-1 flex items-center gap-1">
                        {item.colors.slice(0, 3).map((color) => (
                          <span
                            key={color.colorId}
                            title={color.nameUk}
                            className="h-2.5 w-2.5 rounded-full border border-slate-300"
                            style={{ backgroundColor: color.hex }}
                          />
                        ))}
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>

            {hasNextPage && (
              <div className="flex justify-center pt-1">
                <button
                  type="button"
                  disabled={isFetchingNextPage}
                  onClick={() => void fetchNextPage()}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  {isFetchingNextPage ? 'Завантаження...' : 'Завантажити ще'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
