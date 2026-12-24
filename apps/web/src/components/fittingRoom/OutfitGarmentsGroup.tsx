import { Suspense, useEffect, useLayoutEffect, useMemo } from 'react'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import type { ItemDto } from '../../api/types'
import {
  getItemPrimaryHex,
  resolveGarmentCode,
  type GarmentCode,
} from './garmentMeshHelpers'
import {
  applyMorphWeightsToObject,
  computeHeightScale,
  computeMorphWeights,
  FRONT_PRINT_GARMENT_CODES,
  getGarmentGlbUrl,
  type MannequinParams,
} from './mannequinMorphs'
import { useItemTexture } from './useItemTexture'

interface OutfitGarmentsGroupProps {
  params: MannequinParams
  items: ItemDto[]
}

interface GarmentGlbMeshProps {
  item: ItemDto
  code: GarmentCode
  weights: number[]
}

function GarmentGlbMesh({ item, code, weights }: GarmentGlbMeshProps) {
  const url = getGarmentGlbUrl(code)
  const { scene } = useGLTF(url)
  const clonedScene = useMemo(() => scene.clone(true), [scene])

  const fallbackColor = getItemPrimaryHex(item)
  const isFootwear = code === 'sneakers' || code === 'shoes'
  const isEyewear = code === 'eyewear'
  const usesFrontPrint = FRONT_PRINT_GARMENT_CODES.has(code)
  const usesFabricWeave =
    code === 'pants' || code === 'shorts' || code === 'skirt'

  const { frontPrintTexture, fabricTexture, baseColor } = useItemTexture(
    item.id,
    fallbackColor,
    isFootwear,
  )
  const resolvedColor = baseColor ?? fallbackColor

  const material = useMemo(() => {
    if (usesFrontPrint && frontPrintTexture) {
      return new THREE.MeshStandardMaterial({
        map: frontPrintTexture,
        color: '#ffffff',
        roughness: 0.86,
        metalness: 0.02,
        side: THREE.DoubleSide,
      })
    }

    if (usesFabricWeave && fabricTexture) {
      return new THREE.MeshStandardMaterial({
        map: fabricTexture,
        color: '#ffffff',
        roughness: 0.88,
        metalness: 0.02,
        side: THREE.DoubleSide,
      })
    }

    return new THREE.MeshStandardMaterial({
      color: resolvedColor,
      roughness: isEyewear ? 0.25 : isFootwear ? 0.56 : 0.78,
      metalness: isEyewear ? 0.35 : isFootwear ? 0.06 : 0.03,
      side: THREE.DoubleSide,
    })
  }, [
    usesFrontPrint,
    usesFabricWeave,
    isFootwear,
    isEyewear,
    frontPrintTexture,
    fabricTexture,
    resolvedColor,
  ])

  useEffect(() => {
    return () => {
      material.dispose()
    }
  }, [material])

  useLayoutEffect(() => {
    clonedScene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.material = material
      }
    })
    applyMorphWeightsToObject(clonedScene, weights)
  }, [clonedScene, material, weights])

  return <primitive object={clonedScene} />
}

export function OutfitGarmentsGroup({
  params,
  items,
}: OutfitGarmentsGroupProps) {
  const weights = useMemo(() => computeMorphWeights(params), [params])
  const scale = useMemo(() => computeHeightScale(params), [params])

  return (
    <group scale={[scale, scale, scale]}>
      {items.map((item) => {
        const code = resolveGarmentCode(item)
        if (!code) {
          return null
        }
        return (
          <Suspense key={item.id} fallback={null}>
            <GarmentGlbMesh item={item} code={code} weights={weights} />
          </Suspense>
        )
      })}
    </group>
  )
}
