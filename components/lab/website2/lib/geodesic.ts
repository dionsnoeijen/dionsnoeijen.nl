// @ts-nocheck
import * as THREE from 'three'

export interface GeodesicFace {
  vertices: THREE.Vector3[]
  center: THREE.Vector3
  normal: THREE.Vector3
  type: 'hexagon' | 'pentagon'
  neighborIndices: number[] // indices of neighboring faces
  baseRadius: number // distance from center to vertices (for scaling calculations)
}

export interface ControlPoint {
  position: THREE.Vector3
  influence: number // radius of influence
  scale: number
  offset: THREE.Vector3
  twist: number // rotation around the normal
}

/**
 * Generates a geodesic sphere and extracts hexagonal/pentagonal faces
 * Uses the dual of a subdivided icosahedron
 */
export function generateGeodesicFaces(
  radius: number,
  subdivisions: number
): GeodesicFace[] {
  // Generate subdivided icosahedron
  const geometry = new THREE.IcosahedronGeometry(radius, subdivisions)
  const positions = geometry.attributes.position.array as Float32Array

  // Extract unique vertices
  const vertices: THREE.Vector3[] = []
  const vertexMap = new Map<string, number>()

  for (let i = 0; i < positions.length; i += 3) {
    const v = new THREE.Vector3(positions[i], positions[i + 1], positions[i + 2])
    const key = `${v.x.toFixed(6)},${v.y.toFixed(6)},${v.z.toFixed(6)}`

    if (!vertexMap.has(key)) {
      vertexMap.set(key, vertices.length)
      vertices.push(v)
    }
  }

  // Build adjacency: for each vertex, find all triangles it belongs to
  const vertexTriangles = new Map<number, Set<number>>()
  const triangles: number[][] = []

  for (let i = 0; i < positions.length; i += 9) {
    const tri: number[] = []
    for (let j = 0; j < 3; j++) {
      const v = new THREE.Vector3(
        positions[i + j * 3],
        positions[i + j * 3 + 1],
        positions[i + j * 3 + 2]
      )
      const key = `${v.x.toFixed(6)},${v.y.toFixed(6)},${v.z.toFixed(6)}`
      const idx = vertexMap.get(key)!
      tri.push(idx)

      if (!vertexTriangles.has(idx)) {
        vertexTriangles.set(idx, new Set())
      }
      vertexTriangles.get(idx)!.add(triangles.length)
    }
    triangles.push(tri)
  }

  // For each vertex, create a face from the centroids of surrounding triangles
  // This is the "dual" operation
  const faces: GeodesicFace[] = []
  const vertexToFaceIdx = new Map<number, number>() // map original vertex index to face index

  vertices.forEach((vertex, vertexIdx) => {
    const surroundingTriIndices = Array.from(vertexTriangles.get(vertexIdx) || [])
    if (surroundingTriIndices.length < 5) return

    // Calculate centroids of surrounding triangles
    const centroids = surroundingTriIndices.map((triIdx) => {
      const tri = triangles[triIdx]
      const centroid = new THREE.Vector3()
      tri.forEach((vIdx) => centroid.add(vertices[vIdx]))
      centroid.divideScalar(3)
      // Project to sphere surface
      centroid.normalize().multiplyScalar(radius)
      return centroid
    })

    // Sort centroids in circular order around the vertex
    const sortedCentroids = sortPointsCircularly(centroids, vertex)

    // Create the face
    const faceCenter = new THREE.Vector3()
    sortedCentroids.forEach((c) => faceCenter.add(c))
    faceCenter.divideScalar(sortedCentroids.length)

    const normal = faceCenter.clone().normalize()

    // Calculate base radius (average distance from center to vertices)
    const baseRadius = sortedCentroids.reduce((sum, v) => sum + v.distanceTo(faceCenter), 0) / sortedCentroids.length

    vertexToFaceIdx.set(vertexIdx, faces.length)

    faces.push({
      vertices: sortedCentroids,
      center: faceCenter,
      normal,
      type: sortedCentroids.length === 5 ? 'pentagon' : 'hexagon',
      neighborIndices: [], // Will be filled in next pass
      baseRadius,
    })
  })

  // Build neighbor relationships
  // Two faces are neighbors if their original vertices share a triangle
  vertices.forEach((_, vertexIdx) => {
    const faceIdx = vertexToFaceIdx.get(vertexIdx)
    if (faceIdx === undefined) return

    const face = faces[faceIdx]
    const myTriangles = vertexTriangles.get(vertexIdx)
    if (!myTriangles) return

    // Find all vertices that share a triangle with this vertex
    const neighborVertices = new Set<number>()
    myTriangles.forEach((triIdx) => {
      triangles[triIdx].forEach((vIdx) => {
        if (vIdx !== vertexIdx) {
          neighborVertices.add(vIdx)
        }
      })
    })

    // Convert to face indices
    neighborVertices.forEach((neighborVertexIdx) => {
      const neighborFaceIdx = vertexToFaceIdx.get(neighborVertexIdx)
      if (neighborFaceIdx !== undefined && neighborFaceIdx !== faceIdx) {
        if (!face.neighborIndices.includes(neighborFaceIdx)) {
          face.neighborIndices.push(neighborFaceIdx)
        }
      }
    })
  })

  geometry.dispose()
  return faces
}

