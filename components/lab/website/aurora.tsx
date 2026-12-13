// @ts-nocheck
'use client'

import { useRef, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'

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
uniform vec2 iMouse;
varying vec2 vUv;

mat2 mm2(in float a){float c = cos(a), s = sin(a);return mat2(c,s,-s,c);}
mat2 m2 = mat2(0.95534, 0.29552, -0.29552, 0.95534);
float tri(in float x){return clamp(abs(fract(x)-.5),0.01,0.49);}
vec2 tri2(in vec2 p){return vec2(tri(p.x)+tri(p.y),tri(p.y+tri(p.x)));}

// Balanced noise functie - 3 iteraties voor betere detail
float triNoise2d(in vec2 p, float spd)
{
    float z=1.8;
    float z2=2.5;
    float rz = 0.;
    p *= mm2(p.x*0.06);
    vec2 bp = p;
    // 3 iterations for better quality
    for (float i=0.; i<3.; i++ )
    {
        vec2 dg = tri2(bp*1.85)*.75;
        dg *= mm2(iTime*spd);
        p -= dg/z2;

        bp *= 1.3;
        z2 *= .45;
        z *= .42;
        p *= 1.21 + (rz-1.0)*.02;

        rz += tri(p.x+tri(p.y))*z;
        p*= -m2;
    }
    return clamp(1./pow(rz*29., 1.3),0.,.55);
}

float hash21(in vec2 n){ return fract(sin(dot(n, vec2(12.9898, 4.1414))) * 43758.5453); }

vec4 aurora(vec3 ro, vec3 rd, vec2 mouseInfluence)
{
    vec4 col = vec4(0);

    // Bereken mouse influence eenmalig (niet in loop)
    vec2 mouseDist = (vUv - iMouse);
    float distToMouse = length(mouseDist);
    float mouseGlitch = smoothstep(0.2, 0.0, distToMouse);

    // Balanced: 8 layers voor meer depth en detail
    for(float i=0.;i<8.;i++)
    {
        float of = 0.006*hash21(vUv*iResolution)*smoothstep(0.,15., i);
        float pt = ((.8+pow(i,1.4)*.002)-ro.y)/(rd.y*2.+0.4);
        pt -= of;
        vec3 bpos = ro + pt*rd;
        vec2 p = bpos.zx;

        // Glitch offset - versterkt door muis
        float glitchTime = floor(iTime * 3.0);
        float glitch = hash21(vec2(glitchTime, i));
        float glitchStrength = mouseGlitch * 0.8 + 0.2; // Meer glitch bij muis
        if(glitch > (0.95 - mouseGlitch * 0.3)) {
            vec2 glitchOffset = vec2(
                hash21(vec2(glitchTime, i*2.0)),
                hash21(vec2(glitchTime*1.5, i))
            ) * 0.3 * glitchStrength;
            p += glitchOffset;
        }

        // Mouse distortion - trek de aurora naar de muis toe
        p += mouseDist * mouseGlitch * 0.5;

        float rzt = triNoise2d(p, 0.06);

        // Meer contrast voor betere definitie
        rzt = smoothstep(0.15, 0.6, rzt);

        // Vaste cyberpunk kleuren per layer
        vec3 pink = vec3(1.0, 0.2, 0.6);      // Hot pink
        vec3 cyan = vec3(0.2, 0.9, 1.0);      // Electric cyan
        vec3 magenta = vec3(0.9, 0.1, 0.8);   // Magenta

        // Layer-based color (vast per layer)
        float layerMix = i / 8.0;
        vec3 layerColor;
        if(layerMix < 0.33) {
            layerColor = pink;
        } else if(layerMix < 0.66) {
            layerColor = magenta;
        } else {
            layerColor = cyan;
        }

        vec3 finalColor = layerColor * rzt;

        // Flickering effect - versterkt bij muis
        float flicker = 0.85 + 0.15 * hash21(vec2(iTime*20.0, i));
        flicker += mouseGlitch * 0.3 * sin(iTime * 30.0); // Extra flicker bij muis
        finalColor *= flicker;

        // Verhoog intensiteit en layer blending
        col.rgb += finalColor * exp2(-i*0.06 - 1.8) * smoothstep(0.,5., i);
        col.a += rzt * exp2(-i*0.06 - 1.8);
    }

    col *= (clamp(rd.y*15.+.4,0.,1.));

    // Glitch chromatic aberration - versterkt door muis (hergebruik mouseGlitch)
    float globalGlitch = step(0.98, hash21(vec2(floor(iTime*5.0))));
    col.r *= 1.0 + (globalGlitch + mouseGlitch * 0.5) * 0.3;
    col.b *= 1.0 - (globalGlitch + mouseGlitch * 0.3) * 0.2;

    // Verhoog overall brightness
    return col*2.5;
}

void main()
{
    // Converteer UV naar scherm coordinaten zoals Shadertoy
    vec2 q = vUv;
    vec2 p = q - 0.5;
    p.x *= iResolution.x/iResolution.y;

    // Mouse influence
    vec2 mouseInfluence = iMouse;

    // Camera setup
    vec3 ro = vec3(0., 0., -6.7);
    vec3 rd = normalize(vec3(p, 1.3));

    // Render aurora normaal
    vec4 aur1 = smoothstep(0., 1.5, aurora(ro, rd, mouseInfluence));

    // Horizontaal gespiegeld (flip X)
    vec2 pMirrorH = vec2(-p.x, p.y);
    vec3 rdMirrorH = normalize(vec3(pMirrorH, 1.3));
    vec4 aur2 = smoothstep(0., 1.5, aurora(ro, rdMirrorH, mouseInfluence));

    // Verticaal gespiegeld (flip Y)
    vec2 pMirrorV = vec2(p.x, -p.y);
    vec3 rdMirrorV = normalize(vec3(pMirrorV, 1.3));
    vec4 aur3 = smoothstep(0., 1.5, aurora(ro, rdMirrorV, mouseInfluence));

    // Beide gespiegeld (flip X en Y)
    vec2 pMirrorHV = vec2(-p.x, -p.y);
    vec3 rdMirrorHV = normalize(vec3(pMirrorHV, 1.3));
    vec4 aur4 = smoothstep(0., 1.5, aurora(ro, rdMirrorHV, mouseInfluence));

    // Combineer alle vier kwadranten
    vec4 aur = aur1 + aur2 + aur3 + aur4;

    gl_FragColor = vec4(aur.rgb, aur.a);
}
`

export function Aurora() {
    const materialRef = useRef<THREE.ShaderMaterial>(null)
    const meshRef = useRef<THREE.Mesh>(null)
    const { size, camera } = useThree()
    const mouseRef = useRef(new THREE.Vector2(0.5, 0.5))

    const uniforms = useMemo(() => ({
        iTime: { value: 0 },
        iResolution: { value: new THREE.Vector2(size.width, size.height) },
        iMouse: { value: new THREE.Vector2(0.5, 0.5) },
    }), [size])

    useFrame((state) => {
        if (materialRef.current) {
            materialRef.current.uniforms.iTime.value = state.clock.getElapsedTime()
            materialRef.current.uniforms.iResolution.value.set(state.size.width, state.size.height)

            // Smooth mouse follow
            const targetX = state.mouse.x * 0.5 + 0.5
            const targetY = state.mouse.y * 0.5 + 0.5
            mouseRef.current.x += (targetX - mouseRef.current.x) * 0.1
            mouseRef.current.y += (targetY - mouseRef.current.y) * 0.1

            materialRef.current.uniforms.iMouse.value.copy(mouseRef.current)
        }
    })

    // Bereken plane grootte om exact de viewport te vullen
    // FOV = 50 graden, camera op z=5
    const distance = 5
    const fov = 50 * (Math.PI / 180)
    const height = 2 * Math.tan(fov / 2) * distance
    const width = height * (size.width / size.height)

    return (
        <mesh ref={meshRef} position={[0, 0, 0]}>
            <planeGeometry args={[width, height]} />
            <shaderMaterial
                ref={materialRef}
                vertexShader={vertexShader}
                fragmentShader={fragmentShader}
                uniforms={uniforms}
                transparent={true}
                depthWrite={false}
            />
        </mesh>
    )
}
