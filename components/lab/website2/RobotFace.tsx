// @ts-nocheck
'use client'

import { useRef, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import {
  Emotion,
  createFacePattern,
  BlinkState,
  initBlinkState,
  updateBlinkState,
  getBlinkClosed,
} from '@/components/lab/website2/lib/faceEmotions'

export interface RobotFaceProps {
  emotion?: Emotion
  glowColor?: string
  glowIntensity?: number
  position?: [number, number, number]
  scale?: number
}

// Create a filled hexagon geometry - pointy top orientation (vertex at top)
function createHexagonGeometry(radius: number): THREE.BufferGeometry {
  const safeRadius = Math.max(radius, 0.001) // Prevent zero/NaN
  const shape = new THREE.Shape()

  for (let i = 0; i <= 6; i++) {
    // Start at -PI/2 for pointy-top orientation (vertex at top)
    const angle = (i / 6) * Math.PI * 2 - Math.PI / 2
    const x = Math.cos(angle) * safeRadius
    const y = Math.sin(angle) * safeRadius

    if (i === 0) {
      shape.moveTo(x, y)
    } else {
      shape.lineTo(x, y)
    }
  }
  shape.closePath()

  return new THREE.ShapeGeometry(shape)
}

// Create hexagon outline geometry - pointy top orientation
function createHexagonOutline(radius: number): THREE.BufferGeometry {
  const safeRadius = Math.max(radius, 0.001) // Prevent zero/NaN
  const points: THREE.Vector3[] = []
  for (let i = 0; i <= 6; i++) {
    // Start at -PI/2 for pointy-top orientation (vertex at top)
    const angle = (i / 6) * Math.PI * 2 - Math.PI / 2
    points.push(new THREE.Vector3(
      Math.cos(angle) * safeRadius,
      Math.sin(angle) * safeRadius,
      0
    ))
  }
  const geometry = new THREE.BufferGeometry().setFromPoints(points)
  geometry.computeBoundingSphere()
  return geometry
}

interface HexPosition {
  x: number
  y: number
  z: number
  gridX: number
  gridY: number
  hexRadius: number
}

interface BoundaryEdge {
  v1: THREE.Vector3
  v2: THREE.Vector3
}

// Collect all boundary edges of the hex grid
function collectBoundaryEdges(
  width: number,
  height: number,
  curveRadius: number = 2.5
): BoundaryEdge[] {
  const cols = 48
  const rows = 48
  const cornerSize = 9

  // Calculate hex size (same as in generateHexGrid)
  const hexRadius = Math.min(width / (cols * 1.75), height / (rows * 1.55)) * 0.85
  const horizSpacing = hexRadius * 1.73
  const vertSpacing = hexRadius * 1.5
  const gridWidth = (cols - 1) * horizSpacing + horizSpacing * 0.5
  const gridHeight = (rows - 1) * vertSpacing

  // Helper to check if a cell is in a corner
  const isInCorner = (col: number, row: number): boolean => {
    if (col + row < cornerSize) return true
    if ((cols - 1 - col) + row < cornerSize) return true
    if (col + (rows - 1 - row) < cornerSize) return true
    if ((cols - 1 - col) + (rows - 1 - row) < cornerSize) return true
    return false
  }

  // Helper to check if a cell exists
  const cellExists = (col: number, row: number): boolean => {
    if (col < 0 || col >= cols || row < 0 || row >= rows) return false
    return !isInCorner(col, row)
  }

  // Get hex center position
  const getHexCenter = (col: number, row: number): { x: number; y: number; z: number } => {
    const rowOffset = (row % 2) * (horizSpacing * 0.5)
    const x = col * horizSpacing + rowOffset - gridWidth / 2
    const y = (rows - 1 - row) * vertSpacing - gridHeight / 2
    const distSq = x * x + y * y
    const maxDistSq = curveRadius * curveRadius
    const z = distSq < maxDistSq ? curveRadius - Math.sqrt(maxDistSq - distSq) : 0
    return { x, y, z }
  }

  // Get the 6 neighbors for a hex cell (pointy-top orientation)
  const getNeighbors = (col: number, row: number): [number, number][] => {
    const isOddRow = row % 2 === 1
    if (isOddRow) {
      return [
        [col, row - 1],     // 0: top-left
        [col + 1, row - 1], // 1: top-right
        [col + 1, row],     // 2: right
        [col + 1, row + 1], // 3: bottom-right
        [col, row + 1],     // 4: bottom-left
        [col - 1, row],     // 5: left
      ]
    } else {
      return [
        [col - 1, row - 1], // 0: top-left
        [col, row - 1],     // 1: top-right
        [col + 1, row],     // 2: right
        [col, row + 1],     // 3: bottom-right
        [col - 1, row + 1], // 4: bottom-left
        [col - 1, row],     // 5: left
      ]
    }
  }

  // Get the two vertices that form an edge of the hexagon
  const getEdgeVertices = (centerX: number, centerY: number, centerZ: number, edgeIndex: number): [THREE.Vector3, THREE.Vector3] => {
    const r = hexRadius * 0.88
    const v1Index = edgeIndex
    const v2Index = (edgeIndex + 1) % 6

    const angle1 = (v1Index / 6) * Math.PI * 2 - Math.PI / 2
    const angle2 = (v2Index / 6) * Math.PI * 2 - Math.PI / 2

    return [
      new THREE.Vector3(
        centerX + Math.cos(angle1) * r,
        centerY + Math.sin(angle1) * r,
        -centerZ + 0.002
      ),
      new THREE.Vector3(
        centerX + Math.cos(angle2) * r,
        centerY + Math.sin(angle2) * r,
        -centerZ + 0.002
      ),
    ]
  }

  // Collect all boundary edges
  const boundaryEdges: BoundaryEdge[] = []

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      if (!cellExists(col, row)) continue

      const center = getHexCenter(col, row)
      const neighbors = getNeighbors(col, row)

      for (let edgeIdx = 0; edgeIdx < 6; edgeIdx++) {
        const [nc, nr] = neighbors[edgeIdx]
        if (!cellExists(nc, nr)) {
          const [v1, v2] = getEdgeVertices(center.x, center.y, center.z, edgeIdx)
          boundaryEdges.push({ v1, v2 })
        }
      }
    }
  }

  return boundaryEdges
}

