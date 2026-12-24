import * as THREE from 'three'
import { MannequinBodyType, type MannequinAppearance } from '../../api/types'
import type { GarmentCode } from './garmentMeshHelpers'

export interface MannequinParams {
  bodyType: MannequinBodyType
  appearance: MannequinAppearance
  height: number
  weight: number
  shoulders: number
  waist: number
  hips: number
}

export const MANNEQUIN_GLB_URL = '/models/mannequin.glb'

export const FRONT_PRINT_GARMENT_CODES: ReadonlySet<GarmentCode> = new Set([
  'tshirt',
  'sweater',
  'hoodie',
  'shirt',
  'dress',
  'jacket',
  'coat',
])

export function getGarmentGlbUrl(code: GarmentCode): string {
  return `/models/garments/${code}.glb`
}

/**
 * Exact morph target order baked into mannequin.glb and every garments/{code}.glb
 * by scripts/build_makehuman_glb.py:
 * 0: male
 * 1: weight_min
 * 2: weight_max
 * 3: shoulders_min
 * 4: shoulders_max
 * 5: waist_min
 * 6: waist_max
 * 7: hips_min
 * 8: hips_max
 */
export function computeMorphWeights(params: MannequinParams): number[] {
  const male = params.bodyType === MannequinBodyType.Male ? 1 : 0

  const norm = (val: number) => Math.max(-1, Math.min(1, (val - 50) / 50))
  const w = norm(params.weight)
  const sh = norm(params.shoulders)
  const wa = norm(params.waist)
  const hi = norm(params.hips)

  return [
    male,
    w < 0 ? -w * 0.85 : 0,
    w > 0 ? w * 0.85 : 0,
    sh < 0 ? -sh * 0.9 : 0,
    sh > 0 ? sh * 0.9 : 0,
    wa < 0 ? -wa * 0.9 : 0,
    wa > 0 ? wa * 0.9 : 0,
    hi < 0 ? -hi * 0.9 : 0,
    hi > 0 ? hi * 0.9 : 0,
  ]
}

/**
 * Scales the MakeHuman mesh (base female 159 cm, base male 173 cm) to match the height slider (cm).
 */
export function computeHeightScale(params: MannequinParams): number {
  const baseCm = params.bodyType === MannequinBodyType.Male ? 173 : 159
  return Math.min(1.22, Math.max(0.82, params.height / baseCm))
}

export function applyMorphWeightsToObject(
  root: THREE.Object3D,
  weights: number[],
): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.morphTargetInfluences) {
      const len = Math.min(obj.morphTargetInfluences.length, weights.length)
      for (let i = 0; i < len; i++) {
        obj.morphTargetInfluences[i] = weights[i]
      }
    }
  })
}
