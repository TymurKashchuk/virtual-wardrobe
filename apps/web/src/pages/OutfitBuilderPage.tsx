import { useState, type FormEvent } from 'react'
import { ArrowLeft, Check, RotateCcw, Shirt } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ApiError } from '../api/client'
import {
  CLOTHING_STYLE_LABELS,
  OutfitSource,
  type CategoryDto,
  type ClothingStyle,
  type ColorDto,
  type ItemDto,
  type OutfitDto,
} from '../api/types'
import { AppHeader } from '../components/AppHeader'
import { OutfitItemPicker } from '../components/OutfitItemPicker'
import { OutfitPreviewCanvas } from '../components/OutfitPreviewCanvas'
import {
  useCreateOutfit,
  useOutfit,
  useUpdateOutfit,
} from '../hooks/useOutfitsQueries'
import { useCategories, useColors } from '../hooks/useWardrobeQueries'
import {
  createEmptySlots,
  getFilledSlotCount,
  getOrderedSlotItemIds,
  getTotalSelectedItemsCount,
  MIN_FILLED_SLOTS_FOR_OUTFIT,
  removeItemFromSlots,
  slotsFromOutfitItems,
  toggleItemInSlots,
  toSlotItemFromWardrobeItem,
  type OutfitSlotCode,
  type OutfitSlotsState,
} from '../utils/outfitBuilderSlots'

const MAX_OUTFIT_NAME_LENGTH = 80
const MAX_OUTFIT_NOTES_LENGTH = 500

interface OutfitBuilderWorkspaceProps {
  initialOutfit?: OutfitDto
  categories: CategoryDto[]
  colors: ColorDto[]
}

