// @ts-nocheck
'use client'

import { forwardRef, useEffect } from 'react'
import { useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

export const Man = forwardRef<THREE.Group, JSX.IntrinsicElements['group']>((props, ref) => {
  const { scene } = useGLTF('/models/man.glb')

  useEffect(() => {
    scene.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        // Use MeshStandardMaterial with onBeforeCompile to preserve skinning
        const material = new THREE.MeshStandardMaterial({
          color: 'black',
        })

        // Inject custom shader ONLY in fragment, keep vertex shader intact
        material.onBeforeCompile = (shader) => {
          shader.uniforms.uTime = { value: 0 }

          // Add varying in vertex shader
          shader.vertexShader = shader.vertexShader.replace(
            'void main() {',
            `
            varying vec3 vPos;
            void main() {
            `
          )

          shader.vertexShader = shader.vertexShader.replace(
            '#include <begin_vertex>',
            `
            #include <begin_vertex>
            vPos = transformed;
            `
          )

          // Add custom fragment shader BEFORE the fragment shader code
          shader.fragmentShader = `
            uniform float uTime;
            varying vec3 vPos;

            // Hash functions
            float hash21(vec2 f){
                return fract(sin(dot(f,vec2(12.9898,78.233)))*43758.5453);
            }
            float hash3(vec3 p){
                p = fract(p * 0.3183099 + 0.1);
                p *= 17.0;
                return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
            }
            float noise3(vec3 x){
                vec3 p = floor(x);
                vec3 f = fract(x);
                f = f * f * (3.0 - 2.0 * f);
                return mix(
                    mix(mix(hash3(p + vec3(0,0,0)), hash3(p + vec3(1,0,0)), f.x),
                        mix(hash3(p + vec3(0,1,0)), hash3(p + vec3(1,1,0)), f.x), f.y),
                    mix(mix(hash3(p + vec3(0,0,1)), hash3(p + vec3(1,0,1)), f.x),
                        mix(hash3(p + vec3(0,1,1)), hash3(p + vec3(1,1,1)), f.x), f.y),
                    f.z
                );
            }
            ${shader.fragmentShader}
          `

          // Replace the output at the end
          shader.fragmentShader = shader.fragmentShader.replace(
            '#include <dithering_fragment>',
            `
            #include <dithering_fragment>

            // Custom output - logo style
            vec3 p = vPos;
            float gridSize = 0.05;
            vec2 cellSize = vec2(gridSize);
            vec2 cellId = floor(p.xy / cellSize);
            if(hash21(cellId + 0.31) < 0.5){
                cellSize /= 2.0;
                cellId = floor(p.xy / cellSize);
            }
            if(hash21(cellId + 0.41) < 0.5){
                cellSize /= 2.0;
                cellId = floor(p.xy / cellSize);
            }

            vec3 col = vec3(0.0);
            float linePos = mod(uTime * 8.0, 20.0) - 10.0;
            vec2 cellCenter = (cellId + 0.5) * cellSize;
            float diagonal = cellCenter.x - cellCenter.y;
            float disturbance1 = noise3(vec3(cellCenter * 5.0, uTime * 3.0)) - 0.5;
            float disturbance2 = noise3(vec3(cellCenter * 10.0, uTime * 5.0)) - 0.5;
            float totalDisturbance = (disturbance1 * 0.15 + disturbance2 * 0.08);
            float distToLine = abs(diagonal - (linePos + totalDisturbance));
            float glow = smoothstep(0.9, 0.0, distToLine);

            vec3 yellowWhite = vec3(1.0, 0.95, 0.7);
            vec3 pink = vec3(1.0, 0.2, 0.6);
            vec3 orange = vec3(1.0, 0.8, 0.2);
            float normalizedDist = distToLine / 0.9;
            vec3 glowColor;
            float extraBoost = 1.0;
            if(normalizedDist < 0.2) {
                glowColor = yellowWhite;
            } else if(normalizedDist < 0.4) {
                float t = (normalizedDist - 0.2) / 0.2;
                glowColor = mix(yellowWhite, pink, smoothstep(0.0, 1.0, t));
            } else {
                float t = (normalizedDist - 0.4) / 0.6;
                glowColor = mix(pink, orange, smoothstep(0.0, 1.0, t));
                extraBoost = 1.0 + t * 1.8;
            }
            float glowIntensity = 2.0 * mix(0.6, 1.0, 1.0 - normalizedDist) * extraBoost;
            float flicker1 = noise3(vec3(cellCenter * 3.0, uTime * 12.0));
            float flicker2 = noise3(vec3(cellCenter * 7.0, uTime * 25.0));
            float flicker3 = noise3(vec3(cellCenter * 15.0, uTime * 40.0));
            float flickering = 0.7 + flicker1 * 0.2 + flicker2 * 0.15 + flicker3 * 0.1;
            float glitchChance = hash21(cellId + floor(uTime * 5.0));
            float glitch = step(0.98, glitchChance) * 2.0;
            col += glowColor * glow * glowIntensity * flickering * (1.0 + glitch);

            vec2 cellPos = mod(p.xy, cellSize) / cellSize;
            float gridLineWidth = 0.06;
            float gridH = smoothstep(gridLineWidth, 0.0, cellPos.y);
            gridH += smoothstep(gridLineWidth, 0.0, 1.0 - cellPos.y);
            float gridV = smoothstep(gridLineWidth, 0.0, cellPos.x);
            gridV += smoothstep(gridLineWidth, 0.0, 1.0 - cellPos.x);
            float gridLines = max(gridH, gridV);
            vec3 gridColor = vec3(1.0, 0.3, 0.65);
            float gridPulse = 0.5 + 0.5 * sin(uTime * 2.0);
            float gridAlpha = gridLines * 0.95 * (0.98 + gridPulse * 0.02);
            col = mix(col, gridColor, gridAlpha);

            gl_FragColor = vec4(col, 1.0);
            `
          )

          material.userData.shader = shader
        }

        ;(child as THREE.Mesh).material = material
        child.layers.enable(1)
      }
    })
  }, [scene])

  // Update shader time
  useFrame(({ clock }) => {
    scene.traverse((child) => {
      if ((child as THREE.Mesh).isMesh && (child as THREE.Mesh).material) {
        const mat = (child as THREE.Mesh).material as any
        if (mat.userData?.shader?.uniforms?.uTime) {
          mat.userData.shader.uniforms.uTime.value = clock.getElapsedTime()
        }
      }
    })
  })

  if (!scene) return null

  return (
    <group ref={ref} {...props}>
      <primitive object={scene} />
    </group>
  )
})