// Create ribbon geometry from boundary edges - quads extending outward with alpha fade
function createBorderRibbonGeometry(
  boundaryEdges: BoundaryEdge[],
  ribbonWidth: number = 0.3
): THREE.BufferGeometry {
  const vertexCount = boundaryEdges.length * 6 // 2 triangles per edge = 6 vertices
  const positions = new Float32Array(vertexCount * 3)
  const alphas = new Float32Array(vertexCount)

  let posIdx = 0
  let alphaIdx = 0

  boundaryEdges.forEach((edge) => {
    const inner1 = edge.v1
    const inner2 = edge.v2

    // Outer vertices: extend FORWARD (positive Z direction, toward camera)
    const outer1 = inner1.clone()
    outer1.z += ribbonWidth
    const outer2 = inner2.clone()
    outer2.z += ribbonWidth

    // Triangle 1: inner1, outer1, inner2
    positions[posIdx++] = inner1.x
    positions[posIdx++] = inner1.y
    positions[posIdx++] = inner1.z
    alphas[alphaIdx++] = 1.0

    positions[posIdx++] = outer1.x
    positions[posIdx++] = outer1.y
    positions[posIdx++] = outer1.z
    alphas[alphaIdx++] = 0.0

    positions[posIdx++] = inner2.x
    positions[posIdx++] = inner2.y
    positions[posIdx++] = inner2.z
    alphas[alphaIdx++] = 1.0

    // Triangle 2: inner2, outer1, outer2
    positions[posIdx++] = inner2.x
    positions[posIdx++] = inner2.y
    positions[posIdx++] = inner2.z
    alphas[alphaIdx++] = 1.0

    positions[posIdx++] = outer1.x
    positions[posIdx++] = outer1.y
    positions[posIdx++] = outer1.z
    alphas[alphaIdx++] = 0.0

    positions[posIdx++] = outer2.x
    positions[posIdx++] = outer2.y
    positions[posIdx++] = outer2.z
    alphas[alphaIdx++] = 0.0
  })

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('alpha', new THREE.Float32BufferAttribute(alphas, 1))
  geometry.computeBoundingSphere()

  return geometry
}

