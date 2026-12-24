import { useEffect, useLayoutEffect, useMemo } from 'react'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { MannequinAppearance } from '../../api/types'
import {
  applyMorphWeightsToObject,
  computeHeightScale,
  computeMorphWeights,
  MANNEQUIN_GLB_URL,
  type MannequinParams,
} from './mannequinMorphs'

interface MannequinMeshProps {
  params: MannequinParams
}

export function MannequinMesh({ params }: MannequinMeshProps) {
  const { scene } = useGLTF(MANNEQUIN_GLB_URL)

  const clonedScene = useMemo(() => scene.clone(true), [scene])

  const isDark = params.appearance === MannequinAppearance.Dark

  const material = useMemo(() => {
    return new THREE.MeshStandardMaterial({
      color: isDark ? '#252f42' : '#eceef2',
      roughness: isDark ? 0.5 : 0.56,
      metalness: isDark ? 0.1 : 0.04,
    })
  }, [isDark])

  useEffect(() => {
    return () => {
      material.dispose()
    }
  }, [material])

  const weights = useMemo(() => computeMorphWeights(params), [params])
  const scale = useMemo(() => computeHeightScale(params), [params])

  useLayoutEffect(() => {
    clonedScene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.material = material
      }
    })
    applyMorphWeightsToObject(clonedScene, weights)
  }, [clonedScene, material, weights])

  return (
    <group scale={[scale, scale, scale]}>
      <primitive object={clonedScene} />
    </group>
  )
}

useGLTF.preload(MANNEQUIN_GLB_URL)
