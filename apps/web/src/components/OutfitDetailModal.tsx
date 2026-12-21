import { useState, type FormEvent } from 'react'
import { Archive, Box, Copy, Download, Layers, Pencil, Share2, Sparkles, Star, Trash2, WashingMachine, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ApiError } from '../api/client'
import { getItemThumbPath } from '../api/items'
import {
  CLOTHING_STYLE_LABELS,
  ItemAvailabilityStatus,
  OUTFIT_SOURCE_LABELS,
  OutfitSource,
  type ClothingStyle,
} from '../api/types'
import {
  useDeleteOutfit,
  useDuplicateOutfit,
  useOutfit,
  useToggleOutfitFavorite,
  useUpdateOutfit,
} from '../hooks/useOutfitsQueries'
import { AuthImage } from './AuthImage'
import { ShareOutfitModal } from './ShareOutfitModal'
import { exportOutfitPng } from '../utils/exportOutfitPng'

interface OutfitDetailModalProps {
  outfitId: string
  onClose: () => void
  onDuplicated?: (newOutfitId: string) => void
}

export function OutfitDetailModal({
  outfitId,
  onClose,
  onDuplicated,
}: OutfitDetailModalProps) {
  const { data: outfit, isLoading, isError } = useOutfit(outfitId)
  const toggleFavoriteMutation = useToggleOutfitFavorite()
  const duplicateMutation = useDuplicateOutfit()
  const updateMutation = useUpdateOutfit()
  const deleteMutation = useDeleteOutfit()

  const [isEditing, setIsEditing] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [isShareOpen, setIsShareOpen] = useState(false)
  const [isExportingPng, setIsExportingPng] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const [nameDraft, setNameDraft] = useState('')
  const [styleDraft, setStyleDraft] = useState<ClothingStyle | ''>('')
  const [notesDraft, setNotesDraft] = useState('')

  const isBusy =
    toggleFavoriteMutation.isPending ||
    duplicateMutation.isPending ||
    updateMutation.isPending ||
    deleteMutation.isPending ||
    isExportingPng

  const startEditing = () => {
    if (!outfit) {
      return
    }
    setNameDraft(outfit.name)
    setStyleDraft(outfit.style ?? '')
    setNotesDraft(outfit.notes ?? '')
    setConfirmDelete(false)
    setActionError(null)
    setIsEditing(true)
  }

  const handleToggleFavorite = async () => {
    if (!outfit) {
      return
    }
    setActionError(null)
    try {
      await toggleFavoriteMutation.mutateAsync(outfit.id)
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : 'Не вдалося оновити обране.',
      )
    }
  }

  const handleDuplicate = async () => {
    if (!outfit) {
      return
    }
    setActionError(null)
    try {
      const copy = await duplicateMutation.mutateAsync(outfit.id)
      onDuplicated?.(copy.id)
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : 'Не вдалося дублювати образ.',
      )
    }
  }

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault()
    if (!outfit) {
      return
    }
    const trimmedName = nameDraft.trim()
    if (!trimmedName) {
      setActionError('Введіть назву образу.')
      return
    }

    setActionError(null)
    try {
      await updateMutation.mutateAsync({
        id: outfit.id,
        payload: {
          name: trimmedName,
          itemIds: outfit.items.map((item) => item.itemId),
          style: styleDraft === '' ? null : styleDraft,
          notes: notesDraft.trim() || null,
        },
      })
      setIsEditing(false)
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : 'Не вдалося зберегти зміни.',
      )
    }
  }

  const handleDelete = async () => {
    if (!outfit) {
      return
    }
    setActionError(null)
    try {
      await deleteMutation.mutateAsync(outfit.id)
      onClose()
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : 'Не вдалося видалити образ.',
      )
    }
  }

  const handleDownloadPng = async () => {
    if (!outfit) {
      return
    }
    setActionError(null)
    setIsExportingPng(true)
    try {
      await exportOutfitPng({
        name: outfit.name,
        style: outfit.style,
        items: outfit.items.map((item) => ({
          name: item.name,
          categoryNameUk: item.categoryNameUk,
          primaryColorHex: item.primaryColorHex,
          thumbSrc: getItemThumbPath(item.itemId),
        })),
      })
    } catch {
      setActionError('Не вдалося сформувати PNG-картку образу.')
    } finally {
      setIsExportingPng(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="outfit-detail-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isBusy) {
          onClose()
        }
      }}
    >
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white shadow-xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h2 id="outfit-detail-title" className="text-base font-bold text-slate-900">
            {isEditing ? 'Редагувати образ' : outfit?.name ?? 'Деталі образу'}
          </h2>
          <div className="flex items-center gap-1.5">
            {outfit && !isEditing && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleToggleFavorite()}
                aria-label={
                  outfit.isFavorite ? 'Прибрати з обраного' : 'Додати в обране'
                }
                aria-pressed={outfit.isFavorite}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-50"
              >
                <Star
                  className={`h-5 w-5 ${
                    outfit.isFavorite
                      ? 'fill-amber-400 text-amber-500'
                      : 'text-slate-400 hover:text-amber-500'
                  }`}
                />
              </button>
            )}
            <button
              type="button"
              disabled={isBusy}
              onClick={onClose}
              aria-label="Закрити"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="space-y-4 p-5">
          {isLoading && (
            <div className="space-y-3">
              <div className="h-4 w-40 animate-pulse rounded bg-slate-200" />
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div
                    key={i}
                    className="aspect-[3/4] animate-pulse rounded-xl bg-slate-200"
                  />
                ))}
              </div>
            </div>
          )}

          {isError && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700">
              Не вдалося завантажити деталі образу.
            </div>
          )}

          {outfit && !isEditing && (
            <>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-medium text-slate-700">
                  {outfit.style ? CLOTHING_STYLE_LABELS[outfit.style] : 'Без стилю'}
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-medium ${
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
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {outfit.items.map((item) => {
                  const isInLaundry =
                    item.availabilityStatus === ItemAvailabilityStatus.InLaundry
                  const isArchived =
                    item.availabilityStatus === ItemAvailabilityStatus.Archived
                  return (
                    <div
                      key={item.itemId}
                      className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-slate-50"
                    >
                      <div className="relative aspect-[3/4] w-full overflow-hidden bg-slate-100">
                        <AuthImage
                          src={getItemThumbPath(item.itemId)}
                          alt={item.name}
                          className={`h-full w-full object-cover ${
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
                      </div>
                      <div className="p-2">
                        <p className="line-clamp-1 text-xs font-semibold text-slate-900">
                          {item.name}
                        </p>
                        <div className="mt-1 flex items-center justify-between gap-1">
                          <span className="line-clamp-1 text-[11px] text-slate-500">
                            {item.categoryNameUk}
                          </span>
                          {item.primaryColorHex && (
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full border border-slate-300"
                              style={{ backgroundColor: item.primaryColorHex }}
                            />
                          )}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>

              {outfit.notes && (
                <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
                  {outfit.notes}
                </p>
              )}

              {actionError && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                  {actionError}
                </div>
              )}

              <div className="border-t border-slate-100 pt-3">
                {!confirmDelete ? (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={startEditing}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Редагувати
                      </button>

                      <Link
                        to={`/outfits/${outfit.id}/edit`}
                        onClick={onClose}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Layers className="h-3.5 w-3.5" />
                        У конструктор
                      </Link>

                      <Link
                        to={`/fitting-room?outfitId=${outfit.id}`}
                        onClick={onClose}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-900 bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800"
                      >
                        <Box className="h-3.5 w-3.5" />
                        Приміряти в 3D
                      </Link>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleDuplicate()}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        {duplicateMutation.isPending ? 'Копіюємо...' : 'Дублювати'}
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setIsShareOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        <Share2 className="h-3.5 w-3.5" />
                        Поділитися
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleDownloadPng()}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        <Download className="h-3.5 w-3.5" />
                        {isExportingPng ? 'Генерація...' : 'Завантажити PNG'}
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => setConfirmDelete(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Видалити
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2 rounded-xl bg-red-50 p-3">
                    <span className="text-xs font-medium text-red-800">
                      Видалити цей образ назавжди?
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmDelete(false)}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700"
                      >
                        Ні
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleDelete()}
                        className="rounded-lg bg-red-600 px-3 py-1 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
                      >
                        {deleteMutation.isPending ? 'Видалення...' : 'Так'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}

          {outfit && isEditing && (
            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div>
                <label
                  htmlFor="edit-outfit-name"
                  className="block text-xs font-medium text-slate-700"
                >
                  Назва образу *
                </label>
                <input
                  id="edit-outfit-name"
                  type="text"
                  required
                  maxLength={80}
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-outfit-style"
                  className="block text-xs font-medium text-slate-700"
                >
                  Стиль
                </label>
                <select
                  id="edit-outfit-style"
                  value={styleDraft}
                  onChange={(e) =>
                    setStyleDraft(
                      e.target.value === ''
                        ? ''
                        : (Number(e.target.value) as ClothingStyle),
                    )
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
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
                  htmlFor="edit-outfit-notes"
                  className="block text-xs font-medium text-slate-700"
                >
                  Нотатки
                </label>
                <textarea
                  id="edit-outfit-notes"
                  rows={2}
                  maxLength={1000}
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  placeholder="Наприклад: для вечірньої прогулянки"
                />
              </div>

              {actionError && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                  {actionError}
                </div>
              )}

              <div className="flex gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => {
                    setActionError(null)
                    setIsEditing(false)
                  }}
                  className="flex-1 rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  Скасувати
                </button>
                <button
                  type="submit"
                  disabled={isBusy}
                  className="flex-1 rounded-xl bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {updateMutation.isPending ? 'Збереження...' : 'Зберегти'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {outfit && isShareOpen && (
        <ShareOutfitModal
          outfitId={outfit.id}
          outfitName={outfit.name}
          onClose={() => setIsShareOpen(false)}
        />
      )}
    </div>
  )
}
