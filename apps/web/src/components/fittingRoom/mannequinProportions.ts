import * as THREE from 'three'
import { MannequinBodyType, type MannequinAppearance } from '../../api/types'

export interface MannequinParams {
  bodyType: MannequinBodyType
  appearance: MannequinAppearance
  height: number
  weight: number
  shoulders: number
  waist: number
  hips: number
}

export interface MannequinDimensions {
  isMale: boolean
  heightScale: number
  ankleY: number
  kneeY: number
  crotchY: number
  hipY: number
  waistY: number
  chestY: number
  shoulderY: number
  neckBaseY: number
  headCenterY: number
  shoulderHalfW: number
  chestHalfW: number
  chestDepth: number
  waistHalfW: number
  waistDepth: number
  hipHalfW: number
  hipDepth: number
  neckRadius: number
  headRadiusX: number
  headRadiusY: number
  headRadiusZ: number
  armUpperRadius: number
  armForearmRadius: number
  thighRadius: number
  calfRadius: number
  ankleRadius: number
  legOffsetX: number
  armOffsetX: number
}

export function computeMannequinDimensions(
  params: MannequinParams,
): MannequinDimensions {
  const isMale = params.bodyType === MannequinBodyType.Male
  const heightScale = Math.min(1.22, Math.max(0.78, params.height / 175))
  const w = (params.weight - 50) / 50
  const sh = (params.shoulders - 50) / 50
  const wa = (params.waist - 50) / 50
  const hi = (params.hips - 50) / 50

  const shoulderHalfW = (isMale ? 0.215 : 0.182) * (1 + sh * 0.16 + w * 0.08)
  const chestHalfW = (isMale ? 0.175 : 0.158) * (1 + w * 0.16 + sh * 0.06)
  const chestDepth = (isMale ? 0.115 : 0.122) * (1 + w * 0.18)
  const waistHalfW = (isMale ? 0.148 : 0.122) * (1 + wa * 0.2 + w * 0.18)
  const waistDepth = (isMale ? 0.105 : 0.095) * (1 + wa * 0.18 + w * 0.18)
  const hipHalfW = (isMale ? 0.165 : 0.18) * (1 + hi * 0.18 + w * 0.15)
  const hipDepth = (isMale ? 0.112 : 0.124) * (1 + hi * 0.15 + w * 0.16)

  const armUpperRadius = (isMale ? 0.048 : 0.041) * (1 + w * 0.18)
  const armForearmRadius = (isMale ? 0.038 : 0.033) * (1 + w * 0.15)
  const thighRadius = (isMale ? 0.084 : 0.085) * (1 + hi * 0.12 + w * 0.18)
  const calfRadius = (isMale ? 0.055 : 0.05) * (1 + w * 0.14)
  const ankleRadius = (isMale ? 0.036 : 0.033) * (1 + w * 0.1)

  return {
    isMale,
    heightScale,
    ankleY: 0.08,
    kneeY: 0.48,
    crotchY: 0.82,
    hipY: 0.91,
    waistY: 1.07,
    chestY: 1.27,
    shoulderY: 1.4,
    neckBaseY: 1.45,
    headCenterY: 1.61,
    shoulderHalfW,
    chestHalfW,
    chestDepth,
    waistHalfW,
    waistDepth,
    hipHalfW,
    hipDepth,
    neckRadius: (isMale ? 0.054 : 0.046) * (1 + w * 0.1),
    headRadiusX: isMale ? 0.082 : 0.076,
    headRadiusY: isMale ? 0.108 : 0.102,
    headRadiusZ: isMale ? 0.094 : 0.088,
    armUpperRadius,
    armForearmRadius,
    thighRadius,
    calfRadius,
    ankleRadius,
    legOffsetX: hipHalfW * 0.47,
    armOffsetX: shoulderHalfW + armUpperRadius * 0.55,
  }
}

export interface LoftRing {
  y: number
  rx: number
  rz: number
  zOffset?: number
}

