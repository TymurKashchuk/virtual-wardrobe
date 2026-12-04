import { type FormEvent, useState } from 'react'
import { Star, X } from 'lucide-react'
import { ApiError } from '../api/client'
import {
  CLOTHING_STYLE_LABELS,
  OutfitSource,
  type ClothingStyle,
  type RecommendedOutfitDto,
} from '../api/types'
import {
  useCreateOutfit,
  useToggleOutfitFavorite,
} from '../hooks/useOutfitsQueries'

interface SaveRecommendationModalProps {
  outfit: RecommendedOutfitDto
  defaultFavorite: boolean
  defaultStyle?: ClothingStyle | null
  onSaved: (combinationHash: string) => void
  onClose: () => void
}

export function SaveRecommendationModal({
  outfit,
  defaultFavorite,
  defaultStyle,
  onSaved,
  onClose,
}: SaveRecommendationModalProps) {
  const createOutfitMutation = useCreateOutfit()
  const toggleFavoriteMutation = useToggleOutfitFavorite()

  const [name, setName] = useState('')
  const [style, setStyle] = useState<ClothingStyle | ''>(
    defaultStyle ?? outfit.items[0]?.style ?? '',
  )
  const [notes, setNotes] = useState('')
  const [addToFavorites, setAddToFavorites] = useState(defaultFavorite)
  const [error, setError] = useState<string | null>(null)

  const isSaving =
    createOutfitMutation.isPending || toggleFavoriteMutation.isPending

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)

    const trimmedName = name.trim()
    if (!trimmedName) {
      setError('Введіть назву образу.')
      return
    }

    try {
      const created = await createOutfitMutation.mutateAsync({
        name: trimmedName,
        itemIds: outfit.items.map((item) => item.id),
        style: style === '' ? null : style,
        notes: notes.trim() || null,
        source: OutfitSource.Recommendation,
      })

      if (addToFavorites) {
        await toggleFavoriteMutation.mutateAsync(created.id)
      }

      onSaved(outfit.combinationHash)
      onClose()
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Не вдалося зберегти образ.',
      )
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-recommendation-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSaving) {
          onClose()
        }
      }}
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h2
            id="save-recommendation-title"
            className="text-base font-bold text-slate-900"
          >
            Зберегти образ
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            aria-label="Закрити"
            className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div>
            <label
              htmlFor="outfit-name"
              className="block text-xs font-medium text-slate-700"
            >
              Назва образу *
            </label>
            <input
              id="outfit-name"
              type="text"
              required
              maxLength={80}
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Наприклад: На навчання"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="outfit-style"
              className="block text-xs font-medium text-slate-700"
            >
              Стиль
            </label>
            <select
              id="outfit-style"
              value={style}
              onChange={(e) =>
                setStyle(
                  e.target.value === ''
                    ? ''
                    : (Number(e.target.value) as ClothingStyle),
                )
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            >
              <option value="">Без стилю</option>
              {Object.entries(CLOTHING_STYLE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="outfit-notes"
              className="block text-xs font-medium text-slate-700"
            >
              Нотатка
            </label>
            <textarea
              id="outfit-notes"
              rows={2}
              maxLength={1000}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Необов'язково"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
            <input
              type="checkbox"
              checked={addToFavorites}
              onChange={(e) => setAddToFavorites(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 accent-slate-900"
            />
            <Star
              className={`h-4 w-4 ${
                addToFavorites
                  ? 'fill-amber-400 text-amber-500'
                  : 'text-slate-400'
              }`}
            />
            Додати в «Обране»
          </label>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              {error}
            </div>
          )}

          <div className="flex gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="flex-1 rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Скасувати
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="flex-1 rounded-xl bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {isSaving ? 'Збереження...' : 'Зберегти'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
