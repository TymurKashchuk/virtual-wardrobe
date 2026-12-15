import { Archive, WashingMachine } from 'lucide-react'
import { getItemThumbPath } from '../api/items'
import { ItemAvailabilityStatus, type ItemDto } from '../api/types'
import { AuthImage } from './AuthImage'

interface ItemCardProps {
  item: ItemDto
  isUpdatingAvailability?: boolean
  onSelect?: (item: ItemDto) => void
  onToggleLaundry?: (item: ItemDto) => void
}

export function ItemCard({
  item,
  isUpdatingAvailability = false,
  onSelect,
  onToggleLaundry,
}: ItemCardProps) {
  const isInLaundry = item.availabilityStatus === ItemAvailabilityStatus.InLaundry
  const isArchived = item.availabilityStatus === ItemAvailabilityStatus.Archived

  return (
    <article
      className={`group relative flex flex-col overflow-hidden rounded-2xl border bg-white text-left shadow-xs transition hover:border-slate-300 hover:shadow-sm ${
        isInLaundry
          ? 'border-sky-200'
          : isArchived
            ? 'border-slate-200/80'
            : 'border-slate-200'
      }`}
    >
      <button
        type="button"
        onClick={() => onSelect?.(item)}
        className="flex flex-1 flex-col text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-900"
      >
        <div className="relative aspect-[3/4] w-full overflow-hidden bg-slate-100">
          <AuthImage
            src={getItemThumbPath(item.id)}
            alt={item.name}
            className={`h-full w-full object-cover transition duration-300 group-hover:scale-[1.02] ${
              isArchived
                ? 'opacity-55 grayscale-[40%]'
                : isInLaundry
                  ? 'opacity-75'
                  : ''
            }`}
          />

          {isInLaundry && (
            <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-sky-600/90 px-2 py-0.5 text-[10px] font-medium text-white shadow-xs backdrop-blur-xs">
              <WashingMachine className="h-3 w-3" />
              У пранні
            </span>
          )}

          {isArchived && (
            <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-slate-700/90 px-2 py-0.5 text-[10px] font-medium text-white shadow-xs backdrop-blur-xs">
              <Archive className="h-3 w-3" />
              Архів
            </span>
          )}
        </div>

        <div className="flex flex-1 flex-col justify-between p-3">
          <div>
            <p className="line-clamp-1 text-sm font-semibold text-slate-900">
              {item.name}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">{item.categoryNameUk}</p>
          </div>

          <div className="mt-2.5 flex items-center gap-1.5">
            {item.colors.slice(0, 3).map((color) => (
              <span
                key={color.colorId}
                title={`${color.nameUk}${color.isPrimary ? ' (основний)' : ''}`}
                className="h-3.5 w-3.5 rounded-full border border-slate-300"
                style={{ backgroundColor: color.hex }}
              />
            ))}
          </div>
        </div>
      </button>

      {onToggleLaundry && !isArchived && (
        <button
          type="button"
          disabled={isUpdatingAvailability}
          onClick={() => onToggleLaundry(item)}
          title={isInLaundry ? 'Повернути з прання' : 'Відправити в прання'}
          aria-label={isInLaundry ? 'Повернути з прання' : 'Відправити в прання'}
          className={`absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full shadow-xs transition disabled:opacity-50 ${
            isInLaundry
              ? 'bg-sky-600 text-white hover:bg-sky-700'
              : 'bg-white/90 text-slate-600 hover:bg-sky-50 hover:text-sky-700'
          }`}
        >
          <WashingMachine className="h-4 w-4" />
        </button>
      )}
    </article>
  )
}
