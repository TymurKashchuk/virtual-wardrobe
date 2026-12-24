import type { ItemDto } from '../../api/types'

export type GarmentCode =
  | 'tshirt'
  | 'sweater'
  | 'hoodie'
  | 'shirt'
  | 'pants'
  | 'shorts'
  | 'skirt'
  | 'dress'
  | 'jacket'
  | 'coat'
  | 'sneakers'
  | 'shoes'
  | 'headwear'
  | 'eyewear'
  | 'bag'

const KNOWN_CODES: ReadonlySet<string> = new Set<GarmentCode>([
  'tshirt',
  'sweater',
  'hoodie',
  'shirt',
  'pants',
  'shorts',
  'skirt',
  'dress',
  'jacket',
  'coat',
  'sneakers',
  'shoes',
  'headwear',
  'eyewear',
  'bag',
])

const CATEGORY_FALLBACK: Record<string, GarmentCode | null> = {
  top: 'tshirt',
  bottom: 'pants',
  dress: 'dress',
  outerwear: 'jacket',
  shoes: 'sneakers',
  accessories: null,
}

export function resolveGarmentCode(item: ItemDto): GarmentCode | null {
  const code = item.garmentTypeCode?.toLowerCase()
  if (code && KNOWN_CODES.has(code)) {
    return code as GarmentCode
  }
  const fallback = CATEGORY_FALLBACK[item.categoryCode.toLowerCase()]
  return fallback === undefined ? 'tshirt' : fallback
}

export function liftDarkHex(hex: string): string {
  const cleaned = hex.replace('#', '').trim()
  if (cleaned.length !== 6) {
    return hex
  }
  const r = parseInt(cleaned.slice(0, 2), 16)
  const g = parseInt(cleaned.slice(2, 4), 16)
  const b = parseInt(cleaned.slice(4, 6), 16)
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
    return hex
  }
  const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b
  if (luma >= 32) {
    return hex
  }
  const boost = (32 - luma) * 0.72
  const nr = Math.min(255, Math.round(r + boost))
  const ng = Math.min(255, Math.round(g + boost))
  const nb = Math.min(255, Math.round(b + boost * 1.06))
  return `#${[nr, ng, nb].map((v) => v.toString(16).padStart(2, '0')).join('')}`
}

export function getItemPrimaryHex(item: ItemDto): string {
  const primary = item.colors.find((c) => c.isPrimary) ?? item.colors[0]
  return liftDarkHex(primary?.hex ?? '#64748b')
}