export function buildLoftedGeometry(
  rings: LoftRing[],
  radialSegments = 28,
  capBottom = false,
  capTop = false,
): THREE.BufferGeometry {
  const ringCount = rings.length
  const cols = radialSegments + 1
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []

  for (let r = 0; r < ringCount; r++) {
    const ring = rings[r]
    const v = r / Math.max(1, ringCount - 1)
    const zOffset = ring.zOffset ?? 0

    for (let s = 0; s <= radialSegments; s++) {
      const u = s / radialSegments
      const theta = u * Math.PI * 2
      const x = -Math.sin(theta) * ring.rx
      const z = -Math.cos(theta) * ring.rz + zOffset
      positions.push(x, ring.y, z)
      uvs.push(u, v)
    }
  }

  for (let r = 0; r < ringCount - 1; r++) {
    for (let s = 0; s < radialSegments; s++) {
      const a = r * cols + s
      const b = a + 1
      const c = (r + 1) * cols + s
      const d = c + 1
      indices.push(a, b, d)
      indices.push(a, d, c)
    }
  }

  if (capBottom && ringCount > 0) {
    const first = rings[0]
    const centerIdx = positions.length / 3
    positions.push(0, first.y, first.zOffset ?? 0)
    uvs.push(0.5, 0)
    for (let s = 0; s < radialSegments; s++) {
      indices.push(centerIdx, s + 1, s)
    }
  }

  if (capTop && ringCount > 0) {
    const last = rings[ringCount - 1]
    const lastStart = (ringCount - 1) * cols
    const centerIdx = positions.length / 3
    positions.push(0, last.y, last.zOffset ?? 0)
    uvs.push(0.5, 1)
    for (let s = 0; s < radialSegments; s++) {
      indices.push(centerIdx, lastStart + s, lastStart + s + 1)
    }
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(positions, 3),
  )
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

export function buildTorsoRings(
  d: MannequinDimensions,
  offset = 0,
): LoftRing[] {
  const bustBoost = d.isMale ? 0.005 : 0.02
  return [
    {
      y: d.crotchY,
      rx: d.hipHalfW * 0.72 + offset,
      rz: d.hipDepth * 0.78 + offset,
    },
    {
      y: d.hipY - 0.03,
      rx: d.hipHalfW * 0.96 + offset,
      rz: d.hipDepth * 0.98 + offset,
      zOffset: -0.008,
    },
    {
      y: d.hipY + 0.03,
      rx: d.hipHalfW + offset,
      rz: d.hipDepth + offset,
      zOffset: -0.006,
    },
    {
      y: d.waistY - 0.05,
      rx: (d.hipHalfW * 0.45 + d.waistHalfW * 0.55) + offset,
      rz: (d.hipDepth * 0.45 + d.waistDepth * 0.55) + offset,
    },
    {
      y: d.waistY,
      rx: d.waistHalfW + offset,
      rz: d.waistDepth + offset,
      zOffset: 0.004,
    },
    {
      y: (d.waistY + d.chestY) / 2,
      rx: (d.waistHalfW * 0.35 + d.chestHalfW * 0.65) + offset,
      rz: (d.waistDepth * 0.4 + d.chestDepth * 0.6) + offset,
      zOffset: 0.008,
    },
    {
      y: d.chestY,
      rx: d.chestHalfW + offset,
      rz: d.chestDepth + bustBoost + offset,
      zOffset: bustBoost * 0.55,
    },
    {
      y: d.shoulderY - 0.04,
      rx: d.shoulderHalfW * 0.94 + offset,
      rz: d.chestDepth * 0.84 + offset,
      zOffset: 0.004,
    },
    {
      y: d.shoulderY + 0.01,
      rx: d.shoulderHalfW * 0.82 + offset,
      rz: d.chestDepth * 0.68 + offset,
    },
    {
      y: d.neckBaseY,
      rx: d.neckRadius * 1.15 + offset,
      rz: d.neckRadius * 1.1 + offset,
    },
  ]
}
