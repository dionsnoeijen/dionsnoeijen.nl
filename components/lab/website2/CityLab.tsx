// @ts-nocheck
'use client'

import { Canvas, useFrame } from '@react-three/fiber'
import { OrbitControls, Stats } from '@react-three/drei'
import { Suspense, useMemo, useRef } from 'react'
import * as THREE from 'three'

// Seeded random for reproducible results
function seededRandom(seed: number) {
  const x = Math.sin(seed) * 10000
  return x - Math.floor(x)
}

// Tower configuration type
interface TowerConfig {
  baseWidth: number
  baseDepth: number
  floors: number
  floorHeight: number
  taperFactor: number // How much it narrows per floor (0-1)
  hasAntenna: boolean
  hasLedges: boolean
  seed: number
}

// Generate a single procedural tower
function Tower({ config, position }: { config: TowerConfig; position: [number, number, number] }) {
  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry()
    const vertices: number[] = []
    const indices: number[] = []
    const normals: number[] = []

    let vertexOffset = 0
    const rand = (i: number) => seededRandom(config.seed + i)

    let currentWidth = config.baseWidth
    let currentDepth = config.baseDepth
    let currentY = 0

    // Build floors
    for (let floor = 0; floor < config.floors; floor++) {
      const floorHeight = config.floorHeight * (0.8 + rand(floor * 100) * 0.4)
      const nextWidth = currentWidth * (1 - config.taperFactor * rand(floor * 200))
      const nextDepth = currentDepth * (1 - config.taperFactor * rand(floor * 300))

      // Add ledge occasionally
      const hasLedge = config.hasLedges && rand(floor * 400) > 0.7 && floor > 0
      const ledgeSize = hasLedge ? 0.15 : 0

      const hw = currentWidth / 2
      const hd = currentDepth / 2
      const nhw = nextWidth / 2
      const nhd = nextDepth / 2
      const nextY = currentY + floorHeight

      // Front face
      vertices.push(
        -hw - ledgeSize, currentY, hd + ledgeSize,
        hw + ledgeSize, currentY, hd + ledgeSize,
        hw + ledgeSize, nextY, hd + ledgeSize,
        -hw - ledgeSize, nextY, hd + ledgeSize
      )
      indices.push(
        vertexOffset, vertexOffset + 1, vertexOffset + 2,
        vertexOffset, vertexOffset + 2, vertexOffset + 3
      )
      for (let i = 0; i < 4; i++) normals.push(0, 0, 1)
      vertexOffset += 4

      // Back face
      vertices.push(
        hw + ledgeSize, currentY, -hd - ledgeSize,
        -hw - ledgeSize, currentY, -hd - ledgeSize,
        -hw - ledgeSize, nextY, -hd - ledgeSize,
        hw + ledgeSize, nextY, -hd - ledgeSize
      )
      indices.push(
        vertexOffset, vertexOffset + 1, vertexOffset + 2,
        vertexOffset, vertexOffset + 2, vertexOffset + 3
      )
      for (let i = 0; i < 4; i++) normals.push(0, 0, -1)
      vertexOffset += 4

      // Left face
      vertices.push(
        -hw - ledgeSize, currentY, -hd - ledgeSize,
        -hw - ledgeSize, currentY, hd + ledgeSize,
        -hw - ledgeSize, nextY, hd + ledgeSize,
        -hw - ledgeSize, nextY, -hd - ledgeSize
      )
      indices.push(
        vertexOffset, vertexOffset + 1, vertexOffset + 2,
        vertexOffset, vertexOffset + 2, vertexOffset + 3
      )
      for (let i = 0; i < 4; i++) normals.push(-1, 0, 0)
      vertexOffset += 4

      // Right face
      vertices.push(
        hw + ledgeSize, currentY, hd + ledgeSize,
        hw + ledgeSize, currentY, -hd - ledgeSize,
        hw + ledgeSize, nextY, -hd - ledgeSize,
        hw + ledgeSize, nextY, hd + ledgeSize
      )
      indices.push(
        vertexOffset, vertexOffset + 1, vertexOffset + 2,
        vertexOffset, vertexOffset + 2, vertexOffset + 3
      )
      for (let i = 0; i < 4; i++) normals.push(1, 0, 0)
      vertexOffset += 4

      // Top face (roof of this floor section)
      if (floor === config.floors - 1) {
        vertices.push(
          -nhw, nextY, nhd,
          nhw, nextY, nhd,
          nhw, nextY, -nhd,
          -nhw, nextY, -nhd
        )
        indices.push(
          vertexOffset, vertexOffset + 1, vertexOffset + 2,
          vertexOffset, vertexOffset + 2, vertexOffset + 3
        )
        for (let i = 0; i < 4; i++) normals.push(0, 1, 0)
        vertexOffset += 4
      }

      currentWidth = nextWidth
      currentDepth = nextDepth
      currentY = nextY
    }

    // Add antenna
    if (config.hasAntenna) {
      const antennaHeight = config.floorHeight * 2 * rand(999)
      const antennaWidth = 0.05
      const baseY = currentY
      const topY = currentY + antennaHeight

      // Simple antenna pole (4 sides)
      const aw = antennaWidth / 2

      // Front
      vertices.push(-aw, baseY, aw, aw, baseY, aw, aw, topY, aw, -aw, topY, aw)
      indices.push(vertexOffset, vertexOffset + 1, vertexOffset + 2, vertexOffset, vertexOffset + 2, vertexOffset + 3)
      for (let i = 0; i < 4; i++) normals.push(0, 0, 1)
      vertexOffset += 4

      // Back
      vertices.push(aw, baseY, -aw, -aw, baseY, -aw, -aw, topY, -aw, aw, topY, -aw)
      indices.push(vertexOffset, vertexOffset + 1, vertexOffset + 2, vertexOffset, vertexOffset + 2, vertexOffset + 3)
      for (let i = 0; i < 4; i++) normals.push(0, 0, -1)
      vertexOffset += 4

      // Left
      vertices.push(-aw, baseY, -aw, -aw, baseY, aw, -aw, topY, aw, -aw, topY, -aw)
      indices.push(vertexOffset, vertexOffset + 1, vertexOffset + 2, vertexOffset, vertexOffset + 2, vertexOffset + 3)
      for (let i = 0; i < 4; i++) normals.push(-1, 0, 0)
      vertexOffset += 4

      // Right
      vertices.push(aw, baseY, aw, aw, baseY, -aw, aw, topY, -aw, aw, topY, aw)
      indices.push(vertexOffset, vertexOffset + 1, vertexOffset + 2, vertexOffset, vertexOffset + 2, vertexOffset + 3)
      for (let i = 0; i < 4; i++) normals.push(1, 0, 0)
      vertexOffset += 4
    }

    geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
    geo.setIndex(indices)

    return geo
  }, [config])

  return (
    <mesh geometry={geometry} position={position}>
      <meshStandardMaterial
        color="#667788"
        roughness={0.5}
        metalness={0.2}
      />
    </mesh>
  )
}