/**
 * Get the gap points - positions where faces meet (original icosahedron vertices)
 * These are the points where light would shine through when faces scale down
 */
export function getGapPoints(radius: number, subdivisions: number): THREE.Vector3[] {
  const geometry = new THREE.IcosahedronGeometry(radius, subdivisions)
  const positions = geometry.attributes.position.array as Float32Array

  // Get unique vertices - these become the gap points
  const uniquePoints: THREE.Vector3[] = []
  const seen = new Set<string>()

  for (let i = 0; i < positions.length; i += 3) {
    const v = new THREE.Vector3(positions[i], positions[i + 1], positions[i + 2])
    const key = `${v.x.toFixed(4)},${v.y.toFixed(4)},${v.z.toFixed(4)}`

    if (!seen.has(key)) {
      seen.add(key)
      uniquePoints.push(v.normalize().multiplyScalar(radius))
    }
  }

  geometry.dispose()
  return uniquePoints
}

/**
 * Sort points in circular order around a center point
 */
function sortPointsCircularly(
  points: THREE.Vector3[],
  center: THREE.Vector3
): THREE.Vector3[] {
  const normal = center.clone().normalize()

  // Create a tangent basis
  const up = new THREE.Vector3(0, 1, 0)
  if (Math.abs(normal.dot(up)) > 0.99) {
    up.set(1, 0, 0)
  }
  const tangent1 = new THREE.Vector3().crossVectors(normal, up).normalize()
  const tangent2 = new THREE.Vector3().crossVectors(normal, tangent1).normalize()

  // Calculate angles
  const withAngles = points.map((p) => {
    const relative = p.clone().sub(center)
    const x = relative.dot(tangent1)
    const y = relative.dot(tangent2)
    return { point: p, angle: Math.atan2(y, x) }
  })

  withAngles.sort((a, b) => a.angle - b.angle)
  return withAngles.map((w) => w.point)
}

/**
 * Deformation parameters that can be applied per-face
 */
export interface FaceDeformation {
  scale: number
  offset: THREE.Vector3
  twist: number
}

/**
 * A function that calculates deformation for a face based on its properties
 */
export type DeformationFunction = (face: GeodesicFace) => FaceDeformation

/**
 * Apply control point deformations to a face
 */
