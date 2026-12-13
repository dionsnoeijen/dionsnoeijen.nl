// @ts-nocheck
'use client'

import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls, Environment } from '@react-three/drei'
import { Suspense, useState, useMemo, useRef, useCallback, useEffect } from 'react'
import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing'
import * as THREE from 'three'
import {
  HexSphere,
  createWaveDeformation,
  createTwistDeformation,
  createBreathingDeformation,
  createOrganicDeformation,
  createOpeningDeformation,
  createBendDeformation,
} from './HexSphere'
import { RobotFace } from './RobotFace'
import { SmoothScreen } from './SmoothScreen'
import type { Emotion } from '@/components/lab/website2/lib/faceEmotions'
import { DifferentialGrowth } from './DifferentialGrowth'

type AnimationMode = 'none' | 'wave' | 'twist' | 'bend' | 'breathing' | 'organic' | 'opening'

// Fixed settings
const SUBDIVISIONS = 4
const SPHERE_RADIUS = 0.7 // Smaller sphere
const LIGHT_COLOR = '#ff3060' // Electric pink-red
const LIGHT_INTENSITY = 4

// Single ring with its own rotation based on size
function Ring({ innerRadius, outerRadius, sensitivity, mouseRef }: {
  innerRadius: number
  outerRadius: number
  sensitivity: number
  mouseRef: React.MutableRefObject<{ x: number; y: number }>
}) {
  const meshRef = useRef<THREE.Mesh>(null)

  useFrame(() => {
    if (meshRef.current) {
      // Only rotate around Y axis (vertical), inner rings rotate more
      const targetRotationY = mouseRef.current.x * 0.8 * sensitivity

      meshRef.current.rotation.y += (targetRotationY - meshRef.current.rotation.y) * 0.08
    }
  })

  return (
    <mesh ref={meshRef}>
      <ringGeometry args={[innerRadius, outerRadius, 64]} />
      <meshBasicMaterial color="#ff3060" side={THREE.DoubleSide} transparent opacity={0.4} />
    </mesh>
  )
}

// Center divider line - rendered between rings and sphere
function CenterLine() {
  return (
    <mesh position={[0, 0, -4]}>
      <planeGeometry args={[0.02, 20]} />
      <meshBasicMaterial color="#ffffff" />
    </mesh>
  )
}

// Concentric rings that react to mouse - pinned at vertical center
function ConcentricRings() {
  const mouseRef = useRef({ x: 0, y: 0 })

  // Ring configuration - from center outward (skip first 7 for gap in middle)
  const rings = useMemo(() => {
    const config = []
    const numRings = 24
    const skipFromCenter = 7
    for (let i = skipFromCenter; i < numRings; i++) {
      const innerRadius = i * 0.3
      const outerRadius = innerRadius + 0.15
      // Inner rings (smaller i) have higher sensitivity, outer rings lower
      const sensitivity = 1 - ((i - skipFromCenter) / (numRings - skipFromCenter)) * 0.8
      config.push({
        innerRadius,
        outerRadius,
        sensitivity,
      })
    }
    return config
  }, [])

  // Track mouse position
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      // Normalize to -1 to 1
      mouseRef.current.x = (e.clientX / window.innerWidth) * 2 - 1
      mouseRef.current.y = -(e.clientY / window.innerHeight) * 2 + 1
    }
    window.addEventListener('mousemove', handleMouseMove)
    return () => window.removeEventListener('mousemove', handleMouseMove)
  }, [])

  return (
    <group position={[0, 0, -5]} scale={1.5}>
      {rings.map((ring, i) => (
        <Ring
          key={i}
          innerRadius={ring.innerRadius}
          outerRadius={ring.outerRadius}
          sensitivity={ring.sensitivity}
          mouseRef={mouseRef}
        />
      ))}
    </group>
  )
}

