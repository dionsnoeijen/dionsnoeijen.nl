// @ts-nocheck
import * as THREE from 'three'

/**
 * Creates a chamfered rectangle geometry (octagon-like shape)
 * Rectangle with 45-degree cut corners
 */
export function createScreenGeometry(
  width: number = 2.4,
  height: number = 1.6,
  chamferSize: number = 0.25
): THREE.BufferGeometry {
  // 8 vertices for the octagon shape
  const hw = width / 2
  const hh = height / 2
  const c = chamferSize

  // Vertices going clockwise from top-left
  const vertices = new Float32Array([
    // Top edge (2 vertices)
    -hw + c, hh, 0,      // 0: top-left after chamfer
    hw - c, hh, 0,       // 1: top-right before chamfer

    // Right edge (2 vertices)
    hw, hh - c, 0,       // 2: right-top after chamfer
    hw, -hh + c, 0,      // 3: right-bottom before chamfer

    // Bottom edge (2 vertices)
    hw - c, -hh, 0,      // 4: bottom-right after chamfer
    -hw + c, -hh, 0,     // 5: bottom-left before chamfer

    // Left edge (2 vertices)
    -hw, -hh + c, 0,     // 6: left-bottom after chamfer
    -hw, hh - c, 0,      // 7: left-top before chamfer
  ])

  // UV coordinates matching vertices (properly calculated)
  const uvs = new Float32Array([
    c / width, 1,                    // 0: top-left after chamfer
    1 - c / width, 1,                // 1: top-right before chamfer
    1, 1 - c / height,               // 2: right-top after chamfer
    1, c / height,                   // 3: right-bottom before chamfer
    1 - c / width, 0,                // 4: bottom-right after chamfer
    c / width, 0,                    // 5: bottom-left before chamfer
    0, c / height,                   // 6: left-bottom after chamfer
    0, 1 - c / height,               // 7: left-top before chamfer
  ])

  // Triangulate the octagon (6 triangles from center)
  const indices = new Uint16Array([
    0, 1, 2,  // top-right triangle
    0, 2, 3,
    0, 3, 4,
    0, 4, 5,  // center triangles
    0, 5, 6,
    0, 6, 7,
  ])

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(vertices, 3))
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  geometry.setIndex(new THREE.BufferAttribute(indices, 1))
  geometry.computeVertexNormals()

  return geometry
}

/**
 * Vertex shader for the pixel screen
 */
const vertexShader = `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

/**
 * Fragment shader for the pixel screen with hexagonal pixels
 */
const fragmentShader = `
  uniform sampler2D uPixelData;
  uniform float uTime;
  uniform vec3 uGlowColor;
  uniform float uGlowIntensity;
  uniform float uPixelSize;

  varying vec2 vUv;

  // Hexagon helper functions
  const vec2 s = vec2(1.0, 1.732050808); // 1, sqrt(3)

  vec4 getHex(vec2 p) {
    vec4 hC = floor(vec4(p, p - vec2(0.5, 1.0)) / s.xyxy) + 0.5;
    vec4 h = vec4(p - hC.xy * s, p - (hC.zw + 0.5) * s);
    return dot(h.xy, h.xy) < dot(h.zw, h.zw)
      ? vec4(h.xy, hC.xy)
      : vec4(h.zw, hC.zw + 0.5);
  }

  float hexDist(vec2 p) {
    p = abs(p);
    return max(dot(p, vec2(0.866025404, 0.5)), p.y); // cos(30), sin(30)
  }

  void main() {
    // Scale UV to hex grid
    float hexScale = uPixelSize * 0.7;
    vec2 scaledUv = vUv * hexScale;

    // Get hex cell info
    vec4 hex = getHex(scaledUv);
    vec2 hexCenter = hex.zw;
    vec2 hexLocal = hex.xy;

    // Map hex center to texture coordinates (0-1 range)
    vec2 texCoord = hexCenter / hexScale;
    texCoord = clamp(texCoord, 0.0, 1.0);

    // Sample pixel data
    float pixelValue = texture2D(uPixelData, texCoord).r;

    // Hex edge distance for border effect
    float dist = hexDist(hexLocal);
    float hexEdge = smoothstep(0.45, 0.5, dist);

    // Create hex shape with slight gap between cells
    float hexMask = 1.0 - hexEdge * 0.6;

    // Inner glow falloff from center
    float innerGlow = 1.0 - smoothstep(0.0, 0.4, dist);
    innerGlow = mix(0.7, 1.0, innerGlow);

    // Calculate glow with pulse
    float pulse = 1.0 + sin(uTime * 2.0) * 0.05;
    float glow = pixelValue * uGlowIntensity * pulse * hexMask * innerGlow;

    // Final color
    vec3 color = uGlowColor * glow;
    float alpha = glow * 0.9;

    gl_FragColor = vec4(color, alpha);
  }
`

/**
 * Creates the shader material for the robot face screen
 */
export function createScreenMaterial(
  pixelData: THREE.DataTexture,
  glowColor: string = '#ff3060',
  glowIntensity: number = 2.0,
  pixelSize: number = 16
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uPixelData: { value: pixelData },
      uTime: { value: 0 },
      uGlowColor: { value: new THREE.Color(glowColor) },
      uGlowIntensity: { value: glowIntensity },
      uPixelSize: { value: pixelSize },
    },
    vertexShader,
    fragmentShader,
    transparent: true,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  })
}

/**
 * Creates a DataTexture for the pixel data
 */
export function createPixelDataTexture(size: number = 16): THREE.DataTexture {
  const data = new Uint8Array(size * size)

  // Initialize with zeros (all off)
  for (let i = 0; i < data.length; i++) {
    data[i] = 0
  }

  const texture = new THREE.DataTexture(
    data,
    size,
    size,
    THREE.RedFormat,
    THREE.UnsignedByteType
  )
  texture.needsUpdate = true

  return texture
}

/**
 * Updates the pixel data texture with a pattern
 */
export function updatePixelData(
  texture: THREE.DataTexture,
  pattern: number[][]
): void {
  const size = texture.image.width
  const data = texture.image.data as Uint8Array

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const patternY = Math.min(y, pattern.length - 1)
      const patternX = Math.min(x, (pattern[patternY]?.length || 1) - 1)
      const value = pattern[patternY]?.[patternX] ?? 0

      // Flip Y because texture coordinates are bottom-up
      const idx = (size - 1 - y) * size + x
      data[idx] = value * 255
    }
  }

  texture.needsUpdate = true
}

/**
 * Updates the shader material time uniform
 */
export function updateScreenMaterial(
  material: THREE.ShaderMaterial,
  time: number
): void {
  material.uniforms.uTime.value = time
}