export function applyControlPoints(
  face: GeodesicFace,
  controlPoints: ControlPoint[],
  globalScale: number = 1
): { vertices: THREE.Vector3[]; center: THREE.Vector3 } {
  let totalInfluence = 0
  let accumulatedScale = 0
  const accumulatedOffset = new THREE.Vector3()
  let accumulatedTwist = 0

  // Calculate combined influence from all control points
  controlPoints.forEach((cp) => {
    const distance = face.center.distanceTo(cp.position)
    if (distance < cp.influence) {
      // Smooth falloff using cosine interpolation
      const t = distance / cp.influence
      const weight = 0.5 * (1 + Math.cos(Math.PI * t))

      totalInfluence += weight
      accumulatedScale += cp.scale * weight
      accumulatedOffset.add(cp.offset.clone().multiplyScalar(weight))
      accumulatedTwist += cp.twist * weight
    }
  })

  // Normalize accumulated values
  const effectiveScale =
    totalInfluence > 0
      ? accumulatedScale / totalInfluence
      : 1
  const effectiveOffset =
    totalInfluence > 0
      ? accumulatedOffset.divideScalar(totalInfluence)
      : new THREE.Vector3()
  const effectiveTwist =
    totalInfluence > 0 ? accumulatedTwist / totalInfluence : 0

  // Apply transformations
  const newCenter = face.center.clone().add(effectiveOffset)

  // Create rotation matrix for twist
  const twistMatrix = new THREE.Matrix4().makeRotationAxis(
    face.normal,
    effectiveTwist
  )

  const newVertices = face.vertices.map((v) => {
    // Translate to origin (relative to center)
    const relative = v.clone().sub(face.center)

    // Apply twist rotation
    relative.applyMatrix4(twistMatrix)

    // Apply scale
    relative.multiplyScalar(effectiveScale * globalScale)

    // Translate back and apply offset
    return relative.add(newCenter)
  })

  return {
    vertices: newVertices,
    center: newCenter,
  }
}

/**
 * Apply a deformation function to a face - more flexible than control points
 */
export function applyDeformation(
  face: GeodesicFace,
  deformation: FaceDeformation,
  globalScale: number = 1
): { vertices: THREE.Vector3[]; center: THREE.Vector3 } {
  const { scale = 1, offset = new THREE.Vector3(0, 0, 0), twist = 0 } = deformation

  // Apply offset to center
  const newCenter = face.center.clone().add(offset)

  // Create rotation matrix for twist around the face normal
  const twistMatrix = new THREE.Matrix4().makeRotationAxis(face.normal, twist || 0)

  const newVertices = face.vertices.map((v) => {
    // Translate to origin (relative to original center)
    const relative = v.clone().sub(face.center)

    // Apply twist rotation
    relative.applyMatrix4(twistMatrix)

    // Apply scale
    relative.multiplyScalar(scale * globalScale)

    // Translate to new center position
    return relative.add(newCenter)
  })

  return {
    vertices: newVertices,
    center: newCenter,
  }
}

/**
 * Create a BufferGeometry for a single face
 */
export function createFaceGeometry(vertices: THREE.Vector3[]): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry()

  // Triangulate the face (fan triangulation from center)
  const center = new THREE.Vector3()
  vertices.forEach((v) => center.add(v))
  center.divideScalar(vertices.length)

  const positions: number[] = []
  const normals: number[] = []

  // Calculate face normal
  const normal = center.clone().normalize()

  for (let i = 0; i < vertices.length; i++) {
    const v1 = vertices[i]
    const v2 = vertices[(i + 1) % vertices.length]

    // Triangle: center, v1, v2
    positions.push(center.x, center.y, center.z)
    positions.push(v1.x, v1.y, v1.z)
    positions.push(v2.x, v2.y, v2.z)

    // Same normal for all vertices of the face
    for (let j = 0; j < 3; j++) {
      normals.push(normal.x, normal.y, normal.z)
    }
  }

  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))

  return geometry
}

/**
 * Create edge geometry for wireframe rendering of a face
 */
