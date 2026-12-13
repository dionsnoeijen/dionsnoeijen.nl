// @ts-nocheck
import * as THREE from 'three'

export interface PanelConfig {
  edgeHeight: number    // Height of vertical edge (0.05 - 0.15)
  bevelWidth: number    // How far bevel goes inward (0.1 - 0.3, as fraction of face radius)
  bevelHeight: number   // Additional height of bevel top (0.02 - 0.08)
}

const DEFAULT_CONFIG: PanelConfig = {
  edgeHeight: 0.08,
  bevelWidth: 0.2,
  bevelHeight: 0.04,
}

/**
 * Create a 3D panel geometry from face vertices.
 * Structure: base ring → vertical edge → bevel → top center
 */
export function createPanelGeometry(
  vertices: THREE.Vector3[],
  faceNormal: THREE.Vector3,
  config: PanelConfig = DEFAULT_CONFIG
): THREE.BufferGeometry {
  const { edgeHeight, bevelWidth, bevelHeight } = config
  const numVerts = vertices.length

  // Calculate face center
  const center = new THREE.Vector3()
  vertices.forEach(v => center.add(v))
  center.divideScalar(numVerts)

  // Calculate rings
  const baseRing = vertices.map(v => v.clone())

  // Edge ring: move up along normal
  const edgeRing = vertices.map(v =>
    v.clone().add(faceNormal.clone().multiplyScalar(edgeHeight))
  )

  // Bevel ring: move inward toward center + up a bit more
  const bevelRing = vertices.map(v => {
    const toCenterVec = center.clone().sub(v)
    const dist = toCenterVec.length()
    // Safe normalize - prevent NaN when vertex is at center
    const toCenter = dist > 0.0001 ? toCenterVec.normalize() : new THREE.Vector3(0, 1, 0)
    const inward = toCenter.multiplyScalar(bevelWidth * dist)
    return v.clone()
      .add(faceNormal.clone().multiplyScalar(edgeHeight + bevelHeight))
      .add(inward)
  })

  // Top center: center point at full height
  const topCenter = center.clone()
    .add(faceNormal.clone().multiplyScalar(edgeHeight + bevelHeight))

  // Build geometry
  const positions: number[] = []
  const normals: number[] = []
  const uvs: number[] = []

  // Helper to add a triangle with UVs
  const addTriangle = (
    v1: THREE.Vector3, v2: THREE.Vector3, v3: THREE.Vector3,
    uv1: [number, number], uv2: [number, number], uv3: [number, number],
    n1?: THREE.Vector3, n2?: THREE.Vector3, n3?: THREE.Vector3
  ) => {
    // Calculate face normal if not provided
    const edge1 = v2.clone().sub(v1)
    const edge2 = v3.clone().sub(v1)
    const crossProd = edge1.cross(edge2)
    // Safe normalize - use fallback normal if cross product is zero
    const faceN = crossProd.length() > 0.0001 ? crossProd.normalize() : faceNormal.clone()

    const normal1 = n1 || faceN
    const normal2 = n2 || faceN
    const normal3 = n3 || faceN

    positions.push(v1.x, v1.y, v1.z)
    positions.push(v2.x, v2.y, v2.z)
    positions.push(v3.x, v3.y, v3.z)

    normals.push(normal1.x, normal1.y, normal1.z)
    normals.push(normal2.x, normal2.y, normal2.z)
    normals.push(normal3.x, normal3.y, normal3.z)

    uvs.push(uv1[0], uv1[1])
    uvs.push(uv2[0], uv2[1])
    uvs.push(uv3[0], uv3[1])
  }

  // Helper to add a quad (2 triangles) with UVs
  const addQuad = (
    v1: THREE.Vector3, v2: THREE.Vector3, v3: THREE.Vector3, v4: THREE.Vector3,
    uv1: [number, number], uv2: [number, number], uv3: [number, number], uv4: [number, number],
    n?: THREE.Vector3
  ) => {
    // v1--v2
    // |   |
    // v4--v3
    addTriangle(v1, v2, v3, uv1, uv2, uv3, n, n, n)
    addTriangle(v1, v3, v4, uv1, uv3, uv4, n, n, n)
  }

  for (let i = 0; i < numVerts; i++) {
    const next = (i + 1) % numVerts
    const u1 = i / numVerts
    const u2 = next / numVerts

    // 1. Vertical edge walls (base → edge)
    const edgeNormal = new THREE.Vector3()
      .subVectors(baseRing[i], center)
      .add(new THREE.Vector3().subVectors(baseRing[next], center))
      .normalize()

    addQuad(
      baseRing[i], baseRing[next], edgeRing[next], edgeRing[i],
      [u1, 0], [u2, 0], [u2, 0.33], [u1, 0.33],
      edgeNormal
    )

    // 2. Bevel walls (edge → bevel)
    // Calculate bevel normal (angled inward and up)
    const bevelNormal = new THREE.Vector3()
      .addVectors(
        edgeNormal,
        faceNormal.clone().multiplyScalar(0.5)
      )
      .normalize()

    addQuad(
      edgeRing[i], edgeRing[next], bevelRing[next], bevelRing[i],
      [u1, 0.33], [u2, 0.33], [u2, 0.66], [u1, 0.66],
      bevelNormal
    )

    // 3. Top face (bevel → center)
    addTriangle(
      bevelRing[i], bevelRing[next], topCenter,
      [u1, 0.66], [u2, 0.66], [0.5, 1.0],
      faceNormal, faceNormal, faceNormal
    )
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))

  return geometry
}

