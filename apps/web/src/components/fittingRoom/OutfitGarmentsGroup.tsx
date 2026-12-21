import { useMemo } from 'react'
import type { ItemDto } from '../../api/types'
import { getItemPrimaryHex, resolveGarmentCode } from './garmentMeshHelpers'
import { LowerAndAccessoryGarment } from './LowerAndAccessoryGarments'
import {
  computeMannequinDimensions,
  type MannequinDimensions,
  type MannequinParams,
} from './mannequinProportions'
import { UpperAndOuterwearGarment } from './UpperAndOuterwearGarments'
import { useItemTexture } from './useItemTexture'

interface OutfitGarmentsGroupProps {
  params: MannequinParams
  items: ItemDto[]
}

interface GarmentItemMeshProps {
  item: ItemDto
  dims: MannequinDimensions
}

function GarmentItemMesh({ item, dims }: GarmentItemMeshProps) {
  const code = resolveGarmentCode(item)
  const color = getItemPrimaryHex(item)
  const texture = useItemTexture(item.id)

  if (!code) {
    return null
  }

  if (
    code === 'tshirt' ||
    code === 'sweater' ||
    code === 'hoodie' ||
    code === 'shirt' ||
    code === 'dress' ||
    code === 'jacket' ||
    code === 'coat'
  ) {
    return (
      <UpperAndOuterwearGarment
        code={code}
        dims={dims}
        color={color}
        texture={texture}
      />
    )
  }

  return (
    <LowerAndAccessoryGarment
      code={code}
      dims={dims}
      color={color}
      texture={texture}
    />
  )
}

export function OutfitGarmentsGroup({
  params,
  items,
}: OutfitGarmentsGroupProps) {
  const dims = useMemo(() => computeMannequinDimensions(params), [params])

  return (
    <group scale={[1, dims.heightScale, 1]}>
      {items.map((item) => (
        <GarmentItemMesh key={item.id} item={item} dims={dims} />
      ))}
    </group>
  )
}