// Create shader material for ribbon glow (same technique as god rays)
function createRibbonMaterial(color: string, opacity: number = 0.8): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
    },
    vertexShader: `
      attribute float alpha;
      varying float vAlpha;
      void main() {
        vAlpha = alpha;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying float vAlpha;
      void main() {
        gl_FragColor = vec4(uColor, uOpacity * vAlpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  })
}

// Generate a centered hex grid with rounded corners and curved surface
function generateHexGrid(
  width: number,
  height: number,
  curveRadius: number = 2.5 // Radius of the sphere the screen wraps around
): HexPosition[] {
  const positions: HexPosition[] = []

  const cols = 48
  const rows = 48
  const cornerSize = 9 // How many cells to cut from corners

  // Calculate hex size to fit grid in screen
  const hexRadius = Math.min(width / (cols * 1.75), height / (rows * 1.55)) * 0.85
  const horizSpacing = hexRadius * 1.73
  const vertSpacing = hexRadius * 1.5

  // Total grid dimensions (account for row offset)
  const gridWidth = (cols - 1) * horizSpacing + horizSpacing * 0.5
  const gridHeight = (rows - 1) * vertSpacing

  // Helper to check if a cell is in a corner
  const isInCorner = (col: number, row: number): boolean => {
    // Top-left corner
    if (col + row < cornerSize) return true
    // Top-right corner
    if ((cols - 1 - col) + row < cornerSize) return true
    // Bottom-left corner
    if (col + (rows - 1 - row) < cornerSize) return true
    // Bottom-right corner
    if ((cols - 1 - col) + (rows - 1 - row) < cornerSize) return true
    return false
  }

  for (let row = 0; row < rows; row++) {
    // Alternate row offset for hex pattern
    const rowOffset = (row % 2) * (horizSpacing * 0.5)

    for (let col = 0; col < cols; col++) {
      // Skip corner hexagons
      if (isInCorner(col, row)) continue

      // Center the grid: offset by half grid size
      const x = col * horizSpacing + rowOffset - gridWidth / 2
      // Y goes from top to bottom (row 0 = top of face)
      const y = (rows - 1 - row) * vertSpacing - gridHeight / 2

      // Calculate z-offset to follow spherical curve
      // z = R - sqrt(R^2 - x^2 - y^2) gives inward curve
      const distSq = x * x + y * y
      const maxDistSq = curveRadius * curveRadius
      // Clamp to prevent NaN from sqrt of negative
      const z = distSq < maxDistSq
        ? curveRadius - Math.sqrt(maxDistSq - distSq)
        : 0

      positions.push({
        x, y, z,
        gridX: col,
        gridY: row,
        hexRadius,
      })
    }
  }

  return positions
}

export function RobotFace({
  emotion = 'neutral',
  glowColor = '#ff3060',
  position = [0, 0.1, 1.35],
  scale = 1,
}: RobotFaceProps) {
  const groupRef = useRef<THREE.Group>(null)
  const blinkStateRef = useRef<BlinkState>(initBlinkState())
  const lastTimeRef = useRef<number>(0)
  const currentEmotionRef = useRef<Emotion>(emotion)

  const screenWidth = 2.4 * scale
  const screenHeight = 1.6 * scale

  // Generate hex grid (centered, 16x16)
  const hexPositions = useMemo(() => {
    return generateHexGrid(screenWidth, screenHeight)
  }, [screenWidth, screenHeight])

  // Get hex radius from first position
  const hexRadius = hexPositions[0]?.hexRadius || 0.05

  // Create shared filled hex geometry
  const hexFillGeometry = useMemo(() => createHexagonGeometry(hexRadius * 0.82), [hexRadius])

  // Create shared outline geometry (slightly larger)
  const hexOutlineGeometry = useMemo(() => createHexagonOutline(hexRadius * 0.85), [hexRadius])

  // Shared outline material
  const outlineMaterial = useMemo(() => {
    return new THREE.LineBasicMaterial({
      color: glowColor,
      transparent: true,
      opacity: 0.5,
      toneMapped: false,
    })
  }, [glowColor])

  // Border ribbon geometry - quads extending outward with alpha fade
  const borderRibbonGeometry = useMemo(() => {
    const boundaryEdges = collectBoundaryEdges(screenWidth, screenHeight)
    return createBorderRibbonGeometry(boundaryEdges, 0.25)
  }, [screenWidth, screenHeight])

  // Ribbon material with additive blending (god ray style)
  const borderRibbonMaterial = useMemo(() => {
    return createRibbonMaterial(glowColor, 0.7)
  }, [glowColor])

  // Animation loop - traverse scene graph to update materials directly
  useFrame((state) => {
    const time = state.clock.elapsedTime
    const deltaTime = time - lastTimeRef.current
    lastTimeRef.current = time

    if (!groupRef.current) return

    // Update blink state
    blinkStateRef.current = updateBlinkState(blinkStateRef.current, time, deltaTime)
    const eyesClosed = getBlinkClosed(blinkStateRef.current)

    // Get face pattern
    const pattern = createFacePattern(currentEmotionRef.current, eyesClosed)

    const pulse = 1 + Math.sin(time * 2) * 0.1

    // Traverse children and update materials directly
    let hexIndex = 0
    groupRef.current.children.forEach((child) => {
      if (child instanceof THREE.Group) {
        // This is a hex group containing fill mesh and outline
        const fillMesh = child.children.find(c => c instanceof THREE.Mesh) as THREE.Mesh | undefined

        if (fillMesh && hexIndex < hexPositions.length) {
          const pos = hexPositions[hexIndex]
          const patternY = pos.gridY
          const patternX = pos.gridX
          const isLit = pattern[patternY]?.[patternX] === 1

          const material = fillMesh.material as THREE.MeshBasicMaterial
          if (material) {
            if (isLit) {
              material.color.set(glowColor)
              material.opacity = 1.0 * pulse
            } else {
              material.color.set('#0a0a15')
              material.opacity = 0.7
            }
          }

          hexIndex++
        }
      }
    })
  })

  // Update emotion ref when prop changes
  if (emotion !== currentEmotionRef.current) {
    currentEmotionRef.current = emotion
  }

  return (
    <group ref={groupRef} position={position}>
      {/* Glowing border ribbon - extends outward with fade */}
      <mesh geometry={borderRibbonGeometry} material={borderRibbonMaterial} />

      {/* Hexagon grid - curved surface */}
      {hexPositions.map((pos, i) => (
        <group
          key={i}
          position={[pos.x, pos.y, -pos.z]}
        >
          {/* Fill */}
          <mesh geometry={hexFillGeometry}>
            <meshBasicMaterial
              color="#0a0a15"
              transparent
              opacity={0.7}
              toneMapped={false}
              side={THREE.DoubleSide}
            />
          </mesh>
          {/* Outline */}
          <line
            geometry={hexOutlineGeometry}
            material={outlineMaterial}
            position={[0, 0, 0.001]}
          />
        </group>
      ))}
    </group>
  )
}