/**
 * Update panel geometry with new vertex positions (for animation).
 * Recalculates all rings based on deformed base vertices.
 */
export function updatePanelGeometry(
  geometry: THREE.BufferGeometry,
  vertices: THREE.Vector3[],
  faceNormal: THREE.Vector3,
  config: PanelConfig = DEFAULT_CONFIG
): void {
  const { edgeHeight, bevelWidth, bevelHeight } = config
  const numVerts = vertices.length
  const positions = geometry.attributes.position.array as Float32Array
  const normalsArr = geometry.attributes.normal.array as Float32Array

  // Calculate face center
  const center = new THREE.Vector3()
  vertices.forEach(v => center.add(v))
  center.divideScalar(numVerts)

  // Calculate rings
  const baseRing = vertices

  const edgeRing = vertices.map(v =>
    v.clone().add(faceNormal.clone().multiplyScalar(edgeHeight))
  )

  const bevelRing = vertices.map(v => {
    const toCenterVec = center.clone().sub(v)
    const dist = toCenterVec.length()
    // Safe normalize - prevent NaN when vertex is at center
    const toCenter = dist > 0.0001 ? toCenterVec.normalize() : new THREE.Vector3(0, 1, 0)
    const inward = toCenter.multiplyScalar(bevelWidth * dist)
    return v.clone()
      .add(faceNormal.clone().multiplyScalar(edgeHeight + bevelHeight))
      .add(inward)
  })

  const topCenter = center.clone()
    .add(faceNormal.clone().multiplyScalar(edgeHeight + bevelHeight))

  let posIdx = 0
  let normIdx = 0

  const setVertex = (v: THREE.Vector3) => {
    positions[posIdx++] = v.x
    positions[posIdx++] = v.y
    positions[posIdx++] = v.z
  }

  const setNormal = (n: THREE.Vector3) => {
    normalsArr[normIdx++] = n.x
    normalsArr[normIdx++] = n.y
    normalsArr[normIdx++] = n.z
  }

  for (let i = 0; i < numVerts; i++) {
    const next = (i + 1) % numVerts

    // Edge normal (pointing outward) - with safe normalize
    const edgeVec = new THREE.Vector3()
      .subVectors(baseRing[i], center)
      .add(new THREE.Vector3().subVectors(baseRing[next], center))
    const edgeNormal = edgeVec.length() > 0.0001 ? edgeVec.normalize() : faceNormal.clone()

    // Bevel normal (angled) - with safe normalize
    const bevelVec = new THREE.Vector3()
      .addVectors(edgeNormal, faceNormal.clone().multiplyScalar(0.5))
    const bevelNormal = bevelVec.length() > 0.0001 ? bevelVec.normalize() : faceNormal.clone()

    // 1. Vertical edge quad (2 triangles)
    // Triangle 1
    setVertex(baseRing[i]); setNormal(edgeNormal)
    setVertex(baseRing[next]); setNormal(edgeNormal)
    setVertex(edgeRing[next]); setNormal(edgeNormal)
    // Triangle 2
    setVertex(baseRing[i]); setNormal(edgeNormal)
    setVertex(edgeRing[next]); setNormal(edgeNormal)
    setVertex(edgeRing[i]); setNormal(edgeNormal)

    // 2. Bevel quad (2 triangles)
    // Triangle 1
    setVertex(edgeRing[i]); setNormal(bevelNormal)
    setVertex(edgeRing[next]); setNormal(bevelNormal)
    setVertex(bevelRing[next]); setNormal(bevelNormal)
    // Triangle 2
    setVertex(edgeRing[i]); setNormal(bevelNormal)
    setVertex(bevelRing[next]); setNormal(bevelNormal)
    setVertex(bevelRing[i]); setNormal(bevelNormal)

    // 3. Top face triangle
    setVertex(bevelRing[i]); setNormal(faceNormal)
    setVertex(bevelRing[next]); setNormal(faceNormal)
    setVertex(topCenter); setNormal(faceNormal)
  }

  geometry.attributes.position.needsUpdate = true
  geometry.attributes.normal.needsUpdate = true
}

/**
 * Calculate the number of triangles for a panel.
 */
export function getPanelTriangleCount(numVertices: number): number {
  // Per vertex: 2 (edge quad) + 2 (bevel quad) + 1 (top) = 5 triangles
  return numVertices * 5
}
