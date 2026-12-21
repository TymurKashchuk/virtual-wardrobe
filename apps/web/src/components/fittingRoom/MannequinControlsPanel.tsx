import { Check, Plus, RotateCcw, Save, Star, Trash2 } from 'lucide-react'
import {
  MANNEQUIN_APPEARANCE_LABELS,
  MANNEQUIN_BODY_TYPE_LABELS,
  MannequinAppearance,
  MannequinBodyType,
  type MannequinDto,
} from '../../api/types'
import type { MannequinParams } from './mannequinProportions'

export interface MannequinDraft extends MannequinParams {
  name: string
}

interface MannequinControlsPanelProps {
  mannequins: MannequinDto[]
  maxPerUser: number
  selectedId: string | null
  draft: MannequinDraft
  isDirty: boolean
  isSaving: boolean
  isDeleting: boolean
  isSettingDefault: boolean
  errorMessage: string | null
  onSelect: (mannequin: MannequinDto) => void
  onStartNew: () => void
  onChangeDraft: (patch: Partial<MannequinDraft>) => void
  onSave: () => void
  onSetDefault: (id: string) => void
  onDelete: (id: string) => void
}

const SLIDERS: {
  key: keyof Pick<
    MannequinDraft,
    'height' | 'weight' | 'shoulders' | 'waist' | 'hips'
  >
  label: string
  min: number
  max: number
  unit: string
}[] = [
  { key: 'height', label: 'Зріст', min: 140, max: 210, unit: ' см' },
  { key: 'weight', label: 'Комплекція', min: 0, max: 100, unit: '%' },
  { key: 'shoulders', label: 'Плечі', min: 0, max: 100, unit: '%' },
  { key: 'waist', label: 'Талія', min: 0, max: 100, unit: '%' },
  { key: 'hips', label: 'Стегна', min: 0, max: 100, unit: '%' },
]

export function MannequinControlsPanel({
  mannequins,
  maxPerUser,
  selectedId,
  draft,
  isDirty,
  isSaving,
  isDeleting,
  isSettingDefault,
  errorMessage,
  onSelect,
  onStartNew,
  onChangeDraft,
  onSave,
  onSetDefault,
  onDelete,
}: MannequinControlsPanelProps) {
  const selected = mannequins.find((m) => m.id === selectedId) ?? null
  const canCreateMore = mannequins.length < maxPerUser

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Манекени</h2>
          <p className="text-xs text-slate-500">
            Збережено {mannequins.length} з {maxPerUser}
          </p>
        </div>

        <button
          type="button"
          onClick={onStartNew}
          disabled={!canCreateMore}
          title={
            canCreateMore
              ? 'Створити новий манекен'
              : `Досягнуто ліміт (${maxPerUser})`
          }
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" />
          Новий
        </button>
      </div>

      {mannequins.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {mannequins.map((m) => {
            const active = m.id === selectedId
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onSelect(m)}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {m.isDefault && (
                  <Star
                    className={`h-3 w-3 ${
                      active ? 'fill-amber-400 text-amber-400' : 'fill-amber-500 text-amber-500'
                    }`}
                  />
                )}
                {m.name}
              </button>
            )
          })}
        </div>
      )}

      <div className="mt-4 space-y-3 border-t border-slate-100 pt-3">
        <div>
          <label
            htmlFor="mannequin-name"
            className="block text-xs font-medium text-slate-700"
          >
            Назва манекена
          </label>
          <input
            id="mannequin-name"
            type="text"
            maxLength={60}
            value={draft.name}
            onChange={(e) => onChangeDraft({ name: e.target.value })}
            placeholder="Наприклад, Мій базовий"
            className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-400 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <span className="block text-xs font-medium text-slate-700">
              Статура
            </span>
            <div className="mt-1 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-0.5">
              {(
                [MannequinBodyType.Female, MannequinBodyType.Male] as const
              ).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => onChangeDraft({ bodyType: type })}
                  className={`rounded-md py-1 text-xs font-medium transition ${
                    draft.bodyType === type
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {MANNEQUIN_BODY_TYPE_LABELS[type]}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-700">
              Колір манекена
            </span>
            <div className="mt-1 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-0.5">
              {(
                [MannequinAppearance.Light, MannequinAppearance.Dark] as const
              ).map((appearance) => (
                <button
                  key={appearance}
                  type="button"
                  onClick={() => onChangeDraft({ appearance })}
                  className={`inline-flex items-center justify-center gap-1 rounded-md py-1 text-xs font-medium transition ${
                    draft.appearance === appearance
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span
                    className={`h-2.5 w-2.5 rounded-full border border-slate-300 ${
                      appearance === MannequinAppearance.Dark
                        ? 'bg-slate-900'
                        : 'bg-white'
                    }`}
                  />
                  {MANNEQUIN_APPEARANCE_LABELS[appearance]}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-2.5 pt-1">
          {SLIDERS.map(({ key, label, min, max, unit }) => (
            <div key={key}>
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700">{label}</span>
                <span className="tabular-nums text-slate-500">
                  {Math.round(draft[key])}
                  {unit}
                </span>
              </div>
              <input
                type="range"
                min={min}
                max={max}
                step={1}
                value={draft[key]}
                onChange={(e) =>
                  onChangeDraft({ [key]: Number(e.target.value) })
                }
                className="mt-1 h-1.5 w-full cursor-pointer accent-slate-900"
              />
            </div>
          ))}
        </div>

        {errorMessage && (
          <p className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs text-rose-700">
            {errorMessage}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={onSave}
            disabled={isSaving || !draft.name.trim() || (!isDirty && Boolean(selected))}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSaving ? (
              'Збереження...'
            ) : selected ? (
              <>
                <Save className="h-3.5 w-3.5" />
                Зберегти зміни
              </>
            ) : (
              <>
                <Check className="h-3.5 w-3.5" />
                Створити манекен
              </>
            )}
          </button>

          <button
            type="button"
            title="Скинути пропорції"
            onClick={() =>
              onChangeDraft({
                height: 175,
                weight: 50,
                shoulders: 50,
                waist: 50,
                hips: 50,
              })
            }
            className="inline-flex items-center justify-center rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>

          {selected && !selected.isDefault && (
            <button
              type="button"
              disabled={isSettingDefault}
              onClick={() => onSetDefault(selected.id)}
              title="Зробити активним за замовчуванням"
              className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-100 disabled:opacity-50"
            >
              <Star className="h-3.5 w-3.5" />
              Основний
            </button>
          )}

          {selected && (
            <button
              type="button"
              disabled={isDeleting}
              onClick={() => onDelete(selected.id)}
              title="Видалити манекен"
              className="inline-flex items-center justify-center rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </section>
  )
}
