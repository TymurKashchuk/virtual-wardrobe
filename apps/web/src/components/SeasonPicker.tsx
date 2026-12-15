import { ClothingSeason } from '../api/types'
import {
  hasSeason,
  SEASON_OPTIONS,
  toggleSeasonBit,
} from '../utils/seasons'

interface SeasonPickerProps {
  value: number
  onChange: (nextMask: number) => void
  allowEmpty?: boolean
  label?: string
}

export function SeasonPicker({
  value,
  onChange,
  allowEmpty = false,
  label = 'Сезонність *',
}: SeasonPickerProps) {
  const isAllSeasons = (value & ClothingSeason.All) === ClothingSeason.All

  return (
    <div>
      {label && (
        <span className="block text-xs font-medium text-slate-700">{label}</span>
      )}
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => onChange(ClothingSeason.All)}
          className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
            isAllSeasons
              ? 'bg-slate-900 text-white'
              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
          }`}
        >
          Усесезон
        </button>

        {SEASON_OPTIONS.map((season) => {
          const active = hasSeason(value, season.bit)
          return (
            <button
              key={season.bit}
              type="button"
              onClick={() =>
                onChange(toggleSeasonBit(value, season.bit, allowEmpty))
              }
              className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
                active && !isAllSeasons
                  ? 'bg-slate-900 text-white'
                  : active
                    ? 'border border-slate-300 bg-slate-100 text-slate-800 hover:bg-slate-200'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
              }`}
            >
              {season.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}
