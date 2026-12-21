import { Bookmark, Box, Check, Sparkles, Star, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { getItemThumbPath } from '../api/items'
import type { RecommendedOutfitDto } from '../api/types'
import { AuthImage } from './AuthImage'

interface RecommendedOutfitCardProps {
  outfit: RecommendedOutfitDto
  isSaved: boolean
  onSave: (outfit: RecommendedOutfitDto, asFavorite: boolean) => void
  onDismiss: (combinationHash: string) => void
}

export function RecommendedOutfitCard({
  outfit,
  isSaved,
  onSave,
  onDismiss,
}: RecommendedOutfitCardProps) {
  const scorePercent = Math.round(outfit.score * 100)
  const scoreBreakdown = `Колір: ${Math.round(outfit.colorHarmonyScore * 100)}% · Стиль: ${Math.round(outfit.styleUnityScore * 100)}% · Свіжість: ${Math.round(outfit.freshnessScore * 100)}%`
  const tryIn3dUrl = `/fitting-room?itemIds=${outfit.items.map((item) => item.id).join(',')}`

  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-4 py-3">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-700">
          <Sparkles className="h-4 w-4 shrink-0 text-amber-500" />
          <span>{outfit.explanation}</span>
        </div>

        <span
          title={scoreBreakdown}
          className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700"
        >
          {scorePercent}%
        </span>
      </div>

      <div className="grid flex-1 grid-cols-2 gap-2.5 p-4 sm:grid-cols-3">
        {outfit.items.map((item) => (
          <div
            key={item.id}
            className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-slate-50"
          >
            <div className="aspect-[3/4] w-full overflow-hidden bg-slate-100">
              <AuthImage
                src={getItemThumbPath(item.id)}
                alt={item.name}
                className="h-full w-full object-cover"
              />
            </div>

            <div className="p-2">
              <p className="line-clamp-1 text-xs font-semibold text-slate-900">
                {item.name}
              </p>
              <div className="mt-1 flex items-center justify-between gap-1">
                <span className="line-clamp-1 text-[11px] text-slate-500">
                  {item.categoryNameUk}
                </span>
                <div className="flex shrink-0 items-center gap-1">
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
            </div>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-2 border-t border-slate-100 px-4 py-3">
        <Link
          to={tryIn3dUrl}
          title="Приміряти в 3D"
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
        >
          <Box className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">В 3D</span>
        </Link>

        {isSaved ? (
          <div className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700">
            <Check className="h-4 w-4" />
            Збережено в «Мої образи»
          </div>
        ) : (
          <>
            <button
              type="button"
              onClick={() => onSave(outfit, false)}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800"
            >
              <Bookmark className="h-3.5 w-3.5" />
              Зберегти
            </button>

            <button
              type="button"
              onClick={() => onSave(outfit, true)}
              title="Зберегти в обране"
              aria-label="Зберегти в обране"
              className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-amber-50 hover:border-amber-200 hover:text-amber-700"
            >
              <Star className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">В обране</span>
            </button>

            <button
              type="button"
              onClick={() => onDismiss(outfit.combinationHash)}
              title="Відхилити варіант"
              aria-label="Відхилити варіант"
              className="inline-flex items-center justify-center rounded-xl border border-slate-200 p-2 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
            >
              <X className="h-4 w-4" />
            </button>
          </>
        )}
      </div>
    </article>
  )
}
