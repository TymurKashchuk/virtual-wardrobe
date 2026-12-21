import { useEffect, useMemo } from 'react'
import { MannequinAppearance } from '../../api/types'
import {
  buildLoftedGeometry,
  buildTorsoRings,
  computeMannequinDimensions,
  type MannequinParams,
} from './mannequinProportions'

interface MannequinMeshProps {
  params: MannequinParams
}

export function MannequinMesh({ params }: MannequinMeshProps) {
  const dims = useMemo(() => computeMannequinDimensions(params), [params])

  const torsoGeometry = useMemo(
    () => buildLoftedGeometry(buildTorsoRings(dims, 0), 28, true, true),
    [dims],
  )

  const legGeometry = useMemo(
    () =>
      buildLoftedGeometry(
        [
          { y: dims.ankleY, rx: dims.ankleRadius, rz: dims.ankleRadius * 1.05 },
          { y: 0.25, rx: dims.calfRadius * 0.94, rz: dims.calfRadius * 0.98, zOffset: -0.008 },
          { y: 0.36, rx: dims.calfRadius, rz: dims.calfRadius * 1.04, zOffset: -0.01 },
          { y: dims.kneeY, rx: dims.calfRadius * 0.98, rz: dims.calfRadius * 1.02, zOffset: 0.004 },
          { y: 0.65, rx: dims.thighRadius * 0.88, rz: dims.thighRadius * 0.92 },
          { y: dims.crotchY + 0.05, rx: dims.thighRadius, rz: dims.thighRadius * 1.04 },
        ],
        20,
        true,
        true,
      ),
    [dims],
  )

  const armGeometry = useMemo(
    () =>
      buildLoftedGeometry(
        [
          { y: 0.78, rx: dims.armForearmRadius * 0.72, rz: dims.armForearmRadius * 0.65 },
          { y: 0.94, rx: dims.armForearmRadius * 0.92, rz: dims.armForearmRadius * 0.9 },
          { y: 1.09, rx: dims.armForearmRadius, rz: dims.armForearmRadius },
          { y: 1.24, rx: dims.armUpperRadius * 0.94, rz: dims.armUpperRadius * 0.96 },
          { y: dims.shoulderY - 0.01, rx: dims.armUpperRadius, rz: dims.armUpperRadius * 1.02 },
        ],
        18,
        true,
        true,
      ),
    [dims],
  )

  useEffect(() => {
    return () => {
      torsoGeometry.dispose()
      legGeometry.dispose()
      armGeometry.dispose()
    }
  }, [torsoGeometry, legGeometry, armGeometry])

  const isDark = params.appearance === MannequinAppearance.Dark
  const surfaceColor = isDark ? '#1e293b' : '#f1f5f9'
  const jointColor = isDark ? '#0f172a' : '#e2e8f0'
  const roughness = isDark ? 0.48 : 0.56
  const metalness = isDark ? 0.12 : 0.05

  return (
    <group scale={[1, dims.heightScale, 1]}>
      <mesh geometry={torsoGeometry}>
        <meshStandardMaterial
          color={surfaceColor}
          roughness={roughness}
          metalness={metalness}
        />
      </mesh>

      <mesh position={[0, dims.neckBaseY + 0.04, 0]}>
        <cylinderGeometry
          args={[dims.neckRadius * 0.9, dims.neckRadius * 1.05, 0.1, 20]}
        />
        <meshStandardMaterial
          color={surfaceColor}
          roughness={roughness}
          metalness={metalness}
        />
      </mesh>

      <mesh
        position={[0, dims.headCenterY, 0.008]}
        scale={[dims.headRadiusX, dims.headRadiusY, dims.headRadiusZ]}
      >
        <sphereGeometry args={[1, 24, 20]} />
        <meshStandardMaterial
          color={surfaceColor}
          roughness={roughness}
          metalness={metalness}
        />
      </mesh>

      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh
            position={[side * dims.shoulderHalfW * 0.94, dims.shoulderY - 0.01, 0]}
          >
            <sphereGeometry args={[dims.armUpperRadius * 1.08, 16, 14]} />
            <meshStandardMaterial
              color={jointColor}
              roughness={roughness}
              metalness={metalness}
            />
          </mesh>

          <group
            position={[side * dims.armOffsetX, 0, 0]}
            rotation={[0, 0, side * 0.06]}
          >
            <mesh geometry={armGeometry}>
              <meshStandardMaterial
                color={surfaceColor}
                roughness={roughness}
                metalness={metalness}
              />
            </mesh>
            <mesh
              position={[0, 0.74, 0.008]}
              scale={[dims.armForearmRadius * 0.72, 0.055, dims.armForearmRadius * 0.5]}
            >
              <sphereGeometry args={[1, 14, 12]} />
              <meshStandardMaterial
                color={jointColor}
                roughness={roughness}
                metalness={metalness}
              />
            </mesh>
          </group>

          <group position={[side * dims.legOffsetX, 0, 0]}>
            <mesh geometry={legGeometry}>
              <meshStandardMaterial
                color={surfaceColor}
                roughness={roughness}
                metalness={metalness}
              />
            </mesh>
            <mesh
              position={[0, 0.036, 0.042]}
              scale={[dims.ankleRadius * 1.15, 0.036, 0.095]}
            >
              <sphereGeometry args={[1, 16, 12]} />
              <meshStandardMaterial
                color={jointColor}
                roughness={roughness}
                metalness={metalness}
              />
            </mesh>
          </group>
        </group>
      ))}
    </group>
  )
}
