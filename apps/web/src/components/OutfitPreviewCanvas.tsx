import { Plus, X } from 'lucide-react'
import { getItemThumbPath } from '../api/items'
import {
  MAX_ACCESSORIES_PER_OUTFIT,
  type OutfitSlotCode,
  type OutfitSlotItem,
  type OutfitSlotsState,
} from '../utils/outfitBuilderSlots'
import { AuthImage } from './AuthImage'

interface OutfitPreviewCanvasProps {
  slots: OutfitSlotsState
  activeSlotCode: OutfitSlotCode | null
  onSelectSlot: (code: OutfitSlotCode) => void
  onRemoveItem: (itemId: string) => void
}

interface SlotCardProps {
  label: string
  slotCode: OutfitSlotCode
  item: OutfitSlotItem | null
  isActive: boolean
  aspectClassName: string
  badge?: string
  onSelectSlot: (code: OutfitSlotCode) => void
  onRemoveItem: (itemId: string) => void
}

function SlotCard({
  label,
  slotCode,
  item,
  isActive,
  aspectClassName,
  badge,
  onSelectSlot,
  onRemoveItem,
}: SlotCardProps) {
  if (!item) {
    return (
      <button
        type="button"
        onClick={() => onSelectSlot(slotCode)}
        className={`group flex w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed p-3 text-center transition ${aspectClassName} ${
          isActive
            ? 'border-slate-900 bg-slate-100/80 text-slate-900'
            : 'border-slate-300 bg-slate-50/70 text-slate-500 hover:border-slate-400 hover:bg-slate-100/60 hover:text-slate-700'
        }`}
      >
        <span
          className={`flex h-7 w-7 items-center justify-center rounded-full border transition ${
            isActive
              ? 'border-slate-900 bg-slate-900 text-white'
              : 'border-slate-300 bg-white text-slate-500 group-hover:border-slate-400'
          }`}
        >
          <Plus className="h-3.5 w-3.5" />
        </span>
        <span className="text-xs font-medium">{label}</span>
      </button>
    )
  }

  return (
    <div
      onClick={() => onSelectSlot(slotCode)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onSelectSlot(slotCode)
        }
      }}
      className={`group relative flex w-full cursor-pointer flex-col overflow-hidden rounded-xl border bg-white transition ${aspectClassName} ${
        isActive
          ? 'border-slate-900 ring-2 ring-slate-900/15'
          : 'border-slate-200 hover:border-slate-300'
      }`}
    >
      <div className="relative min-h-0 flex-1 overflow-hidden bg-slate-100">
        <AuthImage
          src={getItemThumbPath(item.id)}
          alt={item.name}
          className="h-full w-full object-cover"
        />

        {badge && (
          <span className="absolute left-1.5 top-1.5 rounded-md bg-slate-900/80 px-1.5 py-0.5 text-[10px] font-medium text-white backdrop-blur-xs">
            {badge}
          </span>
        )}

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onRemoveItem(item.id)
          }}
          aria-label={`Прибрати ${item.name}`}
          title="Прибрати зі слота"
          className="absolute right-1.5 top-1.5 rounded-full bg-white/90 p-1 text-slate-600 shadow-xs transition hover:bg-red-50 hover:text-red-600"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="border-t border-slate-100 bg-white px-2 py-1.5">
        <p className="truncate text-[11px] font-semibold text-slate-900">
          {item.name}
        </p>
        <p className="truncate text-[10px] text-slate-500">{label}</p>
      </div>
    </div>
  )
}

