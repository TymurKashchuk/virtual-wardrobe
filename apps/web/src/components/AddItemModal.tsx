import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { ImagePlus, Loader2, RefreshCw, Sparkles, X } from 'lucide-react'
import { ApiError } from '../api/client'
import { analyzeItemPhoto } from '../api/items'
import {
  CLOTHING_STYLE_LABELS,
  ClothingSeason,
  ClothingStyle,
  type CategoryDto,
  type ColorDto,
} from '../api/types'
import { useCreateItem, useGarmentTypes } from '../hooks/useWardrobeQueries'
import { SeasonPicker } from './SeasonPicker'

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

type AutoFillField =
  | 'name'
  | 'categoryId'
  | 'garmentTypeId'
  | 'primaryColorId'
  | 'secondaryColorIds'
  | 'style'
  | 'seasons'

function AutoBadge() {
  return (
    <span className="ml-1.5 inline-flex items-center gap-0.5 rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700">
      <Sparkles className="h-2.5 w-2.5" />
      Авто
    </span>
  )
}

interface AddItemModalProps {
  categories: CategoryDto[]
  colors: ColorDto[]
  onClose: () => void
}

export function AddItemModal({ categories, colors, onClose }: AddItemModalProps) {
  const createItemMutation = useCreateItem()
  const { data: garmentTypes = [] } = useGarmentTypes()

  const [name, setName] = useState('')
  const [categoryId, setCategoryId] = useState<number>(categories[0]?.id ?? 0)
  const [garmentTypeId, setGarmentTypeId] = useState<number | null>(null)
  const [primaryColorId, setPrimaryColorId] = useState<number>(colors[0]?.id ?? 0)
  const [secondaryColorIds, setSecondaryColorIds] = useState<number[]>([])
  const [style, setStyle] = useState<ClothingStyle>(ClothingStyle.Casual)
  const [seasons, setSeasons] = useState<number>(ClothingSeason.All)
  const [notes, setNotes] = useState('')
  const [photo, setPhoto] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [validationError, setValidationError] = useState<string | null>(null)

  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [analyzeError, setAnalyzeError] = useState<string | null>(null)
  const [autoFilledFields, setAutoFilledFields] = useState<Set<AutoFillField>>(
    () => new Set(),
  )

  const touchedFieldsRef = useRef<Set<AutoFillField>>(new Set())
  const analyzeAbortRef = useRef<AbortController | null>(null)

  const categoryGarmentTypes = useMemo(
    () => garmentTypes.filter((g) => g.categoryId === categoryId),
    [garmentTypes, categoryId],
  )

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl)
      }
    }
  }, [previewUrl])

  useEffect(() => {
    return () => {
      analyzeAbortRef.current?.abort()
    }
  }, [])

  const markTouched = (field: AutoFillField) => {
    touchedFieldsRef.current.add(field)
    setAutoFilledFields((prev) => {
      if (!prev.has(field)) {
        return prev
      }
      const next = new Set(prev)
      next.delete(field)
      return next
    })
  }

  const runPhotoAnalysis = async (file: File) => {
    analyzeAbortRef.current?.abort()
    const controller = new AbortController()
    analyzeAbortRef.current = controller

    setIsAnalyzing(true)
    setAnalyzeError(null)

    try {
      const result = await analyzeItemPhoto(file, controller.signal)
      if (controller.signal.aborted) {
        return
      }

      const applied = new Set<AutoFillField>()
      const touched = touchedFieldsRef.current

      if (result.suggestedName && !touched.has('name')) {
        setName(result.suggestedName)
        applied.add('name')
      }

      if (result.categoryId && !touched.has('categoryId')) {
        setCategoryId(result.categoryId)
        applied.add('categoryId')

        if (result.garmentTypeId && !touched.has('garmentTypeId')) {
          setGarmentTypeId(result.garmentTypeId)
          applied.add('garmentTypeId')
        }
      } else if (
        result.garmentTypeId &&
        !touched.has('garmentTypeId') &&
        result.categoryId === categoryId
      ) {
        setGarmentTypeId(result.garmentTypeId)
        applied.add('garmentTypeId')
      }

      if (result.primaryColorId && !touched.has('primaryColorId')) {
        setPrimaryColorId(result.primaryColorId)
        applied.add('primaryColorId')
        if (!touched.has('secondaryColorIds')) {
          setSecondaryColorIds(result.secondaryColorIds.slice(0, 2))
          if (result.secondaryColorIds.length > 0) {
            applied.add('secondaryColorIds')
          }
        }
      }

      if (result.style && !touched.has('style')) {
        setStyle(result.style)
        applied.add('style')
      }

      if (result.seasons && !touched.has('seasons')) {
        setSeasons(result.seasons)
        applied.add('seasons')
      }

      setAutoFilledFields(applied)
    } catch (err) {
      if (controller.signal.aborted) {
        return
      }
      setAnalyzeError(
        err instanceof ApiError
          ? err.message
          : 'Не вдалося автоматично розпізнати фото. Ви можете заповнити поля вручну.',
      )
    } finally {
      if (!controller.signal.aborted) {
        setIsAnalyzing(false)
      }
    }
  }

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) {
      return
    }

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      setValidationError('Підтримуються лише фото у форматі JPG, PNG або WebP.')
      return
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setValidationError('Розмір фото не повинен перевищувати 10 МБ.')
      return
    }

    setValidationError(null)
    setPhoto(file)
    setPreviewUrl(URL.createObjectURL(file))
    void runPhotoAnalysis(file)
  }

  const handlePrimaryColorSelect = (id: number) => {
    markTouched('primaryColorId')
    setPrimaryColorId(id)
    setSecondaryColorIds((prev) => prev.filter((c) => c !== id))
  }

  const toggleSecondaryColor = (id: number) => {
    if (id === primaryColorId) {
      return
    }
    markTouched('secondaryColorIds')
    setSecondaryColorIds((prev) => {
      if (prev.includes(id)) {
        return prev.filter((c) => c !== id)
      }
      if (prev.length >= 2) {
        return prev
      }
      return [...prev, id]
    })
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setValidationError(null)

    if (!photo) {
      setValidationError('Будь ласка, додайте фото речі.')
      return
    }
    if (!categoryId || !primaryColorId) {
      setValidationError('Оберіть категорію та основний колір.')
      return
    }

    try {
      await createItemMutation.mutateAsync({
        name: name.trim(),
        categoryId,
        garmentTypeId,
        primaryColorId,
        secondaryColorIds,
        style,
        seasons,
        notes: notes.trim() || undefined,
        photo,
      })
      onClose()
    } catch (err) {
      setValidationError(
        err instanceof ApiError ? err.message : 'Не вдалося зберегти річ.',
      )
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-item-title"
    >
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h2 id="add-item-title" className="text-base font-bold text-slate-900">
            Додати річ
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрити"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {/* Photo upload */}
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Фото (JPG, PNG, WebP до 10 МБ) *
            </label>
            <label className="mt-1.5 flex cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 hover:border-slate-400">
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt="Попередній перегляд"
                  className="max-h-48 rounded-lg object-contain"
                />
              ) : (
                <div className="flex flex-col items-center py-4 text-slate-500">
                  <ImagePlus className="h-7 w-7 text-slate-400" />
                  <span className="mt-1.5 text-xs">Натисніть, щоб обрати фото</span>
                </div>
              )}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>

            {isAnalyzing && (
              <div className="mt-2 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Аналізуємо фото для автозаповнення...</span>
              </div>
            )}

            {!isAnalyzing && analyzeError && photo && (
              <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                <span>{analyzeError}</span>
                <button
                  type="button"
                  onClick={() => void runPhotoAnalysis(photo)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100"
                >
                  <RefreshCw className="h-3 w-3" />
                  Повторити
                </button>
              </div>
            )}
          </div>

          <div>
            <label htmlFor="item-name" className="block text-xs font-medium text-slate-700">
              Назва *
              {autoFilledFields.has('name') && <AutoBadge />}
            </label>
            <input
              id="item-name"
              type="text"
              required
              minLength={1}
              maxLength={100}
              value={name}
              onChange={(e) => {
                markTouched('name')
                setName(e.target.value)
              }}
              placeholder="Наприклад, Біла базова футболка"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="item-category" className="block text-xs font-medium text-slate-700">
                Категорія *
                {autoFilledFields.has('categoryId') && <AutoBadge />}
              </label>
              <select
                id="item-category"
                value={categoryId}
                onChange={(e) => {
                  markTouched('categoryId')
                  markTouched('garmentTypeId')
                  setCategoryId(Number(e.target.value))
                  setGarmentTypeId(null)
                }}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.nameUk}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="item-style" className="block text-xs font-medium text-slate-700">
                Стиль *
                {autoFilledFields.has('style') && <AutoBadge />}
              </label>
              <select
                id="item-style"
                value={style}
                onChange={(e) => {
                  markTouched('style')
                  setStyle(Number(e.target.value) as ClothingStyle)
                }}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              >
                {Object.entries(CLOTHING_STYLE_LABELS).map(([val, label]) => (
                  <option key={val} value={val}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {categoryGarmentTypes.length > 0 && (
            <div>
              <label
                htmlFor="item-garment-type"
                className="block text-xs font-medium text-slate-700"
              >
                Фасон (необов&apos;язково)
                {autoFilledFields.has('garmentTypeId') && <AutoBadge />}
              </label>
              <select
                id="item-garment-type"
                value={garmentTypeId ?? ''}
                onChange={(e) => {
                  markTouched('garmentTypeId')
                  setGarmentTypeId(
                    e.target.value === '' ? null : Number(e.target.value),
                  )
                }}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              >
                <option value="">Визначити автоматично</option>
                {categoryGarmentTypes.map((gt) => (
                  <option key={gt.id} value={gt.id}>
                    {gt.nameUk}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            {autoFilledFields.has('seasons') && (
              <div className="mb-1 flex items-center justify-end">
                <AutoBadge />
              </div>
            )}
            <SeasonPicker
              value={seasons}
              onChange={(next) => {
                markTouched('seasons')
                setSeasons(next)
              }}
            />
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-700">
              Основний колір *
              {autoFilledFields.has('primaryColorId') && <AutoBadge />}
            </span>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {colors.map((color) => {
                const selected = color.id === primaryColorId
                return (
                  <button
                    key={color.id}
                    type="button"
                    onClick={() => handlePrimaryColorSelect(color.id)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs transition ${
                      selected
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
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-700">
              Додаткові кольори (до 2)
              {autoFilledFields.has('secondaryColorIds') && <AutoBadge />}
            </span>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {colors
                .filter((color) => color.id !== primaryColorId)
                .map((color) => {
                  const selected = secondaryColorIds.includes(color.id)
                  const disabled = !selected && secondaryColorIds.length >= 2
                  return (
                    <button
                      key={color.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => toggleSecondaryColor(color.id)}
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs transition disabled:opacity-40 ${
                        selected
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
            </div>
          </div>

          {/* Notes */}
          <div>
            <label htmlFor="item-notes" className="block text-xs font-medium text-slate-700">
              Нотатка (необов'язково)
            </label>
            <textarea
              id="item-notes"
              rows={2}
              maxLength={1000}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Матеріал, бренд або сезон..."
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          {validationError && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              {validationError}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              Скасувати
            </button>
            <button
              type="submit"
              disabled={createItemMutation.isPending}
              className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {createItemMutation.isPending ? 'Зберігаємо...' : 'Зберегти річ'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