// Animated inner core with pulsing glow - fades out when unfolding
function InnerCore({ color = '#ff6030', intensity = 1, opacity = 1 }: { color: string; intensity: number; opacity: number }) {
  const coreRef = useRef<THREE.Mesh>(null)
  const glowRef = useRef<THREE.Mesh>(null)
  const lightRef = useRef<THREE.PointLight>(null)

  useFrame((state) => {
    const t = state.clock.elapsedTime
    const pulse = 1 + Math.sin(t * 2) * 0.15
    const scaleFactor = SPHERE_RADIUS / 2

    if (coreRef.current) {
      coreRef.current.scale.setScalar(pulse * 0.35 * scaleFactor)
      const mat = coreRef.current.material as THREE.MeshBasicMaterial
      mat.opacity = opacity
    }
    if (glowRef.current) {
      glowRef.current.scale.setScalar(pulse * 0.8 * scaleFactor)
      const mat = glowRef.current.material as THREE.MeshBasicMaterial
      mat.opacity = (0.15 + Math.sin(t * 2) * 0.05) * opacity
    }
    if (lightRef.current) {
      lightRef.current.intensity = intensity * (2 + Math.sin(t * 2) * 0.5) * opacity
    }
  })

  if (opacity <= 0) return null

  return (
    <group>
      <mesh ref={coreRef}>
        <sphereGeometry args={[1, 32, 32]} />
        <meshBasicMaterial color={color} toneMapped={false} transparent opacity={opacity} />
      </mesh>
      <mesh ref={glowRef}>
        <sphereGeometry args={[1, 32, 32]} />
        <meshBasicMaterial color={color} transparent opacity={0.15 * opacity} toneMapped={false} />
      </mesh>
      <pointLight
        ref={lightRef}
        position={[0, 0, 0]}
        color={color}
        intensity={intensity * 2 * opacity}
        distance={20}
        decay={2}
      />
    </group>
  )
}

interface SceneContentProps {
  animationMode: AnimationMode
  globalScale: number
  lightColor: string
  lightIntensity: number
  showLightRays: boolean
  targetPosition: THREE.Vector3
  emotion: Emotion
  unfold: number
  breathAmount: number
  shiverTime: number | null
  entranceProgress: number
  onSphereClick: () => void
  onTargetReached?: () => void
}

