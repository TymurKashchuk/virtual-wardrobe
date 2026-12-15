import { Layers, Sparkles, Star, WashingMachine } from 'lucide-react'
import { getItemThumbPath } from '../api/items'
import {
  CLOTHING_STYLE_LABELS,
  OUTFIT_SOURCE_LABELS,
  OutfitSource,
  type OutfitSummaryDto,
} from '../api/types'
import { AuthImage } from './AuthImage'

interface OutfitCardProps {
  outfit: OutfitSummaryDto
  isTogglingFavorite?: boolean
  onSelect?: (outfit: OutfitSummaryDto) => void
  onToggleFavorite?: (outfitId: string) => void
}

function formatItemsCount(count: number): string {
  const mod10 = count % 10
  const mod100 = count % 100
  if (mod10 === 1 && mod100 !== 11) {
    return `${count} річ`
  }
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return `${count} речі`
  }
  return `${count} речей`
}

export function OutfitCard({
  outfit,
  isTogglingFavorite = false,
  onSelect,
  onToggleFavorite,
}: OutfitCardProps) {
  const previewIds = outfit.itemIds.slice(0, 4)
  const extraCount = Math.max(0, outfit.itemsCount - 4)

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs transition hover:border-slate-300 hover:shadow-sm">
      <div className="relative aspect-square w-full overflow-hidden bg-slate-100">
        <button
          type="button"
          onClick={() => onSelect?.(outfit)}
          aria-label={`Відкрити образ ${outfit.name}`}
          className="block h-full w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-900"
        >
          {previewIds.length > 0 ? (
            <div className="grid h-full w-full grid-cols-2 grid-rows-2 gap-0.5 bg-slate-200">
              {previewIds.map((itemId, index) => {
                const showOverflow = index === 3 && extraCount > 0
                return (
                  <div key={itemId} className="relative h-full w-full overflow-hidden bg-slate-100">
                    <AuthImage
                      src={getItemThumbPath(itemId)}
                      alt={outfit.name}
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
                    />
                    {showOverflow && (
                      <div className="absolute inset-0 flex items-center justify-center bg-slate-900/55 text-xs font-bold text-white">
                        +{extraCount}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="flex h-full w-full items-center justify-center text-slate-300">
              <Layers className="h-10 w-10" />
            </div>
          )}
        </button>

        {onToggleFavorite && (
          <button
            type="button"
            disabled={isTogglingFavorite}
            onClick={() => onToggleFavorite(outfit.id)}
            aria-label={
              outfit.isFavorite ? 'Прибрати з обраного' : 'Додати в обране'
            }
            aria-pressed={outfit.isFavorite}
            className="absolute right-2.5 top-2.5 rounded-full bg-white/90 p-1.5 shadow-xs backdrop-blur transition hover:bg-white disabled:opacity-50"
          >
            <Star
              className={`h-4 w-4 ${
                outfit.isFavorite
                  ? 'fill-amber-400 text-amber-500'
                  : 'text-slate-500 hover:text-amber-500'
              }`}
            />
          </button>
        )}
      </div>

      <button
        type="button"
        onClick={() => onSelect?.(outfit)}
        className="flex flex-1 flex-col justify-between p-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-900"
      >
        <div>
          <p className="line-clamp-1 text-sm font-semibold text-slate-900">
            {outfit.name}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            {outfit.style ? CLOTHING_STYLE_LABELS[outfit.style] : 'Без стилю'} ·{' '}
            {formatItemsCount(outfit.itemsCount)}
          </p>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
              outfit.source === OutfitSource.Recommendation
                ? 'bg-amber-50 text-amber-700'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            {outfit.source === OutfitSource.Recommendation && (
              <Sparkles className="h-3 w-3" />
            )}
            {OUTFIT_SOURCE_LABELS[outfit.source]}
          </span>

          {outfit.unavailableItemsCount > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-700">
              <WashingMachine className="h-3 w-3" />
              {formatItemsCount(outfit.unavailableItemsCount)} недоступно
            </span>
          )}
        </div>
      </button>
    </article>
  )
}