export function OutfitPreviewCanvas({
  slots,
  activeSlotCode,
  onSelectSlot,
  onRemoveItem,
}: OutfitPreviewCanvasProps) {
  const hasDress = slots.dress !== null
  const accessoryPlaceholdersCount = Math.max(
    0,
    MAX_ACCESSORIES_PER_OUTFIT - slots.accessories.length,
  )

  return (
    <section
      aria-label="Попередній перегляд образу"
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Попередній перегляд
          </h2>
          <p className="text-xs text-slate-500">
            Натисніть на слот, щоб обрати або замінити річ
          </p>
        </div>

        {!hasDress && (
          <button
            type="button"
            onClick={() => onSelectSlot('dress')}
            className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
              activeSlotCode === 'dress'
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-200 text-slate-600 hover:bg-slate-100'
            }`}
          >
            Обрати сукню
          </button>
        )}
      </div>

      <div className="grid grid-cols-[1fr_104px] gap-3 sm:grid-cols-[1fr_124px]">
        <div className="space-y-3">
          {hasDress ? (
            <div className="relative">
              <SlotCard
                label="Сукня"
                slotCode="dress"
                item={slots.dress}
                isActive={activeSlotCode === 'dress'}
                aspectClassName="h-64 sm:h-72"
                onSelectSlot={onSelectSlot}
                onRemoveItem={onRemoveItem}
              />

              <div className="absolute right-2.5 top-2.5 w-24 sm:w-28">
                <SlotCard
                  label="Верхній одяг"
                  slotCode="outerwear"
                  item={slots.outerwear}
                  isActive={activeSlotCode === 'outerwear'}
                  aspectClassName="h-28 sm:h-32 shadow-md"
                  badge={slots.outerwear ? 'Поверх' : undefined}
                  onSelectSlot={onSelectSlot}
                  onRemoveItem={onRemoveItem}
                />
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <SlotCard
                  label="Верх"
                  slotCode="top"
                  item={slots.top}
                  isActive={activeSlotCode === 'top'}
                  aspectClassName="h-40 sm:h-44"
                  onSelectSlot={onSelectSlot}
                  onRemoveItem={onRemoveItem}
                />
                <SlotCard
                  label="Верхній одяг"
                  slotCode="outerwear"
                  item={slots.outerwear}
                  isActive={activeSlotCode === 'outerwear'}
                  aspectClassName="h-40 sm:h-44"
                  badge={slots.outerwear && slots.top ? 'Поверх верху' : undefined}
                  onSelectSlot={onSelectSlot}
                  onRemoveItem={onRemoveItem}
                />
              </div>

              <SlotCard
                label="Низ"
                slotCode="bottom"
                item={slots.bottom}
                isActive={activeSlotCode === 'bottom'}
                aspectClassName="h-40 sm:h-44"
                onSelectSlot={onSelectSlot}
                onRemoveItem={onRemoveItem}
              />
            </>
          )}

          <SlotCard
            label="Взуття"
            slotCode="shoes"
            item={slots.shoes}
            isActive={activeSlotCode === 'shoes'}
            aspectClassName="h-32 sm:h-36"
            onSelectSlot={onSelectSlot}
            onRemoveItem={onRemoveItem}
          />
        </div>

        <div className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between px-0.5">
            <span className="text-[11px] font-medium text-slate-600">
              Аксесуари
            </span>
            <span className="text-[11px] text-slate-400">
              {slots.accessories.length}/{MAX_ACCESSORIES_PER_OUTFIT}
            </span>
          </div>

          {slots.accessories.map((accessory) => (
            <SlotCard
              key={accessory.id}
              label="Аксесуар"
              slotCode="accessories"
              item={accessory}
              isActive={activeSlotCode === 'accessories'}
              aspectClassName="h-28 sm:h-32"
              onSelectSlot={onSelectSlot}
              onRemoveItem={onRemoveItem}
            />
          ))}

          {Array.from({ length: accessoryPlaceholdersCount }).map((_, idx) => (
            <SlotCard
              key={`accessory-empty-${idx}`}
              label="Аксесуар"
              slotCode="accessories"
              item={null}
              isActive={activeSlotCode === 'accessories'}
              aspectClassName="h-28 sm:h-32"
              onSelectSlot={onSelectSlot}
              onRemoveItem={onRemoveItem}
            />
          ))}
        </div>
      </div>
    </section>
  )
}