function SceneContent({
  animationMode,
  globalScale,
  lightColor,
  lightIntensity,
  showLightRays,
  targetPosition,
  emotion,
  unfold,
  breathAmount,
  shiverTime,
  entranceProgress,
  onSphereClick,
}: SceneContentProps) {
  const groupRef = useRef<THREE.Group>(null)
  const currentPosition = useRef(new THREE.Vector3(0, 0, 0))
  const velocity = useRef(new THREE.Vector3(0, 0, 0))
  const smoothedVelocity = useRef(new THREE.Vector3(0, 0, 0))
  const rotation = useRef({ y: 0, x: 0 })

  // Smooth movement towards target and track velocity
  useFrame((state, delta) => {
    if (groupRef.current) {
      const prevPos = currentPosition.current.clone()

      // Fast, snappy movement with easing
      const distance = currentPosition.current.distanceTo(targetPosition)
      const lerpFactor = distance > 0.5 ? 0.15 : 0.12 // Fast start, smooth finish
      currentPosition.current.lerp(targetPosition, lerpFactor)

      // Calculate velocity
      velocity.current.subVectors(currentPosition.current, prevPos)

      // Quick velocity smoothing for snappy response
      smoothedVelocity.current.lerp(velocity.current, 0.3)

      groupRef.current.position.copy(currentPosition.current)

      // Rotation - track in ref to avoid jumps
      const TARGET_ROTATION_Y = (Math.PI * 220) / 180 // 220 degrees

      if (unfold <= 0) {
        // Keep rotating when not unfolding
        rotation.current.y += delta * 0.15
        rotation.current.x = Math.sin(state.clock.elapsedTime * 0.05) * 0.1
      } else {
        // When unfolding, smoothly approach target rotation via shortest path
        // Normalize difference to -PI to PI range
        let diff = TARGET_ROTATION_Y - rotation.current.y
        while (diff > Math.PI) diff -= Math.PI * 2
        while (diff < -Math.PI) diff += Math.PI * 2

        // Move towards target
        rotation.current.y += diff * 0.05
        rotation.current.x *= 0.95
      }

      groupRef.current.rotation.y = rotation.current.y
      groupRef.current.rotation.x = rotation.current.x
    }
  })
  // Create the deformation function based on mode
  // Combines wave + breathing with dynamic breathAmount + occasional shiver
  const getDeformation = useMemo(() => {
    // Always combine wave with breathing
    const waveDeform = createWaveDeformation(0.8, 2, 0.08, 0.03)
    const breathDeform = createBreathingDeformation(0.6, 0.85, breathAmount)

    // Shiver function - traveling ripple across the sphere
    const applyShiver = (faceCenter: THREE.Vector3, result: { scale: number; offset: THREE.Vector3; twist: number }) => {
      if (!shiverTime) return result

      const elapsed = (Date.now() - shiverTime) / 1000 // seconds since shiver started
      const rippleSpeed = 3 // How fast the ripple travels
      const rippleWidth = 0.8 // Width of the ripple

      // Ripple travels from bottom to top (based on Y position)
      const ripplePos = -1.5 + elapsed * rippleSpeed
      const distFromRipple = Math.abs(faceCenter.y - ripplePos)

      if (distFromRipple < rippleWidth) {
        // Inside the ripple - apply effect
        const rippleStrength = 1 - (distFromRipple / rippleWidth)
        const jitter = Math.sin(elapsed * 40 + faceCenter.x * 10) * rippleStrength

        return {
          scale: result.scale * (1 + jitter * 0.08),
          offset: result.offset.clone().add(
            new THREE.Vector3(
              jitter * 0.02,
              jitter * 0.015,
              jitter * 0.02
            )
          ),
          twist: result.twist + jitter * 0.1
        }
      }

      return result
    }

    switch (animationMode) {
      case 'wave':
        // Combined wave + breathing + shiver
        return (basePos: THREE.Vector3, faceCenter: THREE.Vector3, time: number) => {
          const wave = waveDeform(basePos, faceCenter, time)
          const breath = breathDeform(basePos, faceCenter, time)
          const combined = {
            scale: wave.scale * (0.7 + breath.scale * 0.3),
            offset: wave.offset.clone().add(breath.offset.clone().multiplyScalar(0.5)),
            twist: wave.twist + breath.twist
          }
          return applyShiver(faceCenter, combined)
        }
      case 'twist':
        return createTwistDeformation(0.6, 1.0, 0.05)
      case 'bend':
        return createBendDeformation(0.5, 0.6)
      case 'breathing':
        return breathDeform
      case 'organic':
        return createOrganicDeformation(0.8)
      case 'opening':
        return createOpeningDeformation(0.4, 0.35, 0.95)
      default:
        // Plain sphere - no deformation
        return () => ({ scale: 1, offset: new THREE.Vector3(0, 0, 0), twist: 0 })
    }
  }, [animationMode, breathAmount, shiverTime])

  return (
    <>
      {/* Environment map */}
      <Environment files="/syferfontein_1d_clear_puresky_1k.exr" />

      {/* Main key light - front */}
      <directionalLight position={[2, 3, 5]} intensity={3} color="#ffffff" />

      {/* Fill light - softer from side */}
      <directionalLight position={[-3, 1, 3]} intensity={1.5} color="#ffffff" />

      {/* Rim light - back */}
      <pointLight position={[0, 2, -4]} intensity={4} color="#ff3060" />

      {/* Colored accent lights */}
      <pointLight position={[3, 2, 4]} intensity={3} color="#4080ff" />
      <pointLight position={[-3, -1, -4]} intensity={2} color="#ff4060" />

      {/* Entrance light point - visible before sphere appears */}
      {entranceProgress < 1 && (
        <>
          <pointLight
            position={[0, 0, 0]}
            color={lightColor}
            intensity={lightIntensity * 8 * (1 - entranceProgress)}
            distance={10}
            decay={2}
          />
          <mesh scale={0.15 * (1 - entranceProgress * 0.5)}>
            <sphereGeometry args={[1, 16, 16]} />
            <meshBasicMaterial color={lightColor} toneMapped={false} transparent opacity={1 - entranceProgress} />
          </mesh>
        </>
      )}

      <group ref={groupRef} scale={entranceProgress}>
        {/* Inner core - bright at start, fades as sphere appears, fades out when unfolding */}
        <InnerCore
          color={lightColor}
          intensity={lightIntensity * (1 + (1 - entranceProgress) * 3)}
          opacity={(1 - unfold)}
        />

        <HexSphere
          radius={SPHERE_RADIUS}
          subdivisions={SUBDIVISIONS}
          globalScale={animationMode === 'none' ? globalScale : 1}
          wireframe={false}
          color="#8B7355"
          wireframeColor={lightColor}
          getDeformation={getDeformation}
          showLightRays={showLightRays}
          lightRayColor={lightColor}
          lightRayIntensity={lightIntensity}
          velocity={smoothedVelocity.current}
          unfold={unfold}
        />

        {/* Invisible click target */}
        <mesh onClick={onSphereClick} visible={false}>
          <sphereGeometry args={[SPHERE_RADIUS * 1.2, 32, 32]} />
          <meshBasicMaterial transparent opacity={0} />
        </mesh>
      </group>

      <OrbitControls enableDamping dampingFactor={0.05} enableZoom={false} />
    </>
  )
}

