// @ts-nocheck
import * as THREE from 'three'
import { GeodesicFace } from './geodesic'

// Each face edge creates a quad (2 triangles = 6 vertices)
// Inner boundary = deformed face edge
// Outer boundary = extended outward

/**
 * Count total edges across all faces.
 * Each face contributes all its edges (hexagon=6, pentagon=5).
 */
export function countTotalEdges(faces: GeodesicFace[]): number {
  return faces.reduce((sum, face) => sum + face.vertices.length, 0)
}

/**
 * Create the god ray geometry - a connected mesh following all face edges.
 * When faces scale down, this forms the "light shell" in the gaps.
 */
export function createGodRayGeometry(totalEdgeCount: number): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry()
  const vertexCount = totalEdgeCount * 6 // 2 triangles * 3 vertices per edge

  // Pre-allocate arrays
  const positions = new Float32Array(vertexCount * 3)
  const alphas = new Float32Array(vertexCount)

  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('alpha', new THREE.Float32BufferAttribute(alphas, 1))

  return geometry
}

/**
 * Update the god ray geometry based on deformed face vertices.
 * Creates quads from each face edge extending outward.
 * Ray length is dynamic: smaller faces (more scaled down) = longer rays.
 */
export function updateGodRayGeometry(
  geometry: THREE.BufferGeometry,
  faces: GeodesicFace[],
  deformedVertices: Map<number, THREE.Vector3[]>,
  baseRayLength: number = 4,
  maxExtraLength: number = 6
): void {
  const positions = geometry.attributes.position.array as Float32Array
  const alphas = geometry.attributes.alpha.array as Float32Array

  let posIdx = 0
  let alphaIdx = 0

  faces.forEach((face, faceIdx) => {
    const vertices = deformedVertices.get(faceIdx) || face.vertices
    const numVerts = vertices.length

    // Calculate face center from deformed vertices
    const faceCenter = new THREE.Vector3()
    vertices.forEach(v => faceCenter.add(v))
    faceCenter.divideScalar(numVerts)

    // Calculate current scale: average distance from center to vertices / original baseRadius
    let avgDistance = 0
    vertices.forEach(v => avgDistance += v.distanceTo(faceCenter))
    avgDistance /= numVerts

    // Prevent division by zero
    const safeBaseRadius = Math.max(face.baseRadius, 0.001)
    const scale = Math.min(1, avgDistance / safeBaseRadius)

    // Ray length: smaller scale = longer rays
    // At scale=1: rayLength = baseRayLength
    // At scale=0: rayLength = baseRayLength + maxExtraLength
    const rayLength = baseRayLength + (1 - scale) * maxExtraLength

    // For each edge of this face
    for (let i = 0; i < numVerts; i++) {
      const next = (i + 1) % numVerts

      // Inner vertices (deformed face edge)
      const inner1 = vertices[i]
      const inner2 = vertices[next]

      // Outer vertices - extend OUTWARD from inner vertices along their direction
      // Use safe normalize to prevent NaN when vertex is at origin
      const len1 = inner1.length()
      const len2 = inner2.length()
      const dir1 = len1 > 0.001 ? inner1.clone().normalize() : new THREE.Vector3(0, 1, 0)
      const dir2 = len2 > 0.001 ? inner2.clone().normalize() : new THREE.Vector3(0, 1, 0)
      const outer1 = inner1.clone().add(dir1.multiplyScalar(rayLength))
      const outer2 = inner2.clone().add(dir2.multiplyScalar(rayLength))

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
    }
  })

  geometry.attributes.position.needsUpdate = true
  geometry.attributes.alpha.needsUpdate = true
}

/**
 * Create a shader material for the god rays with fade effect.
 */
export function createGodRayMaterial(
  color: THREE.Color | string,
  opacity: number = 0.8
): THREE.ShaderMaterial {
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