// Generate random MASSIVE tower config
function randomTowerConfig(seed: number): TowerConfig {
  const rand = (i: number) => seededRandom(seed + i)

  // Massive scale - these are megastructures
  return {
    baseWidth: 20 + rand(1) * 80,      // 20-100 units wide
    baseDepth: 20 + rand(2) * 80,      // 20-100 units deep
    floors: Math.floor(20 + rand(3) * 100),  // 20-120 floors
    floorHeight: 8 + rand(4) * 12,     // 8-20 units per floor
    taperFactor: rand(5) * 0.08,       // Subtle taper
    hasAntenna: rand(6) > 0.5,
    hasLedges: rand(7) > 0.4,
    seed: seed
  }
}

// Sparse grid of MEGA towers
function CityGrid({ gridSize = 5, spacing = 300 }: { gridSize?: number; spacing?: number }) {
  const towers = useMemo(() => {
    const result: { config: TowerConfig; position: [number, number, number] }[] = []

    for (let x = 0; x < gridSize; x++) {
      for (let z = 0; z < gridSize; z++) {
        // Not every spot gets a tower - sparse distribution
        const seed = x * 1000 + z
        if (seededRandom(seed + 500) < 0.4) continue // 60% chance to skip

        const config = randomTowerConfig(seed)
        const posX = (x - gridSize / 2) * spacing + seededRandom(seed + 100) * spacing * 0.3
        const posZ = (z - gridSize / 2) * spacing + seededRandom(seed + 200) * spacing * 0.3

        result.push({
          config,
          position: [posX, 0, posZ]
        })
      }
    }

    return result
  }, [gridSize, spacing])

  return (
    <group>
      {towers.map((tower, i) => (
        <Tower key={i} config={tower.config} position={tower.position} />
      ))}
    </group>
  )
}

// Ground plane - massive
function Ground() {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
      <planeGeometry args={[5000, 5000]} />
      <meshStandardMaterial color="#334455" roughness={0.8} />
    </mesh>
  )
}

// Main scene - simplified for testing
function CityScene() {
  const testConfig: TowerConfig = {
    baseWidth: 2,
    baseDepth: 2,
    floors: 10,
    floorHeight: 1,
    taperFactor: 0.05,
    hasAntenna: true,
    hasLedges: true,
    seed: 42
  }

  return (
    <>
      <ambientLight intensity={1} />
      <directionalLight position={[5, 10, 5]} intensity={1.5} />

      {/* Simple ground */}
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[50, 50]} />
        <meshStandardMaterial color="#333344" />
      </mesh>

      {/* One test tower */}
      <Tower config={testConfig} position={[0, 0, 0]} />

      <OrbitControls />
      <Stats />
      <axesHelper args={[10]} />
    </>
  )
}

export function CityLab() {
  return (
    <div className="w-full h-screen">
      <Canvas
        camera={{ position: [15, 15, 15], fov: 50 }}
        gl={{ antialias: true }}
      >
        <color attach="background" args={['#1a1a2e']} />
        <Suspense fallback={null}>
          <CityScene />
        </Suspense>
      </Canvas>
    </div>
  )
}
