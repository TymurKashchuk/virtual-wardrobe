import { Suspense, type ReactNode, useRef, useState } from 'react'
import { ContactShadows, OrbitControls } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { RotateCcw } from 'lucide-react'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { MannequinAppearance } from '../../api/types'
import { MannequinMesh } from './MannequinMesh'
import type { MannequinParams } from './mannequinMorphs'

interface FittingRoomCanvasProps {
  params: MannequinParams
  children?: ReactNode
}

function detectWebGLSupport(): boolean {
  if (typeof window === 'undefined') {
    return false
  }
  try {
    const canvas = document.createElement('canvas')
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl')),
    )
  } catch {
    return false
  }
}

export function FittingRoomCanvas({
  params,
  children,
}: FittingRoomCanvasProps) {
  const [webGLSupported] = useState(detectWebGLSupport)
  const controlsRef = useRef<OrbitControlsImpl | null>(null)

  const handleResetCamera = () => {
    const controls = controlsRef.current
    if (!controls) {
      return
    }
    controls.object.position.set(0, 1.08, 3.05)
    controls.target.set(0, 0.92, 0)
    controls.update()
  }

  const handleCameraPreset = (x: number, y: number, z: number) => {
    const controls = controlsRef.current
    if (!controls) {
      return
    }
    controls.object.position.set(x, y, z)
    controls.target.set(0, 0.92, 0)
    controls.update()
  }

  if (!webGLSupported) {
    return (
      <div className="flex h-[520px] flex-col items-center justify-center rounded-2xl border border-slate-200 bg-slate-100 p-6 text-center">
        <p className="text-sm font-semibold text-slate-800">
          3D-перегляд недоступний у цьому браузері
        </p>
        <p className="mt-1 max-w-sm text-xs text-slate-500">
          Увімкніть апаратне прискорення (WebGL) у налаштуваннях браузера або
          скористайтеся 2D-конструктором образів.
        </p>
      </div>
    )
  }

  const isDarkMannequin = params.appearance === MannequinAppearance.Dark
  const stageBg = isDarkMannequin ? '#f1f5f9' : '#e8edf3'
  const pedestalColor = isDarkMannequin ? '#cbd5e1' : '#d5dce6'

  return (
    <div className="relative h-[520px] w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 shadow-inner sm:h-[600px]">
      <Canvas
        dpr={[1, 1.5]}
        camera={{ position: [0, 1.04, 3.1], fov: 36 }}
        gl={{ antialias: true, powerPreference: 'default' }}
      >
        <color attach="background" args={[stageBg]} />
        <ambientLight intensity={0.55} />
        <hemisphereLight args={['#ffffff', '#94a3b8', 0.55]} />
        <directionalLight position={[2.4, 3.8, 3.6]} intensity={1.15} color="#fffbf5" />
        <directionalLight position={[-2.6, 2.2, 2.2]} intensity={0.55} color="#eef2ff" />
        <directionalLight position={[0, 3.0, -3.2]} intensity={0.85} color="#ffffff" />

        <group position={[0, 0, 0]}>
          <Suspense fallback={null}>
            <MannequinMesh params={params} />
          </Suspense>
          {children}
        </group>

        <mesh position={[0, -0.025, 0]}>
          <cylinderGeometry args={[0.58, 0.62, 0.05, 48]} />
          <meshStandardMaterial
            color={pedestalColor}
            roughness={0.7}
            metalness={0.05}
          />
        </mesh>

        <ContactShadows
          position={[0, 0.002, 0]}
          opacity={0.35}
          scale={2.4}
          blur={2.2}
          far={2}
        />

        <OrbitControls
          ref={controlsRef}
          target={[0, 0.92, 0]}
          enablePan={false}
          minDistance={1.55}
          maxDistance={4.8}
          minPolarAngle={0.22}
          maxPolarAngle={Math.PI / 2 + 0.12}
        />
      </Canvas>

      <div className="pointer-events-none absolute inset-x-3 top-3 flex items-center justify-between gap-2">
        <span className="rounded-full bg-white/85 px-2.5 py-1 text-[11px] font-medium text-slate-600 shadow-sm backdrop-blur">
          Обертайте на 360° мишкою або пальцем • Коліщатко — зум
        </span>
      </div>

      <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 rounded-xl bg-white/90 p-1 shadow-sm backdrop-blur">
          <button
            type="button"
            onClick={() => handleCameraPreset(0, 1.08, 3.05)}
            className="rounded-lg px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            Спереду
          </button>
          <button
            type="button"
            onClick={() => handleCameraPreset(3.05, 1.08, 0)}
            className="rounded-lg px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            Збоку
          </button>
          <button
            type="button"
            onClick={() => handleCameraPreset(0, 1.08, -3.05)}
            className="rounded-lg px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            Ззаду
          </button>
        </div>

        <button
          type="button"
          onClick={handleResetCamera}
          className="inline-flex items-center gap-1.5 rounded-xl bg-white/90 px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm backdrop-blur hover:bg-white"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Скинути камеру
        </button>
      </div>
    </div>
  )
}
