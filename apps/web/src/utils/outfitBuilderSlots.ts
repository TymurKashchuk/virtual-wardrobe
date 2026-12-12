import type { ItemDto, OutfitItemDto } from '../api/types'

export type OutfitSlotCode =
  | 'outerwear'
  | 'dress'
  | 'top'
  | 'bottom'
  | 'shoes'
  | 'accessories'

export const MAX_ACCESSORIES_PER_OUTFIT = 3
export const MIN_FILLED_SLOTS_FOR_OUTFIT = 2

export interface OutfitSlotItem {
  id: string
  name: string
  categoryId: number
  categoryCode: string
  categoryNameUk: string
}

export interface OutfitSlotsState {
  outerwear: OutfitSlotItem | null
  dress: OutfitSlotItem | null
  top: OutfitSlotItem | null
  bottom: OutfitSlotItem | null
  shoes: OutfitSlotItem | null
  accessories: OutfitSlotItem[]
}

export function isOutfitSlotCode(code: string): code is OutfitSlotCode {
  return (
    code === 'outerwear' ||
    code === 'dress' ||
    code === 'top' ||
    code === 'bottom' ||
    code === 'shoes' ||
    code === 'accessories'
  )
}

export function createEmptySlots(): OutfitSlotsState {
  return {
    outerwear: null,
    dress: null,
    top: null,
    bottom: null,
    shoes: null,
    accessories: [],
  }
}

export function toSlotItemFromWardrobeItem(item: ItemDto): OutfitSlotItem {
  return {
    id: item.id,
    name: item.name,
    categoryId: item.categoryId,
    categoryCode: item.categoryCode,
    categoryNameUk: item.categoryNameUk,
  }
}

export function slotsFromOutfitItems(items: OutfitItemDto[]): OutfitSlotsState {
  const slots = createEmptySlots()
  const sorted = [...items].sort((a, b) => a.position - b.position)

  for (const item of sorted) {
    if (!isOutfitSlotCode(item.categoryCode)) {
      continue
    }

    const slotItem: OutfitSlotItem = {
      id: item.itemId,
      name: item.name,
      categoryId: item.categoryId,
      categoryCode: item.categoryCode,
      categoryNameUk: item.categoryNameUk,
    }

    if (item.categoryCode === 'accessories') {
      if (slots.accessories.length < MAX_ACCESSORIES_PER_OUTFIT) {
        slots.accessories.push(slotItem)
      }
    } else if (item.categoryCode === 'dress') {
      slots.dress = slotItem
      slots.top = null
      slots.bottom = null
    } else if (item.categoryCode === 'top' || item.categoryCode === 'bottom') {
      slots.dress = null
      slots[item.categoryCode] = slotItem
    } else {
      slots[item.categoryCode] = slotItem
    }
  }

  return slots
}

export function toggleItemInSlots(
  slots: OutfitSlotsState,
  item: OutfitSlotItem,
): OutfitSlotsState {
  if (!isOutfitSlotCode(item.categoryCode)) {
    return slots
  }

  if (item.categoryCode === 'accessories') {
    const exists = slots.accessories.some((acc) => acc.id === item.id)
    if (exists) {
      return {
        ...slots,
        accessories: slots.accessories.filter((acc) => acc.id !== item.id),
      }
    }
    if (slots.accessories.length >= MAX_ACCESSORIES_PER_OUTFIT) {
      return slots
    }
    return {
      ...slots,
      accessories: [...slots.accessories, item],
    }
  }

  const current = slots[item.categoryCode]
  if (current?.id === item.id) {
    return {
      ...slots,
      [item.categoryCode]: null,
    }
  }

  if (item.categoryCode === 'dress') {
    return {
      ...slots,
      dress: item,
      top: null,
      bottom: null,
    }
  }

  if (item.categoryCode === 'top' || item.categoryCode === 'bottom') {
    return {
      ...slots,
      dress: null,
      [item.categoryCode]: item,
    }
  }

  return {
    ...slots,
    [item.categoryCode]: item,
  }
}

export function removeItemFromSlots(
  slots: OutfitSlotsState,
  itemId: string,
): OutfitSlotsState {
  return {
    outerwear: slots.outerwear?.id === itemId ? null : slots.outerwear,
    dress: slots.dress?.id === itemId ? null : slots.dress,
    top: slots.top?.id === itemId ? null : slots.top,
    bottom: slots.bottom?.id === itemId ? null : slots.bottom,
    shoes: slots.shoes?.id === itemId ? null : slots.shoes,
    accessories: slots.accessories.filter((acc) => acc.id !== itemId),
  }
}

export function getOrderedSlotItemIds(slots: OutfitSlotsState): string[] {
  const ids: string[] = []
  if (slots.outerwear) ids.push(slots.outerwear.id)
  if (slots.dress) ids.push(slots.dress.id)
  if (slots.top) ids.push(slots.top.id)
  if (slots.bottom) ids.push(slots.bottom.id)
  if (slots.shoes) ids.push(slots.shoes.id)
  for (const acc of slots.accessories) {
    ids.push(acc.id)
  }
  return ids
}

export function getSelectedItemIds(slots: OutfitSlotsState): Set<string> {
  return new Set(getOrderedSlotItemIds(slots))
}

export function getFilledSlotCount(slots: OutfitSlotsState): number {
  let count = 0
  if (slots.outerwear) count += 1
  if (slots.dress) count += 1
  if (slots.top) count += 1
  if (slots.bottom) count += 1
  if (slots.shoes) count += 1
  if (slots.accessories.length > 0) count += 1
  return count
}

export function getTotalSelectedItemsCount(slots: OutfitSlotsState): number {
  return getOrderedSlotItemIds(slots).length
}

export function getSlotItemCount(slots: OutfitSlotsState, code: string): number {
  if (!isOutfitSlotCode(code)) {
    return 0
  }
  if (code === 'accessories') {
    return slots.accessories.length
  }
  return slots[code] ? 1 : 0
}
