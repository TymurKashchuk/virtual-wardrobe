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

export function getItemPrimaryHex(item: ItemDto): string {
  const primary = item.colors.find((c) => c.isPrimary) ?? item.colors[0]
  return primary?.hex ?? '#64748b'
}
