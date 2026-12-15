import { ClothingSeason } from '../api/types'

export interface SeasonOption {
  bit: number
  label: string
}

export const SEASON_OPTIONS: readonly SeasonOption[] = [
  { bit: ClothingSeason.Winter, label: 'Зима' },
  { bit: ClothingSeason.Spring, label: 'Весна' },
  { bit: ClothingSeason.Summer, label: 'Літо' },
  { bit: ClothingSeason.Autumn, label: 'Осінь' },
]

export function hasSeason(mask: number, bit: number): boolean {
  return (mask & bit) !== 0
}

export function toggleSeasonBit(
  mask: number,
  bit: number,
  allowEmpty = false,
): number {
  const next = (mask & bit) !== 0 ? mask & ~bit : mask | bit
  if (!allowEmpty && next === 0) {
    return mask
  }
  return next
}

export function formatSeasonsLabel(mask: number): string {
  if ((mask & ClothingSeason.All) === ClothingSeason.All) {
    return 'Усесезон'
  }
  const labels = SEASON_OPTIONS.filter((s) => (mask & s.bit) !== 0).map(
    (s) => s.label,
  )
  return labels.length > 0 ? labels.join(', ') : 'Усесезон'
}

export function formatCityDisplayName(
  name: string,
  admin1?: string | null,
  country?: string,
): string {
  return [name, admin1, country]
    .filter((part): part is string => Boolean(part && part.trim()))
    .join(', ')
}