export function createFaceEdgeGeometry(vertices: THREE.Vector3[]): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry()
  const positions: number[] = []

  for (let i = 0; i < vertices.length; i++) {
    const v1 = vertices[i]
    const v2 = vertices[(i + 1) % vertices.length]
    positions.push(v1.x, v1.y, v1.z)
    positions.push(v2.x, v2.y, v2.z)
  }

  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  return geometry
}

/**
 * A gap point represents a vertex shared by exactly 3 faces.
 * When faces scale down, a triangular gap appears at this point.
 */
export interface GapPoint {
  // The original shared vertex position (before any face scaling)
  originalPosition: THREE.Vector3
  // Indices of the 3 faces that share this vertex
  faceIndices: [number, number, number]
  // Which vertex index within each face corresponds to this gap point
  vertexIndices: [number, number, number]
}

/**
 * Build a registry of gap points - vertices shared by exactly 3 faces.
 * These are the points where light shines through when faces scale down.
 */
export function buildGapPointRegistry(faces: GeodesicFace[]): GapPoint[] {
  // Map vertex position key to list of (faceIdx, vertexIdx) pairs
  const vertexMap = new Map<string, Array<{ faceIdx: number; vertexIdx: number }>>()

  faces.forEach((face, faceIdx) => {
    face.vertices.forEach((v, vertexIdx) => {
      const key = `${v.x.toFixed(5)},${v.y.toFixed(5)},${v.z.toFixed(5)}`
      if (!vertexMap.has(key)) {
        vertexMap.set(key, [])
      }
      vertexMap.get(key)!.push({ faceIdx, vertexIdx })
    })
  })

  const gapPoints: GapPoint[] = []

  vertexMap.forEach((entries, key) => {
    // Each shared vertex should be shared by exactly 3 faces
    if (entries.length === 3) {
      const [x, y, z] = key.split(',').map(parseFloat)
      gapPoints.push({
        originalPosition: new THREE.Vector3(x, y, z),
        faceIndices: [entries[0].faceIdx, entries[1].faceIdx, entries[2].faceIdx],
        vertexIndices: [entries[0].vertexIdx, entries[1].vertexIdx, entries[2].vertexIdx],
      })
    }
  })

  return gapPoints
}

/**
 * Flat layout data for a face when unfolded
 */
export interface FlatFaceLayout {
  faceIndex: number
  flatVertices: THREE.Vector3[] // 3D vertices in flat space (z=0)
  flatCenter: THREE.Vector3
  flatNormal: THREE.Vector3
}

/**
 * Find the shared edge between two neighboring faces.
 * Returns the two vertex positions that form the shared edge, or null if not neighbors.
 */
function findSharedEdge(
  face1: GeodesicFace,
  face2: GeodesicFace,
  tolerance: number = 0.001
): { v1: THREE.Vector3; v2: THREE.Vector3; idx1: [number, number]; idx2: [number, number] } | null {
  const sharedVertices: { v: THREE.Vector3; i1: number; i2: number }[] = []

  for (let i = 0; i < face1.vertices.length; i++) {
    const v1 = face1.vertices[i]
    for (let j = 0; j < face2.vertices.length; j++) {
      const v2 = face2.vertices[j]
      if (v1.distanceTo(v2) < tolerance) {
        sharedVertices.push({ v: v1.clone(), i1: i, i2: j })
        break
      }
    }
  }

  if (sharedVertices.length >= 2) {
    return {
      v1: sharedVertices[0].v,
      v2: sharedVertices[1].v,
      idx1: [sharedVertices[0].i1, sharedVertices[1].i1],
      idx2: [sharedVertices[0].i2, sharedVertices[1].i2],
    }
  }
  return null
}

/**
 * Unfold a face by rotating it around a shared edge to be coplanar with a reference plane.
 */
