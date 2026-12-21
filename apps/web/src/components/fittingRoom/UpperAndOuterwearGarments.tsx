import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import type { GarmentCode } from './garmentMeshHelpers'
import {
  buildLoftedGeometry,
  buildTorsoRings,
  type LoftRing,
  type MannequinDimensions,
} from './mannequinProportions'

interface UpperGarmentProps {
  code: Extract<
    GarmentCode,
    'tshirt' | 'sweater' | 'hoodie' | 'shirt' | 'dress' | 'jacket' | 'coat'
  >
  dims: MannequinDimensions
  color: string
  texture: THREE.Texture | null
}

function buildSleeveGeometry(
  dims: MannequinDimensions,
  shortSleeve: boolean,
  offset: number,
): THREE.BufferGeometry {
  const bottomY = shortSleeve ? -0.22 : -0.57
  const bottomR =
    (shortSleeve ? dims.armUpperRadius : dims.armForearmRadius * 0.88) + offset
  const midY = bottomY / 2
  const midR =
    (shortSleeve ? dims.armUpperRadius * 1.03 : dims.armForearmRadius * 1.05) +
    offset
  const topR = dims.armUpperRadius * 1.08 + offset

  return buildLoftedGeometry(
    [
      { y: bottomY, rx: bottomR, rz: bottomR },
      { y: midY, rx: midR, rz: midR },
      { y: 0.0, rx: topR, rz: topR },
    ],
    18,
    false,
    true,
  )
}

function buildTorsoGarmentRings(
  code: UpperGarmentProps['code'],
  dims: MannequinDimensions,
): LoftRing[] {
  const isOuter = code === 'jacket' || code === 'coat'
  const offset = isOuter ? 0.038 : code === 'hoodie' ? 0.028 : 0.022
  const fullTorso = buildTorsoRings(dims, offset)

  if (code === 'dress') {
    const skirtFlare = dims.hipHalfW * 1.28 + offset
    const skirtDepth = dims.hipDepth * 1.22 + offset
    const upper = fullTorso.filter((ring) => ring.y >= dims.hipY - 0.04)
    return [
      { y: dims.kneeY + 0.04, rx: skirtFlare, rz: skirtDepth },
      {
        y: (dims.kneeY + dims.hipY) / 2,
        rx: skirtFlare * 0.94,
        rz: skirtDepth * 0.94,
      },
      ...upper,
    ]
  }

  if (code === 'coat') {
    const hemW = dims.hipHalfW * 1.16 + offset
    const hemD = dims.hipDepth * 1.14 + offset
    const upper = fullTorso.filter((ring) => ring.y >= dims.hipY - 0.04)
    return [
      { y: dims.kneeY + 0.02, rx: hemW, rz: hemD },
      { y: (dims.kneeY + dims.hipY) / 2, rx: hemW * 0.97, rz: hemD * 0.97 },
      ...upper,
    ]
  }

  const minY = code === 'jacket' || code === 'hoodie' ? dims.crotchY + 0.02 : dims.hipY - 0.02
  return fullTorso.filter((ring) => ring.y >= minY)
}

export function UpperAndOuterwearGarment({
  code,
  dims,
  color,
}: UpperGarmentProps) {
  const isOuter = code === 'jacket' || code === 'coat'
  const hasSleeves = code !== 'dress'
  const shortSleeve = code === 'tshirt'
  const sleeveOffset = isOuter ? 0.028 : code === 'hoodie' ? 0.019 : 0.012

  const bodyGeometry = useMemo(
    () => buildLoftedGeometry(buildTorsoGarmentRings(code, dims), 30, false, false),
    [code, dims],
  )

  const sleeveGeometry = useMemo(
    () =>
      hasSleeves ? buildSleeveGeometry(dims, shortSleeve, sleeveOffset) : null,
    [dims, hasSleeves, shortSleeve, sleeveOffset],
  )

  useEffect(() => {
    return () => {
      bodyGeometry.dispose()
      sleeveGeometry?.dispose()
    }
  }, [bodyGeometry, sleeveGeometry])

  return (
    <group>
      <mesh geometry={bodyGeometry}>
        <meshStandardMaterial
          color={color}
          roughness={0.82}
          metalness={0.02}
          side={THREE.DoubleSide}
        />
      </mesh>

      {hasSleeves &&
        sleeveGeometry &&
        [-1, 1].map((side) => (
          <group
            key={side}
            position={[side * dims.armOffsetX, dims.shoulderY - 0.02, 0]}
            rotation={[0, 0, side * 0.12]}
          >
            <mesh position={[0, -0.01, 0]} scale={[0.92, 0.78, 0.92]}>
              <sphereGeometry
                args={[dims.armUpperRadius * 1.04 + sleeveOffset, 16, 14]}
              />
              <meshStandardMaterial color={color} roughness={0.82} metalness={0.02} />
            </mesh>
            <mesh geometry={sleeveGeometry}>
              <meshStandardMaterial
                color={color}
                roughness={0.82}
                metalness={0.02}
                side={THREE.DoubleSide}
              />
            </mesh>
          </group>
        ))}

      {code === 'hoodie' && (
        <mesh
          position={[0, dims.neckBaseY + 0.055, -dims.neckRadius * 1.15]}
          scale={[1.15, 0.85, 1.05]}
        >
          <sphereGeometry args={[dims.neckRadius * 1.45, 18, 14]} />
          <meshStandardMaterial color={color} roughness={0.85} />
        </mesh>
      )}

      {(code === 'shirt' || code === 'coat' || code === 'jacket') && (
        <mesh position={[0, dims.neckBaseY + 0.015, 0]}>
          <cylinderGeometry
            args={[
              dims.neckRadius * (isOuter ? 1.55 : 1.3),
              dims.neckRadius * (isOuter ? 1.65 : 1.38),
              isOuter ? 0.06 : 0.04,
              20,
              1,
              true,
            ]}
          />
          <meshStandardMaterial
            color={color}
            roughness={0.76}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}
    </group>
  )
}
