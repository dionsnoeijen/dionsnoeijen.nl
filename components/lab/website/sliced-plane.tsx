// @ts-nocheck
'use client';

import * as THREE from 'three';
import { useRef, useEffect } from 'react';
import { useFrame } from '@react-three/fiber';

const SIZE = 200;
const TILE_SIZE = 0.2;

export default function SlicedPlane() {
    const meshRef = useRef();
    const materialRef = useRef();

    const displacementMap = useRef(
        new THREE.TextureLoader().load('/textures/city-landscape-displacement.png')
    ).current;

    useFrame(({ clock }) => {
        const sh = materialRef.current?.userData.shader;
        if (sh) sh.uniforms.uTime.value = clock.getElapsedTime();
    });

    useEffect(() => {
        const segments = SIZE * 2;
        const geometry = new THREE.PlaneGeometry(
            TILE_SIZE * segments,
            TILE_SIZE * segments,
            segments,
            segments
        );
        geometry.rotateX(-Math.PI / 2);

        const material = new THREE.MeshStandardMaterial({
            color: 0x000000,
            roughness: 0.3,
            metalness: 0.0,
            flatShading: true,
            transparent: true,
            depthWrite: false,
        });

        material.onBeforeCompile = (shader) => {
            shader.uniforms.uTime = { value: 0 };
            shader.uniforms.uDisplacementMap = { value: displacementMap };
            shader.uniforms.uSliceMode = { value: 0 }; // 0 = horiz, 1 = vert, 3 = grid

            shader.vertexShader = `
                uniform float uTime;
                uniform sampler2D uDisplacementMap;
                varying float vZ;
                varying float vHeight;
                varying vec3 vWorldPos;
                ${shader.vertexShader}
            `.replace(
                '#include <begin_vertex>',
                `
                vec3 transformed = position;

                vec2 uvRaw = uv;
                float zoom = 2.0 + sin(uTime * 0.01) * 0.3;
                float uvAngle = sin(uTime * 0.1) * 0.01;
                mat2 rot = mat2(cos(uvAngle), -sin(uvAngle), sin(uvAngle), cos(uvAngle));

                vec2 uvCenter = vec2(0.5);
                vec2 uvZoomed = (uvRaw - uvCenter) / zoom;
                vec2 uvTransformed = rot * uvZoomed + uvCenter;

                float disp = texture2D(uDisplacementMap, uvTransformed).r;
                float height = disp * 14.0;
                transformed.y += height;
                vZ = transformed.y;
                vWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
                vHeight = height;
                `
            );

            shader.fragmentShader = `
                varying float vZ;
                varying float vHeight;
                varying vec3 vWorldPos;
                uniform float uTime;
                uniform int uSliceMode;
                ${shader.fragmentShader}
            `.replace(
                '#include <dithering_fragment>',
                `
                float h = clamp(vHeight / 14.0, 0.0, 1.0);
h = pow(h, 0.55);
float t  = uTime / 10.0;
float a = sin(vHeight * 0.4 + t * 1.3);
float b = cos(vHeight * 0.5 - t * 1.1);
float c = sin(vHeight * 0.2 + t * 0.7);
vec3 col = 0.7 + 0.7 * vec3(a, b, c);

float fres = pow(1.0 - dot(normalize(vViewPosition), normal), 2.0);  // <-- FIXED
float brightness = 0.4 + fres * 0.8;

/* slicing */
float layerSpacing = 0.4;
float thickness = 0.02;

float lineDist;
if (uSliceMode == 0) {
    lineDist = abs(mod(vZ + 0.5 * layerSpacing, layerSpacing) - 0.5 * layerSpacing);  // horizontaal
    float sliceMask = smoothstep(thickness * 0.5, 0.0, lineDist);
    if (sliceMask < 0.01) discard;
} else if (uSliceMode == 1) {
    lineDist = abs(mod(vWorldPos.x + 0.5 * layerSpacing, layerSpacing) - 0.5 * layerSpacing);  // verticaal
    float sliceMask = smoothstep(thickness * 0.5, 0.0, lineDist);
    if (sliceMask < 0.01) discard;
} else {
    float distX = abs(mod(vWorldPos.x + 0.5 * layerSpacing, layerSpacing) - 0.5 * layerSpacing);
    float distZ = abs(mod(vWorldPos.z + 0.5 * layerSpacing, layerSpacing) - 0.5 * layerSpacing);

    float sliceMaskX = smoothstep(thickness * 0.5, 0.0, distX);
    float sliceMaskZ = smoothstep(thickness * 0.5, 0.0, distZ);
    float sliceMask = max(sliceMaskX, sliceMaskZ);  // beide richtingen tonen
    if (sliceMask < 0.01) discard;
}

gl_FragColor.rgb = col * brightness;
gl_FragColor.a = 1.0;
                `
            );

            material.userData.shader = shader;
        };

        meshRef.current.geometry = geometry;
        meshRef.current.material = material;
        materialRef.current = material;
    }, [displacementMap]);

    return <mesh ref={meshRef} position={[0, -1, 0]} />;
}