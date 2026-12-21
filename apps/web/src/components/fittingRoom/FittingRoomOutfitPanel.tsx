import { useState } from 'react'
import { AlertTriangle, Layers, Sparkles, X } from 'lucide-react'
import { getItemThumbPath } from '../../api/items'
import type {
  CategoryDto,
  ItemDto,
  OutfitSummaryDto,
  VirtualTryOnResponse,
} from '../../api/types'
import { AuthImage } from '../AuthImage'

interface FittingRoomOutfitPanelProps {
  categories: CategoryDto[]
  wardrobeItems: ItemDto[]
  outfits: OutfitSummaryDto[]
  selectedOutfitId: string | null
  wornItems: ItemDto[]
  canRunTryOn: boolean
  isRunningTryOn: boolean
  tryOnResult: VirtualTryOnResponse | null
  tryOnError: string | null
  onSelectOutfit: (outfitId: string) => void
  onToggleItem: (item: ItemDto) => void
  onClearWorn: () => void
  onRunTryOn: () => void
}

export function FittingRoomOutfitPanel({
  categories,
  wardrobeItems,
  outfits,
  selectedOutfitId,
  wornItems,
  canRunTryOn,
  isRunningTryOn,
  tryOnResult,
  tryOnError,
  onSelectOutfit,
  onToggleItem,
  onClearWorn,
  onRunTryOn,
}: FittingRoomOutfitPanelProps) {
  const [activeCategoryId, setActiveCategoryId] = useState<number | null>(null)
  const [confirmTryOnOpen, setConfirmTryOnOpen] = useState(false)

  const wornIds = new Set(wornItems.map((item) => item.id))
  const filteredItems =
    activeCategoryId === null
      ? wardrobeItems
      : wardrobeItems.filter((item) => item.categoryId === activeCategoryId)

  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">
            Одяг на манекені ({wornItems.length})
          </h2>
          {wornItems.length > 0 && (
            <button
              type="button"
              onClick={onClearWorn}
              className="text-xs font-medium text-slate-500 hover:text-slate-900"
            >
              Зняти все
            </button>
          )}
        </div>

        {wornItems.length === 0 ? (
          <p className="mt-2 rounded-xl bg-slate-50 px-3 py-2.5 text-xs text-slate-500">
            Оберіть готовий образ або натисніть на речі нижче, щоб одягнути їх на
            3D-манекен.
          </p>
        ) : (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {wornItems.map((item) => (
              <span
                key={item.id}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 py-0.5 pl-1 pr-2 text-xs text-slate-700"
              >
                <AuthImage
                  src={getItemThumbPath(item.id)}
                  alt={item.name}
                  className="h-5 w-5 rounded-full object-cover"
                />
                <span className="max-w-[130px] truncate">{item.name}</span>
                <button
                  type="button"
                  onClick={() => onToggleItem(item)}
                  aria-label={`Зняти ${item.name}`}
                  className="text-slate-400 hover:text-slate-900"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="border-t border-slate-100 pt-3">
        <label
          htmlFor="fitting-room-outfit-select"
          className="flex items-center gap-1.5 text-xs font-medium text-slate-700"
        >
          <Layers className="h-3.5 w-3.5 text-slate-400" />
          Одягнути збережений образ
        </label>
        <select
          id="fitting-room-outfit-select"
          value={selectedOutfitId ?? ''}
          onChange={(e) => {
            if (e.target.value) {
              onSelectOutfit(e.target.value)
            }
          }}
          className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-400 focus:outline-none"
        >
          <option value="">Оберіть образ із «Моїх образів»...</option>
          {outfits.map((outfit) => (
            <option key={outfit.id} value={outfit.id}>
              {outfit.name} ({outfit.itemsCount} реч.)
            </option>
          ))}
        </select>
      </div>

      <div className="border-t border-slate-100 pt-3">
        <p className="text-xs font-medium text-slate-700">
          Окремі речі зі шафи
        </p>

        <div className="mt-2 flex gap-1 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setActiveCategoryId(null)}
            className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
              activeCategoryId === null
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Усі
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setActiveCategoryId(cat.id)}
              className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                activeCategoryId === cat.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {cat.nameUk}
            </button>
          ))}
        </div>

        <div className="mt-2 grid max-h-60 grid-cols-3 gap-2 overflow-y-auto pr-0.5 sm:grid-cols-4 lg:grid-cols-3">
          {filteredItems.map((item) => {
            const isWorn = wornIds.has(item.id)
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onToggleItem(item)}
                className={`group flex flex-col overflow-hidden rounded-xl border text-left transition ${
                  isWorn
                    ? 'border-slate-900 ring-2 ring-slate-900/15'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="relative aspect-square w-full bg-slate-100">
                  <AuthImage
                    src={getItemThumbPath(item.id)}
                    alt={item.name}
                    className="h-full w-full object-cover"
                  />
                  {isWorn && (
                    <span className="absolute right-1 top-1 rounded-full bg-slate-900 px-1.5 py-0.5 text-[10px] font-medium text-white">
                      Одягнено
                    </span>
                  )}
                </div>
                <span className="truncate px-1.5 py-1 text-[11px] font-medium text-slate-700">
                  {item.name}
                </span>
              </button>
            )
          })}
          {filteredItems.length === 0 && (
            <p className="col-span-full py-4 text-center text-xs text-slate-400">
              У цій категорії ще немає речей
            </p>
          )}
        </div>
      </div>

      <div className="border-t border-slate-100 pt-3">
        {!confirmTryOnOpen ? (
          <button
            type="button"
            disabled={!canRunTryOn || isRunningTryOn}
            onClick={() => setConfirmTryOnOpen(true)}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 transition hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5 text-amber-600" />
            Фотореалістична AI-примірка
          </button>
        ) : (
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div className="text-xs text-amber-950">
                <p className="font-semibold">Можлива затримка 15–30 секунд</p>
                <p className="mt-0.5 text-amber-800">
                  Фотореалістична генерація виконується на AI-сервері та потребує
                  часу. Запустити?
                </p>
              </div>
            </div>
            <div className="mt-2.5 flex items-center gap-2">
              <button
                type="button"
                disabled={isRunningTryOn}
                onClick={() => {
                  setConfirmTryOnOpen(false)
                  onRunTryOn()
                }}
                className="flex-1 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-700 disabled:opacity-50"
              >
                {isRunningTryOn ? 'Генерація...' : 'Запустити'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmTryOnOpen(false)}
                className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-50"
              >
                Скасувати
              </button>
            </div>
          </div>
        )}

        {tryOnError && (
          <p className="mt-2 rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs text-rose-700">
            {tryOnError}
          </p>
        )}

        {tryOnResult && (
          <div className="mt-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs text-slate-700">
            <p>{tryOnResult.message}</p>
            {tryOnResult.imageDataUrl && (
              <img
                src={tryOnResult.imageDataUrl}
                alt="Результат AI-примірки"
                className="mt-2 w-full rounded-lg object-cover"
              />
            )}
          </div>
        )}
      </div>
    </section>
  )
}