function OutfitBuilderWorkspace({
  initialOutfit,
  categories,
  colors,
}: OutfitBuilderWorkspaceProps) {
  const navigate = useNavigate()
  const isEditMode = Boolean(initialOutfit)

  const createOutfitMutation = useCreateOutfit()
  const updateOutfitMutation = useUpdateOutfit()

  const [slots, setSlots] = useState<OutfitSlotsState>(() =>
    initialOutfit ? slotsFromOutfitItems(initialOutfit.items) : createEmptySlots(),
  )
  const [activeCategoryCode, setActiveCategoryCode] = useState<OutfitSlotCode>(
    () => (initialOutfit?.items.some((item) => item.categoryCode === 'dress') ? 'dress' : 'top'),
  )
  const [isMobilePickerOpen, setIsMobilePickerOpen] = useState(false)

  const [name, setName] = useState(() => initialOutfit?.name ?? '')
  const [style, setStyle] = useState<ClothingStyle | ''>(
    () => initialOutfit?.style ?? '',
  )
  const [notes, setNotes] = useState(() => initialOutfit?.notes ?? '')
  const [submitError, setSubmitError] = useState<string | null>(null)

  const filledSlotCount = getFilledSlotCount(slots)
  const totalSelectedCount = getTotalSelectedItemsCount(slots)
  const canSave =
    name.trim().length > 0 && filledSlotCount >= MIN_FILLED_SLOTS_FOR_OUTFIT
  const isSaving =
    createOutfitMutation.isPending || updateOutfitMutation.isPending

  const handleSelectSlot = (code: OutfitSlotCode) => {
    setActiveCategoryCode(code)
    setIsMobilePickerOpen(true)
  }

  const handleToggleItem = (item: ItemDto) => {
    setSubmitError(null)
    setSlots((prev) => toggleItemInSlots(prev, toSlotItemFromWardrobeItem(item)))
  }

  const handleRemoveItem = (itemId: string) => {
    setSubmitError(null)
    setSlots((prev) => removeItemFromSlots(prev, itemId))
  }

  const handleClearSlots = () => {
    setSubmitError(null)
    setSlots(createEmptySlots())
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setSubmitError(null)

    const trimmedName = name.trim()
    if (!trimmedName) {
      setSubmitError('Введіть назву образу.')
      return
    }
    if (trimmedName.length > MAX_OUTFIT_NAME_LENGTH) {
      setSubmitError(`Назва не може перевищувати ${MAX_OUTFIT_NAME_LENGTH} символів.`)
      return
    }
    if (filledSlotCount < MIN_FILLED_SLOTS_FOR_OUTFIT) {
      setSubmitError(
        `Оберіть щонайменше ${MIN_FILLED_SLOTS_FOR_OUTFIT} речі з різних слотів.`,
      )
      return
    }

    const itemIds = getOrderedSlotItemIds(slots)

    try {
      if (initialOutfit) {
        await updateOutfitMutation.mutateAsync({
          id: initialOutfit.id,
          payload: {
            name: trimmedName,
            itemIds,
            style: style === '' ? null : style,
            notes: notes.trim() || null,
          },
        })
      } else {
        await createOutfitMutation.mutateAsync({
          name: trimmedName,
          itemIds,
          style: style === '' ? null : style,
          notes: notes.trim() || null,
          source: OutfitSource.Manual,
        })
      }
      navigate('/outfits')
    } catch (err) {
      setSubmitError(
        err instanceof ApiError
          ? err.message
          : 'Не вдалося зберегти образ. Спробуйте ще раз.',
      )
    }
  }

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">
            {isEditMode ? 'Редагування образу' : 'Конструктор образу'}
          </h1>
          <p className="text-xs text-slate-500">
            Обрано речей: {totalSelectedCount} · Заповнено слотів:{' '}
            {filledSlotCount} (мінімум {MIN_FILLED_SLOTS_FOR_OUTFIT})
          </p>
        </div>

        {totalSelectedCount > 0 && (
          <button
            type="button"
            onClick={handleClearSlots}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Очистити слоти
          </button>
        )}
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_390px]">
        <div className="space-y-4">
          <OutfitPreviewCanvas
            slots={slots}
            activeSlotCode={activeCategoryCode}
            onSelectSlot={handleSelectSlot}
            onRemoveItem={handleRemoveItem}
          />

          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
          >
            <div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor="builder-outfit-name"
                  className="text-xs font-medium text-slate-700"
                >
                  Назва образу *
                </label>
                <span className="text-[11px] text-slate-400">
                  {name.trim().length}/{MAX_OUTFIT_NAME_LENGTH}
                </span>
              </div>
              <input
                id="builder-outfit-name"
                type="text"
                required
                maxLength={MAX_OUTFIT_NAME_LENGTH}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Наприклад: На навчання"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="builder-outfit-style"
                className="block text-xs font-medium text-slate-700"
              >
                Стиль (необов&apos;язково)
              </label>
              <select
                id="builder-outfit-style"
                value={style}
                onChange={(e) =>
                  setStyle(
                    e.target.value === ''
                      ? ''
                      : (Number(e.target.value) as ClothingStyle),
                  )
                }
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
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
                htmlFor="builder-outfit-notes"
                className="block text-xs font-medium text-slate-700"
              >
                Нотатка (необов&apos;язково)
              </label>
              <textarea
                id="builder-outfit-notes"
                rows={2}
                maxLength={MAX_OUTFIT_NOTES_LENGTH}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Наприклад: Для прохолодної погоди"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
              />
            </div>

            {filledSlotCount < MIN_FILLED_SLOTS_FOR_OUTFIT && (
              <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                Для збереження образу оберіть щонайменше{' '}
                {MIN_FILLED_SLOTS_FOR_OUTFIT} речі з різних слотів.
              </p>
            )}

            {submitError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {submitError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <Link
                to="/outfits"
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Скасувати
              </Link>
              <button
                type="submit"
                disabled={!canSave || isSaving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Check className="h-3.5 w-3.5" />
                {isSaving
                  ? 'Збереження...'
                  : isEditMode
                    ? 'Зберегти зміни'
                    : 'Зберегти образ'}
              </button>
            </div>
          </form>
        </div>

        <aside className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs lg:sticky lg:top-20 lg:flex lg:h-[calc(100vh-6.5rem)] lg:flex-col">
          <OutfitItemPicker
            categories={categories}
            colors={colors}
            activeCategoryCode={activeCategoryCode}
            onChangeCategoryCode={setActiveCategoryCode}
            slots={slots}
            onToggleItem={handleToggleItem}
          />
        </aside>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur lg:hidden">
        <button
          type="button"
          onClick={() => setIsMobilePickerOpen(true)}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-xs hover:bg-slate-800"
        >
          <Shirt className="h-4 w-4" />
          Обрати речі зі шафи ({totalSelectedCount})
        </button>
      </div>

      {isMobilePickerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-slate-900/50 backdrop-blur-xs lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Вибір речей зі шафи"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setIsMobilePickerOpen(false)
            }
          }}
        >
          <div className="flex h-[82vh] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-xl">
            <OutfitItemPicker
              categories={categories}
              colors={colors}
              activeCategoryCode={activeCategoryCode}
              onChangeCategoryCode={setActiveCategoryCode}
              slots={slots}
              onToggleItem={handleToggleItem}
              onCloseMobile={() => setIsMobilePickerOpen(false)}
            />
          </div>
        </div>
      )}
    </>
  )
}

export function OutfitBuilderPage() {
  const { id } = useParams<{ id: string }>()
  const isEditMode = Boolean(id)

  const { data: categories = [] } = useCategories()
  const { data: colors = [] } = useColors()
  const {
    data: existingOutfit,
    isLoading: isOutfitLoading,
    isError: isOutfitError,
  } = useOutfit(id)

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <AppHeader
        actions={
          <Link
            to="/outfits"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">До образів</span>
          </Link>
        }
      />

      <main className="mx-auto max-w-5xl px-4 py-5 pb-24 lg:pb-8">
        {isEditMode && isOutfitLoading ? (
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_390px]">
            <div className="h-[520px] animate-pulse rounded-2xl bg-slate-200" />
            <div className="hidden h-[520px] animate-pulse rounded-2xl bg-slate-200 lg:block" />
          </div>
        ) : isEditMode && (isOutfitError || !existingOutfit) ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center">
            <p className="text-sm font-medium text-red-700">
              Не вдалося завантажити образ для редагування.
            </p>
            <Link
              to="/outfits"
              className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
            >
              Повернутися до образів
            </Link>
          </div>
        ) : (
          <OutfitBuilderWorkspace
            key={existingOutfit?.id ?? 'new'}
            initialOutfit={existingOutfit}
            categories={categories}
            colors={colors}
          />
        )}
      </main>
    </div>
  )
}
