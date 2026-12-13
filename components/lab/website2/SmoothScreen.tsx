// @ts-nocheck
'use client'

import { useMemo, useRef, useEffect } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

export interface SmoothScreenProps {
  glowColor?: string
  position?: [number, number, number]
  width?: number
  height?: number
  curveRadius?: number
}

// Create a curved screen geometry with rounded corners
function createRoundedScreenGeometry(
  width: number,
  height: number,
  curveRadius: number,
  cornerRadius: number = 0.15,
  segmentsX: number = 32,
  segmentsY: number = 32
): THREE.BufferGeometry {
  const hw = width / 2
  const hh = height / 2
  const r = cornerRadius

  // Helper to check if point is inside rounded rectangle
  const isInsideRoundedRect = (x: number, y: number): boolean => {
    // Check corners
    if (x < -hw + r && y < -hh + r) {
      // Bottom-left corner
      const dx = x - (-hw + r)
      const dy = y - (-hh + r)
      return dx * dx + dy * dy <= r * r
    }
    if (x > hw - r && y < -hh + r) {
      // Bottom-right corner
      const dx = x - (hw - r)
      const dy = y - (-hh + r)
      return dx * dx + dy * dy <= r * r
    }
    if (x > hw - r && y > hh - r) {
      // Top-right corner
      const dx = x - (hw - r)
      const dy = y - (hh - r)
      return dx * dx + dy * dy <= r * r
    }
    if (x < -hw + r && y > hh - r) {
      // Top-left corner
      const dx = x - (-hw + r)
      const dy = y - (hh - r)
      return dx * dx + dy * dy <= r * r
    }
    // Inside main rectangle
    return x >= -hw && x <= hw && y >= -hh && y <= hh
  }

  // Generate grid of vertices
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  const vertexMap: Map<string, number> = new Map()

  const getVertexIndex = (ix: number, iy: number): number => {
    const key = `${ix},${iy}`
    return vertexMap.get(key) ?? -1
  }

  // Create vertices
  for (let iy = 0; iy <= segmentsY; iy++) {
    for (let ix = 0; ix <= segmentsX; ix++) {
      const x = -hw + (ix / segmentsX) * width
      const y = -hh + (iy / segmentsY) * height

      if (isInsideRoundedRect(x, y)) {
        const key = `${ix},${iy}`
        vertexMap.set(key, positions.length / 3)

        // Calculate z-curve
        const distSq = x * x + y * y
        const maxDistSq = curveRadius * curveRadius
        const z = distSq < maxDistSq ? -(curveRadius - Math.sqrt(maxDistSq - distSq)) : 0

        positions.push(x, y, z)
        uvs.push(ix / segmentsX, iy / segmentsY)
      }
    }
  }

  // Create faces
  for (let iy = 0; iy < segmentsY; iy++) {
    for (let ix = 0; ix < segmentsX; ix++) {
      const a = getVertexIndex(ix, iy)
      const b = getVertexIndex(ix + 1, iy)
      const c = getVertexIndex(ix + 1, iy + 1)
      const d = getVertexIndex(ix, iy + 1)

      // Only create face if all 4 vertices exist
      if (a !== -1 && b !== -1 && c !== -1 && d !== -1) {
        indices.push(a, b, d)
        indices.push(b, c, d)
      }
    }
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()

  return geometry
}

// Create ribbon geometry for the glow extending outward
function createGlowRibbonGeometry(
  width: number,
  height: number,
  curveRadius: number,
  cornerRadius: number = 0.15,
  ribbonWidth: number = 0.3,
  segments: number = 64
): THREE.BufferGeometry {
  const hw = width / 2
  const hh = height / 2
  const r = cornerRadius

  // Generate points along the rounded rectangle border
  const borderPoints: THREE.Vector3[] = []
  const steps = segments

  // Bottom edge
  for (let i = 0; i <= steps / 4; i++) {
    const t = i / (steps / 4)
    const x = -hw + r + t * (width - 2 * r)
    const y = -hh
    borderPoints.push(new THREE.Vector3(x, y, 0))
  }
  // Bottom-right corner
  for (let i = 0; i <= steps / 8; i++) {
    const angle = -Math.PI / 2 + (i / (steps / 8)) * (Math.PI / 2)
    const x = hw - r + Math.cos(angle) * r
    const y = -hh + r + Math.sin(angle) * r
    borderPoints.push(new THREE.Vector3(x, y, 0))
  }
  // Right edge
  for (let i = 0; i <= steps / 4; i++) {
    const t = i / (steps / 4)
    const x = hw
    const y = -hh + r + t * (height - 2 * r)
    borderPoints.push(new THREE.Vector3(x, y, 0))
  }
  // Top-right corner
  for (let i = 0; i <= steps / 8; i++) {
    const angle = 0 + (i / (steps / 8)) * (Math.PI / 2)
    const x = hw - r + Math.cos(angle) * r
    const y = hh - r + Math.sin(angle) * r
    borderPoints.push(new THREE.Vector3(x, y, 0))
  }
  // Top edge
  for (let i = 0; i <= steps / 4; i++) {
    const t = i / (steps / 4)
    const x = hw - r - t * (width - 2 * r)
    const y = hh
    borderPoints.push(new THREE.Vector3(x, y, 0))
  }
  // Top-left corner
  for (let i = 0; i <= steps / 8; i++) {
    const angle = Math.PI / 2 + (i / (steps / 8)) * (Math.PI / 2)
    const x = -hw + r + Math.cos(angle) * r
    const y = hh - r + Math.sin(angle) * r
    borderPoints.push(new THREE.Vector3(x, y, 0))
  }
  // Left edge
  for (let i = 0; i <= steps / 4; i++) {
    const t = i / (steps / 4)
    const x = -hw
    const y = hh - r - t * (height - 2 * r)
    borderPoints.push(new THREE.Vector3(x, y, 0))
  }
  // Bottom-left corner
  for (let i = 0; i <= steps / 8; i++) {
    const angle = Math.PI + (i / (steps / 8)) * (Math.PI / 2)
    const x = -hw + r + Math.cos(angle) * r
    const y = -hh + r + Math.sin(angle) * r
    borderPoints.push(new THREE.Vector3(x, y, 0))
  }

  // Apply curve to z
  borderPoints.forEach(p => {
    const distSq = p.x * p.x + p.y * p.y
    const maxDistSq = curveRadius * curveRadius
    if (distSq < maxDistSq) {
      p.z = -(curveRadius - Math.sqrt(maxDistSq - distSq))
    }
  })

  // Create ribbon geometry
  const positions: number[] = []
  const alphas: number[] = []

  for (let i = 0; i < borderPoints.length - 1; i++) {
    const p1 = borderPoints[i]
    const p2 = borderPoints[i + 1]

    // Outer points extend forward (positive Z)
    const p1Outer = p1.clone()
    p1Outer.z += ribbonWidth
    const p2Outer = p2.clone()
    p2Outer.z += ribbonWidth

    // Triangle 1
    positions.push(p1.x, p1.y, p1.z)
    alphas.push(1.0)
    positions.push(p1Outer.x, p1Outer.y, p1Outer.z)
    alphas.push(0.0)
    positions.push(p2.x, p2.y, p2.z)
    alphas.push(1.0)

    // Triangle 2
    positions.push(p2.x, p2.y, p2.z)
    alphas.push(1.0)
    positions.push(p1Outer.x, p1Outer.y, p1Outer.z)
    alphas.push(0.0)
    positions.push(p2Outer.x, p2Outer.y, p2Outer.z)
    alphas.push(0.0)
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('alpha', new THREE.Float32BufferAttribute(alphas, 1))
  geometry.computeBoundingSphere()

  return geometry
}

// Create face texture dynamically
function createFaceTexture(width: number, height: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!

  // Dark background
  ctx.fillStyle = '#0a0a15'
  ctx.fillRect(0, 0, width, height)

  const texture = new THREE.CanvasTexture(canvas)
  texture.needsUpdate = true
  return texture
}

// Draw face on canvas
function drawFace(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  color: string,
  time: number
) {
  // Dark background with subtle glow
  ctx.fillStyle = '#0a0a15'
  ctx.fillRect(0, 0, width, height)

  // Subtle red ambient glow on background
  const gradient = ctx.createRadialGradient(
    width / 2, height / 2, 0,
    width / 2, height / 2, width * 0.6
  )
  gradient.addColorStop(0, 'rgba(255, 48, 96, 0.15)')
  gradient.addColorStop(1, 'rgba(10, 10, 21, 0)')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, width, height)

  const centerX = width / 2
  const centerY = height / 2

  // Breathing/idle animation
  const breathe = Math.sin(time * 1.5) * 0.02

  // Blink timing - random-ish blinks
  const blinkPhase = Math.sin(time * 0.3) + Math.sin(time * 0.7)
  const isBlinking = blinkPhase > 1.8
  const blinkAmount = isBlinking ? 0.1 : 1

  // Eye settings
  const eyeSpacing = width * 0.18
  const eyeY = centerY - height * 0.05
  const eyeWidth = width * 0.08
  const eyeHeight = height * 0.12 * blinkAmount

  // Eye glow
  ctx.shadowColor = color
  ctx.shadowBlur = 30
  ctx.fillStyle = color

  // Left eye - slightly expressive shape
  ctx.beginPath()
  ctx.ellipse(
    centerX - eyeSpacing,
    eyeY + breathe * height,
    eyeWidth * (1 + breathe),
    eyeHeight,
    0, 0, Math.PI * 2
  )
  ctx.fill()

  // Right eye
  ctx.beginPath()
  ctx.ellipse(
    centerX + eyeSpacing,
    eyeY + breathe * height,
    eyeWidth * (1 + breathe),
    eyeHeight,
    0, 0, Math.PI * 2
  )
  ctx.fill()

  // Small highlight dots in eyes (when not blinking)
  if (!isBlinking) {
    ctx.shadowBlur = 0
    ctx.fillStyle = '#ffffff'
    const highlightSize = eyeWidth * 0.3
    ctx.beginPath()
    ctx.arc(centerX - eyeSpacing + eyeWidth * 0.3, eyeY - eyeHeight * 0.2, highlightSize, 0, Math.PI * 2)
    ctx.fill()
    ctx.beginPath()
    ctx.arc(centerX + eyeSpacing + eyeWidth * 0.3, eyeY - eyeHeight * 0.2, highlightSize, 0, Math.PI * 2)
    ctx.fill()
  }

  // Mouth - subtle curved line
  ctx.shadowColor = color
  ctx.shadowBlur = 15
  ctx.strokeStyle = color
  ctx.lineWidth = 3
  ctx.lineCap = 'round'

  const mouthY = centerY + height * 0.18
  const mouthWidth = width * 0.12
  const smileAmount = 0.1 + Math.sin(time * 0.8) * 0.05

  ctx.beginPath()
  ctx.moveTo(centerX - mouthWidth, mouthY)
  ctx.quadraticCurveTo(
    centerX, mouthY + mouthWidth * smileAmount,
    centerX + mouthWidth, mouthY
  )
  ctx.stroke()

  ctx.shadowBlur = 0
}

export function SmoothScreen({
  glowColor = '#ff3060',
  position = [0, 0, 1.5],
  width = 1.8,
  height = 1.2,
  curveRadius = 2.5,
}: SmoothScreenProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const textureRef = useRef<THREE.CanvasTexture | null>(null)
  const ctxRef = useRef<CanvasRenderingContext2D | null>(null)

  // Initialize canvas and texture
  useEffect(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = 512
    canvasRef.current = canvas
    ctxRef.current = canvas.getContext('2d')!

    const texture = new THREE.CanvasTexture(canvas)
    texture.needsUpdate = true
    textureRef.current = texture

    return () => {
      texture.dispose()
    }
  }, [])

  // Animate face - throttled to ~20fps
  const lastDrawTime = useRef(0)
  useFrame((state) => {
    const time = state.clock.elapsedTime
    if (time - lastDrawTime.current > 0.05) { // 20fps max
      lastDrawTime.current = time
      if (ctxRef.current && textureRef.current && canvasRef.current) {
        drawFace(ctxRef.current, 512, 512, glowColor, time)
        textureRef.current.needsUpdate = true
      }
    }
  })

  const screenGeometry = useMemo(() => {
    return createRoundedScreenGeometry(width, height, curveRadius, 0.15, 64, 64)
  }, [width, height, curveRadius])

  const glowRibbonGeometry = useMemo(() => {
    return createGlowRibbonGeometry(width, height, curveRadius, 0.15, 0.25)
  }, [width, height, curveRadius])

  // Glass background material - dark with subtle red
  const glassMaterial = useMemo(() => {
    return new THREE.MeshBasicMaterial({
      color: '#1a0510',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    })
  }, [])

  // Face overlay material - additive blending for bright glow
  const faceMaterial = useMemo(() => {
    return new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 2.5, // Boost brightness
      side: THREE.DoubleSide,
      toneMapped: false,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  }, [])

  // Update face material map when texture is ready
  useEffect(() => {
    if (textureRef.current && faceMaterial) {
      faceMaterial.map = textureRef.current
      faceMaterial.needsUpdate = true
    }
  }, [faceMaterial])

  const ribbonMaterial = useMemo(() => {
    return new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(glowColor) },
        uOpacity: { value: 1.0 },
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
  }, [glowColor])

  return (
    <group position={position}>
      {/* Glass background */}
      <mesh geometry={screenGeometry} material={glassMaterial} />

      {/* Face overlay with additive blending */}
      <mesh geometry={screenGeometry} material={faceMaterial} position={[0, 0, 0.001]} />

      {/* Glowing ribbon extending outward */}
      <mesh geometry={glowRibbonGeometry} material={ribbonMaterial} />
    </group>
  )
}
