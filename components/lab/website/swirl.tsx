// @ts-nocheck
import * as THREE from 'three'
import { useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useEffect, useRef } from 'react'

export function Swirl(props) {
  const { scene } = useGLTF('/models/swirl2.glb')
  const swirlRef = useRef<THREE.Mesh>(null)
  const basePositions = useRef<Float32Array | null>(null)

  useEffect(() => {
    scene.traverse((child) => {
      if (child.isMesh) {
        // MAAK GEOMETRIE HOEKIGER - quantize vertices
        const geometry = child.geometry
        const posAttr = geometry.attributes.position

        // Quantize elke vertex naar een grid (low-poly effect)
        const gridSize = 0.15 // Groter = hoekiger/grover
        for (let i = 0; i < posAttr.count; i++) {
          const x = posAttr.getX(i)
          const y = posAttr.getY(i)
          const z = posAttr.getZ(i)

          // Round naar nearest grid point
          posAttr.setX(i, Math.round(x / gridSize) * gridSize)
          posAttr.setY(i, Math.round(y / gridSize) * gridSize)
          posAttr.setZ(i, Math.round(z / gridSize) * gridSize)
        }

        posAttr.needsUpdate = true

        // Herbereken normals voor flat shading effect
        geometry.computeVertexNormals()

        // VOLUMETRISCHE FRACTAL SHADER - mesh als guide
        const material = new THREE.ShaderMaterial({
          uniforms: {
            uTime: { value: 0 },
            uCameraPos: { value: new THREE.Vector3() },
          },
          vertexShader: `
            varying vec3 vPosition;
            varying vec3 vWorldPosition;
            varying vec3 vNormal;

            void main() {
              vPosition = position;
              vNormal = normalize(normalMatrix * normal);

              vec4 worldPos = modelMatrix * vec4(position, 1.0);
              vWorldPosition = worldPos.xyz;

              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
          `,
          fragmentShader: `
            varying vec3 vPosition;
            varying vec3 vWorldPosition;
            varying vec3 vNormal;
            uniform float uTime;
            uniform vec3 uCameraPos;

            void main() {
              // Cyberpunk kleuren (exact als de lijnen)
              vec3 pink1 = vec3(1.0, 0.3, 0.65);
              vec3 pink2 = vec3(1.0, 0.2, 0.6);
              vec3 orange = vec3(1.0, 0.6, 0.3);

              // ELEKTRISCHE GLITCH LIJNEN - VEEL GROVER
              // Stepped/blocky noise - lagere frequentie voor grotere blokken
              float glitch1 = fract(sin(floor(vPosition.x * 8.0 + uTime * 2.0) * 12.9898) * 43758.5453) * 2.0 - 1.0;
              float glitch2 = fract(sin(floor(vPosition.y * 6.0 - uTime * 1.5) * 78.233) * 43758.5453) * 2.0 - 1.0;
              float glitch3 = fract(sin(floor(vPosition.z * 10.0 + uTime * 1.8) * 45.164) * 43758.5453) * 2.0 - 1.0;

              // Random spikes/jitter - grover
              float spike1 = step(0.7, fract(sin(uTime * 5.0 + vPosition.x * 15.0) * 43758.5453)) * (glitch1 * 3.0);
              float spike2 = step(0.75, fract(sin(uTime * 7.0 + vPosition.y * 12.0) * 12345.6789)) * (glitch2 * 2.5);

              // Combineer tot chaotisch elektrisch patroon - sterker
              float electricBuzz = (glitch1 * 0.5 + glitch2 * 0.4 + glitch3 * 0.3 + spike1 * 0.25 + spike2 * 0.2);

              // VEEL GROVERE banden/lijnen - lagere frequenties
              float bands = 0.0;
              bands += step(0.5, fract(vPosition.y * 3.0 + electricBuzz * 3.0 + uTime * 0.5));
              bands += step(0.6, fract(vPosition.x * 2.5 - electricBuzz * 2.5 - uTime * 0.3));
              bands += step(0.55, fract(vPosition.z * 3.5 + electricBuzz * 2.8));

              // HOEKIGE Fresnel - hard edges
              vec3 viewDir = normalize(vWorldPosition - uCameraPos);
              float fresnel = pow(1.0 - abs(dot(vNormal, -viewDir)), 1.0);
              fresnel = step(0.4, fresnel); // Nog harder edge

              // RGB split op de bands - grover
              float disturbance = electricBuzz * 0.2;
              float bandsR = step(0.5, fract(vPosition.y * 3.0 + disturbance + uTime * 0.5));
              float bandsG = step(0.5, fract(vPosition.y * 3.0 + uTime * 0.5));
              float bandsB = step(0.5, fract(vPosition.y * 3.0 - disturbance + uTime * 0.5));

              // Kleur samenstelling
              vec3 col = pink1 * bandsR + pink2 * bandsG + orange * bandsB;
              col += pink2 * bands * 0.5;
              col += orange * fresnel * 0.8;

              // Opacity - alleen waar lijnen/bands zijn
              float alpha = bands * 0.6 + fresnel * 0.4;
              alpha += spike1 * 0.3 + spike2 * 0.2;
              alpha = clamp(alpha, 0.0, 1.0);

              // Discard pixels zonder energie (spaarzaam renderen)
              if(alpha < 0.1) discard;

              gl_FragColor = vec4(col * 1.5, alpha);
            }
          `,
          side: THREE.DoubleSide,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })

        child.material = material

        // Bewaar originele posities als referentie (na quantization)
        const posAttrFinal = geometry.attributes.position
        basePositions.current = posAttrFinal.array.slice()
      }
    })
  }, [scene])

  useFrame((state) => {
    const t = state.clock.getElapsedTime()

    scene.traverse((child) => {
      if (!child.isMesh) return

      // Update shader uniforms
      if (child.material.uniforms) {
        child.material.uniforms.uTime.value = t
        child.material.uniforms.uCameraPos.value.copy(state.camera.position)
      }

      // Vertex animation (subtle wave)
      const geometry = child.geometry
      const pos = geometry.attributes.position

      if (!basePositions.current) return

      for (let i = 0; i < pos.count; i++) {
        const ix = i * 3
        const x = basePositions.current[ix]
        const y = basePositions.current[ix + 1]
        const z = basePositions.current[ix + 2]

        // Golfbeweging
        const wave = Math.sin(x * 1.2 + t * 2) * 0.03
        pos.array[ix + 1] = y + wave
      }

      pos.needsUpdate = true
    })
  })

  return <primitive ref={swirlRef} object={scene} {...props} />
}