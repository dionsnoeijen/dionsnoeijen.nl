// @ts-nocheck
'use client'

import { useRef, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import {
  generateGeodesicFaces,
  applyDeformation,
  createFaceEdgeGeometry,
  calculateFlatLayout,
  getFlatFaceLayout,
  lerpFaceVertices,
  type GeodesicFace,
  type FaceDeformation,
  type FlatFaceLayout,
} from '@/components/lab/website2/lib/geodesic'
import {
  countTotalEdges,
  createGodRayGeometry,
  updateGodRayGeometry,
  createGodRayMaterial,
} from '@/components/lab/website2/lib/godRays'
import {
  createPanelGeometry,
  updatePanelGeometry,
  type PanelConfig,
} from '@/components/lab/website2/lib/panelGeometry'
import {
  createGoldVeinMaterial,
  updateGoldVeinMaterial,
} from '@/components/lab/website2/lib/goldVeinShader'
import { createProceduralBumpMap } from '@/components/lab/website2/lib/proceduralBumpMap'

export type { FaceDeformation, GeodesicFace }

export interface HexSphereProps {
  radius?: number
  subdivisions?: number
  globalScale?: number
  wireframe?: boolean
  color?: string
  wireframeColor?: string
  getDeformation?: (face: GeodesicFace, time: number) => FaceDeformation
  preventOverlap?: boolean // Enable automatic scale limiting to prevent overlap
  overlapMargin?: number // Minimum gap between faces (0-1, as fraction of distance)
  showLightRays?: boolean // Show fake volumetric light rays through gaps
  lightRayColor?: string
  lightRayIntensity?: number
  showGoldVeins?: boolean // Show animated gold vein patterns on panels
  goldColor?: string
  velocity?: THREE.Vector3 // Movement velocity for gap-based deformation
  unfold?: number // 0 = sphere, 1 = fully unfolded flat
}

// Default deformation - no change
const defaultDeformation = (): FaceDeformation => ({
  scale: 1,
  offset: new THREE.Vector3(0, 0, 0),
  twist: 0,
})


export function HexSphere({
  radius = 2,
  subdivisions = 2,
  globalScale = 1,
  wireframe = false,
  color = '#4a9eff',
  wireframeColor = '#ffffff',
  getDeformation,
  preventOverlap = true,
  overlapMargin = 0.1,
  showLightRays = false,
  lightRayColor = '#ff6030',
  lightRayIntensity = 1,
  showGoldVeins = false,
  goldColor = '#ffd700',
  velocity,
  unfold = 0,
}: HexSphereProps) {
  const groupRef = useRef<THREE.Group>(null)
  const faceMeshRefs = useRef<Map<number, {
    mesh: THREE.Mesh | null
    line: THREE.LineSegments | null
    ray: THREE.Mesh | null
  }>>(new Map())

  // Store material refs for gold vein updates
  const materialsRef = useRef<Map<number, THREE.ShaderMaterial>>(new Map())

  // Generate faces once
  const faces = useMemo(
    () => generateGeodesicFaces(radius, subdivisions),
    [radius, subdivisions]
  )

  // Calculate flat layout for unfold animation
  const flatLayout = useMemo(
    () => calculateFlatLayout(faces),
    [faces]
  )

  // Count total edges for god ray geometry
  const totalEdgeCount = useMemo(
    () => countTotalEdges(faces),
    [faces]
  )

  // Create god ray geometry and material
  const godRayGeometry = useMemo(
    () => createGodRayGeometry(totalEdgeCount),
    [totalEdgeCount]
  )

  const godRayMaterial = useMemo(
    () => createGodRayMaterial(lightRayColor, lightRayIntensity * 0.5),
    [lightRayColor, lightRayIntensity]
  )

  // Ref for god ray mesh
  const godRayMeshRef = useRef<THREE.Mesh>(null)

  // Panel configuration for 3D beveled panels
  const panelConfig: PanelConfig = useMemo(() => ({
    edgeHeight: 0.06,
    bevelWidth: 0.25,
    bevelHeight: 0.03,
  }), [])

  // Animation loop
  useFrame((state) => {
    const time = state.clock.elapsedTime
    const deformFn = getDeformation || defaultDeformation

    // PASS 1: Calculate all deformations and new centers
    const deformations: FaceDeformation[] = []
    const newCenters: THREE.Vector3[] = []

    // Velocity-based gap deformation
    const speed = velocity ? velocity.length() : 0
    const velocityDir = velocity && speed > 0.001
      ? velocity.clone().normalize()
      : new THREE.Vector3(0, 0, 0)
    const gapStretchAmount = Math.min(speed * 15, 0.15) // How much gaps stretch

    faces.forEach((face) => {
      const deformation = deformFn(face, time)

      // Calculate velocity-based offset for gap stretching
      // Faces aligned with velocity spread apart, opposite faces compress
      if (speed > 0.001) {
        const faceDir = face.center.clone().normalize()
        const alignment = faceDir.dot(velocityDir) // -1 to 1

        // Create offset along face normal (outward/inward from sphere center)
        const gapOffset = face.normal.clone().multiplyScalar(alignment * gapStretchAmount)

        // Add to existing offset
        const newOffset = deformation.offset.clone().add(gapOffset)
        deformations.push({
          ...deformation,
          offset: newOffset,
        })
      } else {
        deformations.push(deformation)
      }

      newCenters.push(face.center.clone().add(deformations[deformations.length - 1].offset))
    })

    // PASS 2: Calculate maximum allowed scale for each face based on neighbor distances
    // Only constrain when faces would actually overlap (move closer than original)
    const maxScales: number[] = []

    if (preventOverlap) {
      faces.forEach((face, faceIdx) => {
        const myCenter = newCenters[faceIdx]
        const myBaseRadius = face.baseRadius
        let minAllowedScale = Infinity

        // Check distance to all neighbors
        face.neighborIndices.forEach((neighborIdx) => {
          const neighborCenter = newCenters[neighborIdx]
          const neighborFace = faces[neighborIdx]
          const neighborBaseRadius = neighborFace.baseRadius

          // Original distance between centers (at rest)
          const originalDistance = face.center.distanceTo(neighborFace.center)

          // Distance between centers after deformation
          const newDistance = myCenter.distanceTo(neighborCenter)

          // Calculate available space
          const combinedBaseRadii = myBaseRadius + neighborBaseRadius
          const availableSpace = newDistance * (1 - overlapMargin * 0.5)
          const maxScale = availableSpace / combinedBaseRadii

          // Smooth transition: blend based on how close we are to original distance
          // When newDistance >= originalDistance: no constraint (use large number)
          // When newDistance < originalDistance: gradually apply constraint
          const distanceRatio = newDistance / originalDistance
          // Smooth falloff using smoothstep-like curve
          const blendFactor = Math.max(0, Math.min(1, (1 - distanceRatio) * 2))
          // Blend between unconstrained (10) and constrained (maxScale)
          const smoothedMaxScale = 10 * (1 - blendFactor) + maxScale * blendFactor

          if (smoothedMaxScale < minAllowedScale) {
            minAllowedScale = smoothedMaxScale
          }
        })

        // Clamp to reasonable range
        maxScales.push(Math.max(0.1, minAllowedScale))
      })
    } else {
      // No overlap prevention - use requested scale
      faces.forEach(() => maxScales.push(Infinity))
    }

    // Map to collect deformed vertices for god ray updates
    const deformedVerticesMap = new Map<number, THREE.Vector3[]>()

    // PASS 3: Apply deformations with constrained scales (and unfold)
    faces.forEach((face, faceIdx) => {
      const refs = faceMeshRefs.current.get(faceIdx)
      const deformation = deformations[faceIdx]
      const maxScale = maxScales[faceIdx]

      // Constrain the scale
      const finalScale = Math.min(deformation.scale, maxScale)
      const constrainedDeformation: FaceDeformation = {
        ...deformation,
        scale: finalScale,
      }

      let vertices: THREE.Vector3[]
      let currentNormal: THREE.Vector3

      // Get flat layout for this face
      const faceFlat = getFlatFaceLayout(flatLayout, faceIdx)

      // Apply sphere deformation
      const sphereResult = applyDeformation(face, constrainedDeformation, globalScale)

      // Always use lerp - at unfold=0 it just returns sphere vertices
      const lerpResult = lerpFaceVertices(
        { ...face, vertices: sphereResult.vertices, center: sphereResult.center },
        faceFlat,
        unfold
      )

      // Add wave offset (scales to 0 when unfold is 0, so always safe to apply)
      const waveOffset = constrainedDeformation.offset.clone().multiplyScalar(unfold * 0.5)
      vertices = lerpResult.vertices.map(v => v.clone().add(waveOffset))
      // Smoothly interpolate normal based on unfold
      currentNormal = face.normal.clone().lerp(lerpResult.normal, unfold)

      // Store deformed vertices for god ray updates
      deformedVerticesMap.set(faceIdx, vertices)

      if (refs?.mesh) {
        updatePanelGeometry(refs.mesh.geometry, vertices, currentNormal, panelConfig)
      }

      if (refs?.line) {
        const posAttr = refs.line.geometry.attributes.position
        if (posAttr) {
          updateEdgeGeometry(posAttr.array as Float32Array, vertices)
          posAttr.needsUpdate = true
        }
      }

      // Update gold vein material time uniform
      if (showGoldVeins) {
        const material = materialsRef.current.get(faceIdx)
        if (material) {
          updateGoldVeinMaterial(material, time)
        }
      }
    })

    // Update god ray geometry - ray length is dynamic based on face scale
    // When closed: rays are tiny, when open: rays extend outward
    if (showLightRays && godRayGeometry) {
      updateGodRayGeometry(godRayGeometry, faces, deformedVerticesMap, 0.02, 2.5)
    }
  })

  // Create initial geometries - 3D panels with bevel
  const faceData = useMemo(() => {
    return faces.map((face) => {
      const deformation = defaultDeformation()
      const { vertices } = applyDeformation(face, deformation, globalScale)

      return {
        face,
        geometry: createPanelGeometry(vertices, face.normal, panelConfig),
        edgeGeometry: createFaceEdgeGeometry(vertices),
      }
    })
  }, [faces, globalScale, panelConfig])

  // Create panel material with normal map texture
  const panelMaterial = useMemo(() => {
    if (typeof window === 'undefined') return null
    const normalTexture = createProceduralBumpMap(256)
    const mat = new THREE.MeshStandardMaterial({
      color: color,
      metalness: 0.85,
      roughness: 0.4,
      side: THREE.DoubleSide,
      normalMap: normalTexture,
      normalScale: new THREE.Vector2(1.5, 1.5),
    })
    return mat
  }, [color])

  // Create gold vein materials for each face
  const goldVeinMaterials = useMemo(() => {
    if (!showGoldVeins) return []
    return faces.map((_, idx) => {
      const material = createGoldVeinMaterial({
        baseColor: color,
        goldColor: goldColor,
        visibility: 0,
      })
      materialsRef.current.set(idx, material)
      return material
    })
  }, [faces, showGoldVeins, color, goldColor])

  return (
    <group ref={groupRef}>
      {faceData.map((data, idx) => (
        <group key={idx}>
          {!wireframe && (
            <mesh
              ref={(mesh) => {
                const current = faceMeshRefs.current.get(idx) || { mesh: null, line: null, ray: null }
                current.mesh = mesh
                faceMeshRefs.current.set(idx, current)
              }}
              geometry={data.geometry}
              material={showGoldVeins ? goldVeinMaterials[idx] : panelMaterial || undefined}
            />
          )}
          <lineSegments
            ref={(line) => {
              const current = faceMeshRefs.current.get(idx) || { mesh: null, line: null, ray: null }
              current.line = line
              faceMeshRefs.current.set(idx, current)
            }}
            geometry={data.edgeGeometry}
          >
            <lineBasicMaterial color={wireframeColor} />
          </lineSegments>
        </group>
      ))}

      {/* God rays - volumetric light through gaps */}
      {showLightRays && (
        <mesh ref={godRayMeshRef} geometry={godRayGeometry} material={godRayMaterial} />
      )}
    </group>
  )
}

function updateEdgeGeometry(positions: Float32Array, vertices: THREE.Vector3[]) {
  let idx = 0
  for (let i = 0; i < vertices.length; i++) {
    const v1 = vertices[i]
    const v2 = vertices[(i + 1) % vertices.length]

    positions[idx++] = v1.x
    positions[idx++] = v1.y
    positions[idx++] = v1.z

    positions[idx++] = v2.x
    positions[idx++] = v2.y
    positions[idx++] = v2.z
  }
}

// ============================================
// Deformation helper functions
// ============================================

/**
 * Creates a smooth wave that travels across the sphere surface
 * Each face gets a continuous deformation based on its position
 */
export function createWaveDeformation(
  waveSpeed: number = 1,
  waveCount: number = 2,
  amplitude: number = 0.15,
  scaleAmplitude: number = 0.1
) {
  return (face: GeodesicFace, time: number): FaceDeformation => {
    // Use spherical coordinates of face center for wave phase
    const center = face.center
    const theta = Math.atan2(center.z, center.x) // longitude
    const phi = Math.acos(center.y / center.length()) // latitude

    // Create wave based on position
    const wavePhase = theta * waveCount + time * waveSpeed
    const wave = Math.sin(wavePhase)

    // Secondary wave for more organic feel
    const wave2 = Math.sin(phi * 3 + time * waveSpeed * 0.7) * 0.5

    const combinedWave = (wave + wave2) / 1.5

    // Offset along the normal (outward/inward)
    const offset = face.normal.clone().multiplyScalar(combinedWave * amplitude)

    // Scale variation - request larger scale, let overlap prevention handle it
    const scale = 1 + combinedWave * scaleAmplitude

    return {
      scale,
      offset,
      twist: 0,
    }
  }
}

/**
 * Creates a twist deformation of the entire sphere
 * The sphere itself gets twisted - top rotates one way, bottom the other
 */
export function createTwistDeformation(
  twistSpeed: number = 0.5,
  maxTwist: number = 1.2,
  scaleAmplitude: number = 0.05
) {
  return (face: GeodesicFace, time: number): FaceDeformation => {
    const center = face.center
    const radius = center.length()

    // Y position normalized to -1 to 1
    const yNorm = center.y / radius

    // Twist angle based on Y position - top and bottom twist opposite directions
    const twistAngle = yNorm * maxTwist * Math.sin(time * twistSpeed)

    // Calculate new position by rotating around Y axis
    const cosT = Math.cos(twistAngle)
    const sinT = Math.sin(twistAngle)

    const newX = center.x * cosT - center.z * sinT
    const newZ = center.x * sinT + center.z * cosT

    // The offset is the difference between new and original position
    const offset = new THREE.Vector3(
      newX - center.x,
      0,
      newZ - center.z
    )

    // Scale variation
    const scale = 1 + Math.sin(time * 0.8 + yNorm * Math.PI) * scaleAmplitude

    return {
      scale,
      offset,
      twist: 0,
    }
  }
}

/**
 * Creates a breathing/pulsing effect
 */
export function createBreathingDeformation(
  breathSpeed: number = 0.8,
  scaleMin: number = 0.85,
  scaleMax: number = 1.0
) {
  return (_face: GeodesicFace, time: number): FaceDeformation => {
    const breath = (Math.sin(time * breathSpeed) + 1) / 2 // 0 to 1
    const scale = scaleMin + breath * (scaleMax - scaleMin)

    return {
      scale,
      offset: new THREE.Vector3(0, 0, 0),
      twist: 0,
    }
  }
}

/**
 * Combines wave and twist for organic movement
 */
export function createOrganicDeformation(
  speed: number = 1
) {
  return (face: GeodesicFace, time: number): FaceDeformation => {
    const center = face.center
    const radius = center.length()
    const theta = Math.atan2(center.z, center.x)
    const phi = Math.acos(center.y / radius)
    const yNorm = center.y / radius

    // Traveling wave along surface
    const wave = Math.sin(theta * 2 + phi + time * speed) * 0.5 +
                 Math.sin(phi * 3 - time * speed * 0.6) * 0.3

    // Global twist deformation
    const twistAngle = yNorm * 0.4 * Math.sin(time * speed * 0.3)
    const cosT = Math.cos(twistAngle)
    const sinT = Math.sin(twistAngle)
    const twistOffsetX = center.x * cosT - center.z * sinT - center.x
    const twistOffsetZ = center.x * sinT + center.z * cosT - center.z

    // Combine wave (along normal) with twist (positional)
    const offset = face.normal.clone().multiplyScalar(wave * 0.1)
    offset.x += twistOffsetX
    offset.z += twistOffsetZ

    // Scale variation
    const scale = 1 + wave * 0.06

    return {
      scale,
      offset,
      twist: 0,
    }
  }
}

/**
 * Creates a bend deformation - the sphere bends like a flexible rod
 */
export function createBendDeformation(
  bendSpeed: number = 0.4,
  maxBend: number = 0.5
) {
  return (face: GeodesicFace, time: number): FaceDeformation => {
    const center = face.center
    const radius = center.length()
    const yNorm = center.y / radius

    // Bend amount varies with time
    const bendAmount = maxBend * Math.sin(time * bendSpeed)

    // Bend creates an arc - positions shift based on height
    // Higher points move more in X direction
    const bendOffset = yNorm * yNorm * bendAmount * Math.sign(yNorm)

    const offset = new THREE.Vector3(
      bendOffset * Math.cos(time * bendSpeed * 0.5),
      0,
      bendOffset * Math.sin(time * bendSpeed * 0.5)
    )

    return {
      scale: 1,
      offset,
      twist: 0,
    }
  }
}

/**
 * Opening effect - faces scale down and separate
 */
export function createOpeningDeformation(
  speed: number = 0.5,
  minScale: number = 0.4,
  maxScale: number = 0.95
) {
  return (face: GeodesicFace, time: number): FaceDeformation => {
    const breath = (Math.sin(time * speed) + 1) / 2 // 0 to 1
    const scale = minScale + breath * (maxScale - minScale)

    // Slight outward movement when opening
    const outward = (1 - breath) * 0.1
    const offset = face.normal.clone().multiplyScalar(outward)

    // Gentle rotation when open
    const twist = (1 - breath) * Math.sin(time * 0.3) * 0.2

    return {
      scale,
      offset,
      twist,
    }
  }
}

/**
 * Calculate the robot head base offset for a face (no animation, just shape)
 */
export function getRobotHeadOffset(
  face: GeodesicFace,
  boxiness: number = 0.6,
  taperAmount: number = 0.3
): THREE.Vector3 {
  const center = face.center
  const radius = center.length()

  // Normalize Y to -1 (bottom) to 1 (top)
  const yNorm = center.y / radius

  // Taper factor: 1 at top, (1 - taperAmount) at bottom
  const taperFactor = 1 - taperAmount * (1 - yNorm) * 0.5

  // Box deformation: push vertices toward cube corners
  const x = center.x / radius
  const y = center.y / radius
  const z = center.z / radius

  // Calculate the "box" position - push toward flat faces
  const absX = Math.abs(x)
  const absY = Math.abs(y)
  const absZ = Math.abs(z)
  const maxAbs = Math.max(absX, absY, absZ)

  // Blend between sphere normal and box normal
  const boxX = x / maxAbs
  const boxY = y / maxAbs
  const boxZ = z / maxAbs

  // Calculate offset to move toward box shape
  const targetX = boxX * radius * taperFactor
  const targetY = boxY * radius
  const targetZ = boxZ * radius * taperFactor

  return new THREE.Vector3(
    (targetX - center.x) * boxiness,
    (targetY - center.y) * boxiness * 0.7,
    (targetZ - center.z) * boxiness
  )
}

/**
 * Robot head deformation - transforms sphere into a boxy robot head shape
 * Tapered: narrower at bottom, wider at top
 */
export function createRobotHeadDeformation(
  boxiness: number = 0.6,
  taperAmount: number = 0.3,
  breathSpeed: number = 0.5,
  breathAmount: number = 0.03
) {
  return (face: GeodesicFace, time: number): FaceDeformation => {
    const offset = getRobotHeadOffset(face, boxiness, taperAmount)

    // Add subtle breathing
    const breath = Math.sin(time * breathSpeed) * breathAmount
    offset.add(face.normal.clone().multiplyScalar(breath))

    return {
      scale: 0.92,
      offset,
      twist: 0,
    }
  }
}

/**
 * Combines robot head base shape with another animation deformation
 */
export function createCombinedDeformation(
  animationFn: (face: GeodesicFace, time: number) => FaceDeformation,
  boxiness: number = 0.5,
  taperAmount: number = 0.25
) {
  return (face: GeodesicFace, time: number): FaceDeformation => {
    // Get robot head base offset
    const robotOffset = getRobotHeadOffset(face, boxiness, taperAmount)

    // Get animation deformation
    const animDeform = animationFn(face, time)

    // Combine offsets
    const combinedOffset = robotOffset.add(animDeform.offset)

    return {
      scale: animDeform.scale,
      offset: combinedOffset,
      twist: animDeform.twist,
    }
  }
}
