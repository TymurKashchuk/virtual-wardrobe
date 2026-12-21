import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import type { GarmentCode } from './garmentMeshHelpers'
import {
  buildLoftedGeometry,
  type MannequinDimensions,
} from './mannequinProportions'

interface LowerAccessoryProps {
  code: Extract<
    GarmentCode,
    'pants' | 'shorts' | 'skirt' | 'sneakers' | 'shoes' | 'headwear' | 'eyewear' | 'bag'
  >
  dims: MannequinDimensions
  color: string
  texture: THREE.Texture | null
}

export function LowerAndAccessoryGarment({
  code,
  dims,
  color,
  texture,
}: LowerAccessoryProps) {
  const pelvisGeometry = useMemo(() => {
    if (code !== 'pants' && code !== 'shorts') {
      return null
    }
    const offset = 0.014
    return buildLoftedGeometry(
      [
        {
          y: dims.crotchY - 0.01,
          rx: dims.hipHalfW * 0.82 + offset,
          rz: dims.hipDepth * 0.85 + offset,
        },
        {
          y: dims.hipY,
          rx: dims.hipHalfW + offset,
          rz: dims.hipDepth + offset,
        },
        {
          y: dims.waistY - 0.03,
          rx: dims.waistHalfW * 0.65 + dims.hipHalfW * 0.35 + offset,
          rz: dims.waistDepth * 0.65 + dims.hipDepth * 0.35 + offset,
        },
      ],
      26,
      false,
      false,
    )
  }, [code, dims])

  const legGeometry = useMemo(() => {
    if (code !== 'pants' && code !== 'shorts') {
      return null
    }
    const offset = 0.016
    if (code === 'shorts') {
      return buildLoftedGeometry(
        [
          {
            y: dims.kneeY + 0.08,
            rx: dims.thighRadius * 0.96 + offset,
            rz: dims.thighRadius * 0.96 + offset,
          },
          {
            y: dims.crotchY + 0.04,
            rx: dims.thighRadius + offset,
            rz: dims.thighRadius * 1.04 + offset,
          },
        ],
        20,
        false,
        false,
      )
    }
    return buildLoftedGeometry(
      [
        {
          y: dims.ankleY + 0.01,
          rx: dims.calfRadius * 0.88 + offset,
          rz: dims.calfRadius * 0.9 + offset,
        },
        {
          y: dims.kneeY,
          rx: dims.calfRadius * 1.05 + offset,
          rz: dims.calfRadius * 1.06 + offset,
        },
        {
          y: dims.crotchY + 0.04,
          rx: dims.thighRadius + offset,
          rz: dims.thighRadius * 1.04 + offset,
        },
      ],
      20,
      false,
      false,
    )
  }, [code, dims])

  const skirtGeometry = useMemo(() => {
    if (code !== 'skirt') {
      return null
    }
    const offset = 0.016
    return buildLoftedGeometry(
      [
        {
          y: dims.kneeY + 0.06,
          rx: dims.hipHalfW * 1.24 + offset,
          rz: dims.hipDepth * 1.18 + offset,
        },
        {
          y: dims.hipY,
          rx: dims.hipHalfW + offset,
          rz: dims.hipDepth + offset,
        },
        {
          y: dims.waistY - 0.02,
          rx: dims.waistHalfW + offset,
          rz: dims.waistDepth + offset,
        },
      ],
      28,
      false,
      false,
    )
  }, [code, dims])

  useEffect(() => {
    return () => {
      pelvisGeometry?.dispose()
      legGeometry?.dispose()
      skirtGeometry?.dispose()
    }
  }, [pelvisGeometry, legGeometry, skirtGeometry])

  const fabricProps = texture
    ? { map: texture, color: '#ffffff', roughness: 0.8, metalness: 0.02 }
    : { color, roughness: 0.8, metalness: 0.02 }

  if (code === 'pants' || code === 'shorts') {
    return (
      <group>
        {pelvisGeometry && (
          <mesh geometry={pelvisGeometry}>
            <meshStandardMaterial {...fabricProps} side={THREE.DoubleSide} />
          </mesh>
        )}
        {legGeometry &&
          [-1, 1].map((side) => (
            <mesh
              key={side}
              geometry={legGeometry}
              position={[side * dims.legOffsetX, 0, 0]}
            >
              <meshStandardMaterial {...fabricProps} side={THREE.DoubleSide} />
            </mesh>
          ))}
      </group>
    )
  }

  if (code === 'skirt' && skirtGeometry) {
    return (
      <mesh geometry={skirtGeometry}>
        <meshStandardMaterial {...fabricProps} side={THREE.DoubleSide} />
      </mesh>
    )
  }

  if (code === 'sneakers' || code === 'shoes') {
    const isSneaker = code === 'sneakers'
    return (
      <group>
        {[-1, 1].map((side) => (
          <group key={side} position={[side * dims.legOffsetX, 0, 0]}>
            <mesh position={[0, 0.048, 0.045]}>
              <boxGeometry
                args={[dims.ankleRadius * 2.4, isSneaker ? 0.072 : 0.064, 0.21]}
              />
              <meshStandardMaterial color={color} roughness={0.62} />
            </mesh>
            <mesh position={[0, 0.012, 0.045]}>
              <boxGeometry args={[dims.ankleRadius * 2.5, 0.022, 0.22]} />
              <meshStandardMaterial
                color={isSneaker ? '#f8fafc' : '#1e293b'}
                roughness={0.8}
              />
            </mesh>
          </group>
        ))}
      </group>
    )
  }

  if (code === 'headwear') {
    return (
      <group position={[0, dims.headCenterY + dims.headRadiusY * 0.52, 0.008]}>
        <mesh scale={[dims.headRadiusX * 1.12, dims.headRadiusY * 0.65, dims.headRadiusZ * 1.12]}>
          <sphereGeometry args={[1, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
          <meshStandardMaterial color={color} roughness={0.78} side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[0, 0.005, dims.headRadiusZ * 0.9]} rotation={[0.15, 0, 0]}>
          <boxGeometry args={[dims.headRadiusX * 1.6, 0.012, 0.09]} />
          <meshStandardMaterial color={color} roughness={0.75} />
        </mesh>
      </group>
    )
  }

  if (code === 'eyewear') {
    const y = dims.headCenterY + 0.015
    const z = dims.headRadiusZ + 0.014
    return (
      <group position={[0, y, z]}>
        {[-0.032, 0.032].map((x) => (
          <mesh key={x} position={[x, 0, 0]}>
            <boxGeometry args={[0.046, 0.028, 0.01]} />
            <meshStandardMaterial color={color} roughness={0.25} metalness={0.35} />
          </mesh>
        ))}
        <mesh position={[0, 0.004, 0]}>
          <boxGeometry args={[0.024, 0.006, 0.008]} />
          <meshStandardMaterial color={color} roughness={0.3} metalness={0.4} />
        </mesh>
      </group>
    )
  }

  return (
    <group position={[dims.hipHalfW + 0.14, dims.hipY - 0.06, 0.04]}>
      <mesh>
        <boxGeometry args={[0.14, 0.18, 0.07]} />
        <meshStandardMaterial {...fabricProps} />
      </mesh>
      <mesh position={[0, 0.13, 0]}>
        <torusGeometry args={[0.055, 0.009, 10, 20, Math.PI]} />
        <meshStandardMaterial color={color} roughness={0.65} />
      </mesh>
    </group>
  )
}