// Rings scene - separate canvas for background rings
function RingsScene() {
  return (
    <>
      <ConcentricRings />
      <CenterLine />
    </>
  )
}


export function Scene() {
  const [animationMode, setAnimationMode] = useState<AnimationMode>('wave')
  const [globalScale, setGlobalScale] = useState(1)
  const [targetPosition, setTargetPosition] = useState(() => new THREE.Vector3(0, 0, 0))
  const [emotion, setEmotion] = useState<Emotion>('neutral')
  const [unfold, setUnfold] = useState(0)

  // Loading state
  const [isLoaded, setIsLoaded] = useState(false)

  // Entrance animation - sphere emerges from light point
  const [entranceProgress, setEntranceProgress] = useState(0)

  // Breath modifier - LOW value = open (small faces, big gaps), HIGH value = closed
  const [breathAmount, setBreathAmount] = useState(0.3) // Start OPEN (low value)
  const breathRef = useRef({ current: 0.3, target: 1.0, lastBreath: 0, lastFlicker: 0 })

  // Shiver/ripple effect state
  const [shiverTime, setShiverTime] = useState<number | null>(null)
  const shiverRef = useRef({ lastShiver: 0 })

  // Entrance animation - triggered when loaded
  useEffect(() => {
    if (!isLoaded) return

    const ENTRANCE_DURATION = 2500 // 2.5 seconds to fully appear
    const startTime = Date.now()

    const animateEntrance = () => {
      const elapsed = Date.now() - startTime
      const progress = Math.min(1, elapsed / ENTRANCE_DURATION)
      // Ease out cubic for smooth deceleration
      const eased = 1 - Math.pow(1 - progress, 3)
      setEntranceProgress(eased)

      if (progress < 1) {
        requestAnimationFrame(animateEntrance)
      }
    }

    // Small delay before starting
    const timeout = setTimeout(() => {
      requestAnimationFrame(animateEntrance)
    }, 100)

    return () => clearTimeout(timeout)
  }, [isLoaded])

  useEffect(() => {
    let animationId: number
    const startTime = Date.now()
    const OPEN = 0.3 // Open state (small faces, big gaps)
    const CLOSED = 1.0 // Closed state (big faces, small gaps) - normal wave mode
    const INITIAL_CLOSE_TIME = 4000 // 4 sec to close initially

    const animate = () => {
      const now = Date.now()
      const elapsed = now - startTime
      const b = breathRef.current

      // Initial: start OPEN (0.3), smoothly go to CLOSED (1.0)
      if (elapsed < INITIAL_CLOSE_TIME) {
        const progress = elapsed / INITIAL_CLOSE_TIME
        b.target = OPEN + progress * (CLOSED - OPEN)
      } else {
        // Normal operation: mostly CLOSED (1.0 = normal wave)

        // Rare flicker (small quick variation)
        if (now - b.lastFlicker > 3000 && Math.random() > 0.995) {
          b.target = CLOSED - Math.random() * 0.15 // Slightly open
          b.lastFlicker = now
          setTimeout(() => { b.target = CLOSED }, 100 + Math.random() * 150)
        }

        // Very rare breath (every 15-30 sec average)
        if (now - b.lastBreath > 10000 && Math.random() > 0.998) {
          b.target = 0.5 + Math.random() * 0.2 // Open more (0.5-0.7)
          b.lastBreath = now
          setTimeout(() => { b.target = CLOSED }, 2000 + Math.random() * 1500)
        }

        // Shiver/ripple - TESTING: very frequent for evaluation
        const s = shiverRef.current
        if (now - s.lastShiver > 2000 && Math.random() > 0.7) {
          s.lastShiver = now
          setShiverTime(now)
          // Shiver lasts about 1.5 seconds
          setTimeout(() => setShiverTime(null), 1500)
        }
      }

      // Smooth lerp to target
      b.current += (b.target - b.current) * 0.03

      setBreathAmount(b.current)
      animationId = requestAnimationFrame(animate)
    }

    animate()
    return () => cancelAnimationFrame(animationId)
  }, [])

  // Handle sphere click - toggle unfold with smooth animation
  const unfoldAnimRef = useRef<number | null>(null)
  const handleSphereClick = useCallback(() => {
    // Cancel any running animation
    if (unfoldAnimRef.current) {
      cancelAnimationFrame(unfoldAnimRef.current)
    }

    const startValue = unfold
    const targetValue = unfold < 0.5 ? 1 : 0 // Toggle
    const startTime = Date.now()
    const duration = 1500 // 1.5 seconds

    const animateUnfold = () => {
      const elapsed = Date.now() - startTime
      const progress = Math.min(1, elapsed / duration)
      // Ease in-out cubic
      const eased = progress < 0.5
        ? 4 * progress * progress * progress
        : 1 - Math.pow(-2 * progress + 2, 3) / 2

      if (progress >= 1) {
        // Ensure we end exactly at target
        setUnfold(targetValue)
        unfoldAnimRef.current = null
      } else {
        const newValue = startValue + (targetValue - startValue) * eased
        setUnfold(newValue)
        unfoldAnimRef.current = requestAnimationFrame(animateUnfold)
      }
    }

    unfoldAnimRef.current = requestAnimationFrame(animateUnfold)
  }, [unfold])

  return (
    <div className="relative w-full h-screen" style={{ background: 'radial-gradient(ellipse at center, #1a1a1a 0%, #0a0a0a 50%, #000000 100%)' }}>
      {/* Background panel - BEHIND the sphere */}
      <div className="absolute top-40 bottom-40 left-20 right-20 bg-[#ff3060] pointer-events-none z-0" />

      {/* White border around entire frame - ON TOP of 3D */}
      <div className="absolute top-40 bottom-40 left-20 right-20 border-2 border-white pointer-events-none z-[15]" />

      {/* Center divider line */}
      <div className="absolute top-40 bottom-40 left-1/2 w-0.5 bg-white pointer-events-none z-[6]" />

      {/* Panel background LEFT - BEHIND diff growth */}
      <div
        className="absolute top-40 left-20 bottom-40 w-[calc(50%-5rem)] pointer-events-none z-[1]"
        style={{
          background: 'radial-gradient(circle at 0% 50%, rgba(150,20,50,0.9) 0%, rgba(200,35,65,0.8) 50%, rgba(255,48,96,0.7) 100%)'
        }}
      />

      {/* Panel background RIGHT - BEHIND sphere */}
      <div
        className="absolute top-40 right-20 bottom-40 w-[calc(50%-5rem)] pointer-events-none z-[5]"
        style={{
          background: 'radial-gradient(circle at 100% 50%, rgba(150,20,50,0.9) 0%, rgba(200,35,65,0.8) 50%, rgba(255,48,96,0.7) 100%)'
        }}
      />


      {/* Differential growth - left panel */}
      <div className="absolute top-40 left-20 bottom-40 w-[calc(50%-5rem)] pointer-events-none z-[6]">
        <DifferentialGrowth className="absolute inset-0" />
      </div>

      {/* Photo placeholder - ABOVE the sphere */}
      <div className="absolute top-40 left-20 bottom-40 w-[calc(50%-5rem)] pointer-events-none z-20">
        {/* Photo goes here */}
      </div>

      {/* Text content RIGHT - IN FRONT of sphere - fades out when unfolded */}
      <div
        className="absolute top-40 right-20 bottom-40 w-[calc(50%-5rem)] pointer-events-none z-20 flex flex-col items-center justify-center transition-opacity duration-500"
        style={{ opacity: 1 - unfold }}
      >
        <div className="text-center">
          <img src="/logo.svg" alt="Logo" className="w-12 h-12 mx-auto mb-2 brightness-0 invert" />
          <h1 className="text-white text-5xl tracking-tight font-[family-name:var(--font-bbh-sans-bogle)]" style={{ textShadow: '0 0 30px rgba(150, 20, 40, 0.9), 0 0 60px rgba(120, 15, 30, 0.7)' }}>Dion Snoeijen</h1>
          <p className="text-white text-xl mt-1 font-medium font-[family-name:var(--font-geist-sans)]">digital craftsman</p>
        </div>
        <p className="absolute bottom-20 text-white text-lg tracking-[0.3em] font-light font-[family-name:var(--font-geist-sans)] uppercase">
          free · uncompromising · creative
        </p>
      </div>

      {/* Navigation - appears when sphere unfolds */}
      <nav
        className="absolute top-40 right-20 bottom-40 w-[calc(50%-5rem)] z-20 flex flex-col items-center justify-center transition-opacity duration-500"
        style={{ opacity: unfold, pointerEvents: unfold > 0.5 ? 'auto' : 'none' }}
      >
        <ul className="flex flex-col gap-6 text-center">
          <li>
            <a href="/about" className="text-white text-4xl tracking-wide font-[family-name:var(--font-bbh-sans-bogle)] hover:opacity-70 transition-opacity">
              About Me
            </a>
          </li>
          <li>
            <a href="/work" className="text-white text-4xl tracking-wide font-[family-name:var(--font-bbh-sans-bogle)] hover:opacity-70 transition-opacity">
              Work
            </a>
          </li>
          <li>
            <a href="/contact" className="text-white text-4xl tracking-wide font-[family-name:var(--font-bbh-sans-bogle)] hover:opacity-70 transition-opacity">
              Contact
            </a>
          </li>
        </ul>
      </nav>

      {/* Preloader - shows while loading */}
      <div
        className="absolute inset-0 z-50 flex items-center justify-center pointer-events-none transition-opacity duration-700"
        style={{ opacity: isLoaded ? 0 : 1 }}
      >
        <div className="relative">
          <div
            className="w-8 h-8 rounded-full"
            style={{
              background: 'radial-gradient(circle, #ff3060 0%, transparent 70%)',
              animation: 'pulse 1.5s ease-in-out infinite',
            }}
          />
        </div>
        <style jsx>{`
          @keyframes pulse {
            0%, 100% { transform: scale(1); opacity: 0.6; }
            50% { transform: scale(1.5); opacity: 1; }
          }
        `}</style>
      </div>

      {/* Background Canvas - Rings (disabled for now, can reuse later)
      <div className="absolute top-40 bottom-40 left-20 right-20 overflow-hidden z-[5]">
        <Canvas
          className="w-full h-full"
          camera={{ position: [0, 0, 5], fov: 50 }}
          gl={{ antialias: true }}
        >
          <Suspense fallback={null}>
            <RingsScene />
          </Suspense>
        </Canvas>
      </div>
      */}

      {/* Foreground Canvas - Sphere (fullscreen for unfolding) */}
      <div className="absolute inset-0 z-10">
        <Canvas
          className="w-full h-full"
          camera={{ position: [0, 0, 4], fov: 45 }}
          gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping }}
          onCreated={() => setIsLoaded(true)}
        >
          <Suspense fallback={null}>
            <SceneContent
              animationMode={animationMode}
              globalScale={globalScale}
              lightColor={LIGHT_COLOR}
              lightIntensity={LIGHT_INTENSITY}
              showLightRays={true}
              targetPosition={targetPosition}
              emotion={emotion}
              unfold={unfold}
              breathAmount={breathAmount}
              shiverTime={shiverTime}
              entranceProgress={entranceProgress}
              onSphereClick={handleSphereClick}
            />

            {/* Post-processing effects */}
            <EffectComposer>
              <Bloom
                intensity={1.5}
                luminanceThreshold={0.1}
                luminanceSmoothing={0.9}
                mipmapBlur
              />
            </EffectComposer>
          </Suspense>
        </Canvas>
      </div>

    </div>
  )
}
