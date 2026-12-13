// @ts-nocheck
'use client'

import {useFrame, useThree} from '@react-three/fiber'
import * as THREE from 'three'
import {useMemo, useRef} from 'react'

const vertexShader = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const fragmentShader = `
uniform float iTime;
uniform vec2 iResolution;
varying vec2 vUv;

#define PI 3.14159265359

void main() {
  vec2 uv = vUv - 0.5;
  uv *= vec2(iResolution.x / iResolution.y, 1.0);

  float len = length(uv);
  float angle = atan(uv.y, uv.x);

  // Cyberpunk kleuren
  vec3 pink1 = vec3(1.0, 0.3, 0.65);
  vec3 pink2 = vec3(1.0, 0.2, 0.6);
  vec3 orange = vec3(1.0, 0.6, 0.3);

  vec3 color = vec3(0.0);

  // ELEKTRISCHE BUZZ FIELD - chaotische noise in plaats van geometrie
  // Zelfde glitch pattern als de lijnen
  float glitch1 = fract(sin(floor(uv.x * 30.0 + iTime * 3.0) * 12.9898) * 43758.5453) * 2.0 - 1.0;
  float glitch2 = fract(sin(floor(uv.y * 25.0 - iTime * 2.5) * 78.233) * 43758.5453) * 2.0 - 1.0;
  float glitch3 = fract(sin(floor(angle * 20.0 + iTime * 4.0) * 45.164) * 43758.5453) * 2.0 - 1.0;

  // Random spikes
  float spike1 = step(0.88, fract(sin(iTime * 6.0 + uv.x * 40.0) * 43758.5453)) * (glitch1 * 3.0);
  float spike2 = step(0.92, fract(sin(iTime * 8.0 + uv.y * 35.0) * 12345.6789)) * (glitch2 * 2.5);

  // Elektrisch veld intensity
  float electricBuzz = (glitch1 * 0.4 + glitch2 * 0.3 + glitch3 * 0.2 + spike1 * 0.15 + spike2 * 0.1);

  // Radiaal falloff (centrum = meer energie)
  float energyFalloff = smoothstep(0.5, 0.0, len);

  // Totale energie
  float energy = abs(electricBuzz) * energyFalloff;

  // RGB chromatic aberration op het veld zelf
  vec2 offset1 = uv * (1.0 + glitch1 * 0.05);
  vec2 offset2 = uv;
  vec2 offset3 = uv * (1.0 - glitch2 * 0.05);

  float energyR = abs(glitch1 * 0.5 + spike1 * 0.3) * smoothstep(0.5, 0.0, length(offset1));
  float energyG = energy;
  float energyB = abs(glitch2 * 0.5 + spike2 * 0.3) * smoothstep(0.5, 0.0, length(offset3));

  // Kleuren samenstellen
  color += pink1 * energyR;
  color += pink2 * energyG;
  color += orange * energyB;

  // Extra glitch flashes voor dramatisch effect
  float flash = step(0.96, fract(sin(floor(iTime * 12.0) * 123.456) * 43758.5453));
  color += vec3(1.0) * flash * energyFalloff * 0.5;

  // Opacity - gebaseerd op energie
  float alpha = energy * 0.6 + flash * 0.3;
  alpha = clamp(alpha, 0.0, 1.0);

  gl_FragColor = vec4(color * 2.0, alpha);
}
`

export function Glow() {
    const materialRef = useRef<THREE.ShaderMaterial>(null)
    const meshRef = useRef<THREE.Mesh>(null)
    const {size} = useThree()

    const uniforms = useMemo(() => ({
        iTime: {value: 0},
        iResolution: {value: new THREE.Vector2(size.width, size.height)},
    }), [size])

    useFrame((state) => {
        uniforms.iTime.value = state.clock.getElapsedTime()
    })

    return (
        <mesh ref={meshRef} position={[0, 0, -.4]}>
            <planeGeometry args={[4, 4]}/>
            <shaderMaterial
                ref={materialRef}
                vertexShader={vertexShader}
                fragmentShader={fragmentShader}
                uniforms={uniforms}
                transparent
                depthWrite={false}
            />
        </mesh>
    )
}