function unfoldFaceAlongEdge(
  face: GeodesicFace,
  edgeV1: THREE.Vector3,
  edgeV2: THREE.Vector3,
  parentFlatVertices: THREE.Vector3[],
  parentEdgeIdx: [number, number]
): THREE.Vector3[] {
  // Get the flat positions of the shared edge from the parent
  const flatEdgeV1 = parentFlatVertices[parentEdgeIdx[0]].clone()
  const flatEdgeV2 = parentFlatVertices[parentEdgeIdx[1]].clone()

  // Edge direction in flat space
  const flatEdgeDir = flatEdgeV2.clone().sub(flatEdgeV1).normalize()

  // Create a coordinate system for the flat plane
  const flatNormal = new THREE.Vector3(0, 0, 1)
  const flatPerp = new THREE.Vector3().crossVectors(flatNormal, flatEdgeDir).normalize()

  // Edge midpoint in both spaces
  const edgeMid3D = edgeV1.clone().add(edgeV2).multiplyScalar(0.5)
  const edgeMidFlat = flatEdgeV1.clone().add(flatEdgeV2).multiplyScalar(0.5)

  // For each vertex of the face, calculate its flat position
  const flatVertices: THREE.Vector3[] = []

  for (const v of face.vertices) {
    // Vector from edge midpoint to vertex in 3D
    const toVertex = v.clone().sub(edgeMid3D)

    // Project onto edge direction (along-edge component)
    const alongEdge = toVertex.dot(edgeV2.clone().sub(edgeV1).normalize())

    // Distance perpendicular to edge (we'll use the actual 3D distance for accuracy)
    const edgeDir3D = edgeV2.clone().sub(edgeV1).normalize()
    const projOnEdge = edgeDir3D.clone().multiplyScalar(alongEdge)
    const perpVector = toVertex.clone().sub(projOnEdge)
    const perpDist = perpVector.length()

    // Determine which side of the edge this vertex is on
    // Use cross product with face normal
    const crossTest = new THREE.Vector3().crossVectors(edgeDir3D, perpVector)
    const side = crossTest.dot(face.normal) > 0 ? 1 : -1

    // Calculate flat position
    const flatPos = edgeMidFlat.clone()
      .add(flatEdgeDir.clone().multiplyScalar(alongEdge))
      .add(flatPerp.clone().multiplyScalar(perpDist * side))

    flatPos.z = 0
    flatVertices.push(flatPos)
  }

  return flatVertices
}

/**
 * Calculate flat layout by unfolding faces along shared edges.
 * Uses BFS starting from face 0, unfolding each face along its shared edge with parent.
 */
