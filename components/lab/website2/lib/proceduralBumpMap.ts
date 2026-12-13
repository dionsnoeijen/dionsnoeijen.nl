// @ts-nocheck
import * as THREE from 'three'

/**
 * Creates a procedural normal map texture with industrial/scratchy surface
 */
export function createProceduralNormalMap(size: number = 256): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!

  // Create height map first
  const heightMap: number[][] = []
  for (let y = 0; y < size; y++) {
    heightMap[y] = []
    for (let x = 0; x < size; x++) {
      // Fine grain noise
      const fineNoise = (Math.random() - 0.5) * 0.4

      // Medium scratches
      const scratch1 = Math.sin(x * 0.3 + y * 0.1) * Math.sin(y * 0.2) * 0.3
      const scratch2 = Math.sin(x * 0.1 - y * 0.4) * Math.cos(x * 0.15) * 0.2

      // Larger bumps
      const bump = Math.sin(x * 0.08) * Math.sin(y * 0.08) * 0.25

      heightMap[y][x] = fineNoise + scratch1 + scratch2 + bump
    }
  }

  // Convert height map to normal map
  const imageData = ctx.getImageData(0, 0, size, size)
  const data = imageData.data
  const strength = 2.0

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4

      // Sample neighboring heights
      const left = heightMap[y][(x - 1 + size) % size]
      const right = heightMap[y][(x + 1) % size]
      const up = heightMap[(y - 1 + size) % size][x]
      const down = heightMap[(y + 1) % size][x]

      // Calculate normal from height differences
      const dx = (left - right) * strength
      const dy = (up - down) * strength

      // Normalize and convert to RGB (normal map format)
      const len = Math.sqrt(dx * dx + dy * dy + 1)
      const nx = dx / len
      const ny = dy / len
      const nz = 1 / len

      // Convert from -1,1 to 0,255
      data[idx] = Math.floor((nx * 0.5 + 0.5) * 255)     // R = X
      data[idx + 1] = Math.floor((ny * 0.5 + 0.5) * 255) // G = Y
      data[idx + 2] = Math.floor((nz * 0.5 + 0.5) * 255) // B = Z
      data[idx + 3] = 255
    }
  }

  ctx.putImageData(imageData, 0, 0)

  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(3, 3)

  return texture
}

// Keep old function name as alias
export const createProceduralBumpMap = createProceduralNormalMap
