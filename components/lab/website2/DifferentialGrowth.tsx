// @ts-nocheck
'use client'

import { useEffect, useRef } from 'react'

interface Node {
  x: number
  y: number
}

interface DifferentialGrowthProps {
  className?: string
}

export function DifferentialGrowth({ className }: DifferentialGrowthProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const nodesRef = useRef<Node[]>([])
  const animationRef = useRef<number>(0)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let width = 0
    let height = 0

    const resize = () => {
      width = canvas.offsetWidth
      height = canvas.offsetHeight
      canvas.width = width * window.devicePixelRatio
      canvas.height = height * window.devicePixelRatio
      ctx.scale(window.devicePixelRatio, window.devicePixelRatio)
    }
    resize()
    window.addEventListener('resize', resize)

    // Elegant brain-like growth - frame-skipping for performance
    const MAX_NODES = 2000
    const MIN_DIST = 2
    const MAX_DIST = 3.5
    const REPULSION_RADIUS = 50
    const REPULSION_STRENGTH = 2.5
    const ATTRACTION_STRENGTH = 0.4
    const ALIGNMENT_STRENGTH = 0.15
    const BROWNIAN_STRENGTH = 0.3

    // Start with a small circle, pre-simulation will grow it
    const initNodes = (): Node[] => {
      const nodes: Node[] = []
      const centerX = width - 40 // Right edge of left panel
      const centerY = height / 2
      const radius = 20
      const numNodes = 30

      for (let i = 0; i < numNodes; i++) {
        const angle = (i / numNodes) * Math.PI * 2
        nodes.push({
          x: centerX + Math.cos(angle) * radius,
          y: centerY + Math.sin(angle) * radius
        })
      }
      return nodes
    }

    // Physics step function (extracted for pre-simulation)
    const runPhysicsStep = (nodes: Node[]) => {
      const forces: { x: number; y: number }[] = nodes.map(() => ({ x: 0, y: 0 }))

      // REPULSION
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const pathDist = Math.min(Math.abs(i - j), nodes.length - Math.abs(i - j))
          if (pathDist <= 1) continue
          const dx = nodes[i].x - nodes[j].x
          const dy = nodes[i].y - nodes[j].y
          const dist = Math.sqrt(dx * dx + dy * dy)
          if (dist < REPULSION_RADIUS && dist > 0.001) {
            const force = REPULSION_STRENGTH * Math.pow((REPULSION_RADIUS - dist) / REPULSION_RADIUS, 2)
            forces[i].x += (dx / dist) * force
            forces[i].y += (dy / dist) * force
            forces[j].x -= (dx / dist) * force
            forces[j].y -= (dy / dist) * force
          }
        }
      }

      // ATTRACTION
      for (let i = 0; i < nodes.length; i++) {
        const prev = (i - 1 + nodes.length) % nodes.length
        const next = (i + 1) % nodes.length
        for (const neighbor of [prev, next]) {
          const dx = nodes[neighbor].x - nodes[i].x
          const dy = nodes[neighbor].y - nodes[i].y
          const dist = Math.sqrt(dx * dx + dy * dy)
          if (dist > MIN_DIST) {
            const force = (dist - MIN_DIST) * ATTRACTION_STRENGTH
            forces[i].x += (dx / dist) * force
            forces[i].y += (dy / dist) * force
          }
        }
      }

      // ALIGNMENT
      for (let i = 0; i < nodes.length; i++) {
        const prev = (i - 1 + nodes.length) % nodes.length
        const next = (i + 1) % nodes.length
        const midX = (nodes[prev].x + nodes[next].x) / 2
        const midY = (nodes[prev].y + nodes[next].y) / 2
        forces[i].x += (midX - nodes[i].x) * ALIGNMENT_STRENGTH
        forces[i].y += (midY - nodes[i].y) * ALIGNMENT_STRENGTH
      }

      // BROWNIAN
      for (let i = 0; i < nodes.length; i++) {
        forces[i].x += (Math.random() - 0.5) * BROWNIAN_STRENGTH
        forces[i].y += (Math.random() - 0.5) * BROWNIAN_STRENGTH
      }

      // Apply forces
      for (let i = 0; i < nodes.length; i++) {
        const mag = Math.sqrt(forces[i].x ** 2 + forces[i].y ** 2)
        if (mag > 2) {
          forces[i].x = (forces[i].x / mag) * 2
          forces[i].y = (forces[i].y / mag) * 2
        }
        nodes[i].x += forces[i].x * 0.5
        nodes[i].y += forces[i].y * 0.5
        const padding = 20
        if (nodes[i].x < padding) nodes[i].x += (padding - nodes[i].x) * 0.1
        if (nodes[i].x > width - padding) nodes[i].x -= (nodes[i].x - (width - padding)) * 0.1
        if (nodes[i].y < padding) nodes[i].y += (padding - nodes[i].y) * 0.1
        if (nodes[i].y > height - padding) nodes[i].y -= (nodes[i].y - (height - padding)) * 0.1
      }

      // Calculate bounding box to determine growth rate
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
      for (const node of nodes) {
        minX = Math.min(minX, node.x)
        maxX = Math.max(maxX, node.x)
        minY = Math.min(minY, node.y)
        maxY = Math.max(maxY, node.y)
      }
      const currentWidth = maxX - minX
      const currentHeight = maxY - minY
      const halfFrameSize = Math.min(width, height) * 0.15

      // Stop growing completely at half frame size
      const sizeRatio = Math.max(currentWidth, currentHeight) / halfFrameSize
      const shouldGrow = sizeRatio < 1

      // EDGE SPLITTING - stops at half frame
      if (nodes.length < MAX_NODES && shouldGrow) {
        for (let i = nodes.length - 1; i >= 0; i--) {
          const next = (i + 1) % nodes.length
          const dx = nodes[next].x - nodes[i].x
          const dy = nodes[next].y - nodes[i].y
          const dist = Math.sqrt(dx * dx + dy * dy)
          if (dist > MAX_DIST) {
            nodes.splice(i + 1, 0, {
              x: (nodes[i].x + nodes[next].x) / 2 + (Math.random() - 0.5) * 0.3,
              y: (nodes[i].y + nodes[next].y) / 2 + (Math.random() - 0.5) * 0.3
            })
          }
        }
      }
    }

    nodesRef.current = initNodes()

    // Pre-simulate 200 steps so it looks already evolved
    for (let i = 0; i < 200; i++) {
      runPhysicsStep(nodesRef.current)
    }

    let frameCount = 0

    const animate = () => {
      frameCount++
      const nodes = nodesRef.current

      // Run physics every 2nd frame for performance
      if (frameCount % 2 === 0) {
        runPhysicsStep(nodes)
      }

      // Draw
      ctx.clearRect(0, 0, width, height)

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)'
      ctx.lineWidth = 1.5
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'

      if (nodes.length > 2) {
        ctx.beginPath()
        ctx.moveTo(nodes[0].x, nodes[0].y)

        // Angular/straight lines between nodes
        for (let i = 1; i < nodes.length; i++) {
          ctx.lineTo(nodes[i].x, nodes[i].y)
        }

        ctx.closePath()
        ctx.stroke()
      }

      animationRef.current = requestAnimationFrame(animate)
    }

    animate()

    return () => {
      window.removeEventListener('resize', resize)
      cancelAnimationFrame(animationRef.current)
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      className={className}
      style={{ width: '100%', height: '100%' }}
    />
  )
}