export function calculateFlatLayout(faces: GeodesicFace[]): FlatFaceLayout[] {
  const layout: FlatFaceLayout[] = new Array(faces.length)
  const placed = new Set<number>()

  // Queue entries: { faceIdx, parentIdx }
  const queue: { faceIdx: number; parentIdx: number }[] = []

  // Start with face 0 - lay it flat at origin
  const startFace = faces[0]
  const startFlatVertices = flattenFaceAtOrigin(startFace)
  const startCenter = new THREE.Vector3()
  startFlatVertices.forEach(v => startCenter.add(v))
  startCenter.divideScalar(startFlatVertices.length)

  layout[0] = {
    faceIndex: 0,
    flatVertices: startFlatVertices,
    flatCenter: startCenter,
    flatNormal: new THREE.Vector3(0, 0, 1),
  }
  placed.add(0)

  // Add neighbors of face 0 to queue
  for (const neighborIdx of startFace.neighborIndices) {
    queue.push({ faceIdx: neighborIdx, parentIdx: 0 })
  }

  while (queue.length > 0) {
    const { faceIdx, parentIdx } = queue.shift()!

    if (placed.has(faceIdx)) continue

    const face = faces[faceIdx]
    const parentFace = faces[parentIdx]
    const parentLayout = layout[parentIdx]

    // Find the shared edge
    const sharedEdge = findSharedEdge(face, parentFace)
    if (!sharedEdge) {
      console.warn(`No shared edge found between faces ${faceIdx} and ${parentIdx}`)
      continue
    }

    // Unfold this face along the shared edge
    const flatVertices = unfoldFaceAlongEdge(
      face,
      sharedEdge.v1,
      sharedEdge.v2,
      parentLayout.flatVertices,
      sharedEdge.idx2 // indices in parent face
    )

    const flatCenter = new THREE.Vector3()
    flatVertices.forEach(v => flatCenter.add(v))
    flatCenter.divideScalar(flatVertices.length)

    layout[faceIdx] = {
      faceIndex: faceIdx,
      flatVertices,
      flatCenter,
      flatNormal: new THREE.Vector3(0, 0, 1),
    }
    placed.add(faceIdx)

    // Add unplaced neighbors to queue
    for (const neighborIdx of face.neighborIndices) {
      if (!placed.has(neighborIdx)) {
        queue.push({ faceIdx: neighborIdx, parentIdx: faceIdx })
      }
    }
  }

  // Center the entire layout
  const allCenters = layout.filter(l => l).map(l => l.flatCenter)
  const globalCenter = new THREE.Vector3()
  allCenters.forEach(c => globalCenter.add(c))
  globalCenter.divideScalar(allCenters.length)

  for (const l of layout) {
    if (l) {
      l.flatCenter.sub(globalCenter)
      for (const v of l.flatVertices) {
        v.sub(globalCenter)
      }
    }
  }

  return layout
}

/**
 * Flatten a face at the origin, preserving its shape.
 */
function flattenFaceAtOrigin(face: GeodesicFace): THREE.Vector3[] {
  // Project the face onto the XY plane while preserving distances
  const center = face.center.clone()
  const normal = face.normal.clone()

  // Create a rotation that aligns the face normal with +Z
  const targetNormal = new THREE.Vector3(0, 0, 1)
  const quaternion = new THREE.Quaternion().setFromUnitVectors(normal, targetNormal)

  const flatVertices: THREE.Vector3[] = []
  for (const v of face.vertices) {
    const relative = v.clone().sub(center)
    relative.applyQuaternion(quaternion)
    relative.z = 0 // Flatten to z=0
    flatVertices.push(relative)
  }

  return flatVertices
}

/**
 * Get the flat layout for a face.
 */
export function getFlatFaceLayout(
  layout: FlatFaceLayout[],
  faceIndex: number
): FlatFaceLayout | null {
  return layout[faceIndex] || null
}

/**
 * Interpolate face vertices between sphere position and flat position.
 * Now uses the pre-calculated flat vertices for accurate edge-based unfolding.
 */
export function lerpFaceVertices(
  face: GeodesicFace,
  flatLayout: FlatFaceLayout | null,
  unfold: number // 0 = sphere, 1 = flat
): { vertices: THREE.Vector3[]; center: THREE.Vector3; normal: THREE.Vector3 } {
  if (!flatLayout) {
    return {
      vertices: face.vertices.map(v => v.clone()),
      center: face.center.clone(),
      normal: face.normal.clone(),
    }
  }

  // Lerp each vertex individually from sphere position to flat position
  const lerpedVertices = face.vertices.map((sphereV, i) => {
    const flatV = flatLayout.flatVertices[i]
    if (!flatV) return sphereV.clone()
    return sphereV.clone().lerp(flatV, unfold)
  })

  // Calculate lerped center
  const lerpedCenter = new THREE.Vector3()
  lerpedVertices.forEach(v => lerpedCenter.add(v))
  lerpedCenter.divideScalar(lerpedVertices.length)

  // Lerp normal
  const flatNormal = new THREE.Vector3(0, 0, 1)
  const lerpedNormal = face.normal.clone().lerp(flatNormal, unfold).normalize()

  return {
    vertices: lerpedVertices,
    center: lerpedCenter,
    normal: lerpedNormal,
  }
}
