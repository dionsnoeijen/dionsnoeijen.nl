// @ts-nocheck
'use client';

import * as THREE from 'three';
import { useRef, useEffect, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';

export default function RGBLine() {
    const meshRef = useRef<THREE.Mesh>(null);
    const materialRef = useRef<THREE.ShaderMaterial>(null);
    const { gl } = useThree();
    const [animationStartTime, setAnimationStartTime] = useState<number | null>(null);

    // Click handler om animatie te starten
    useEffect(() => {
        const handleClick = () => {
            if (animationStartTime === null) {
                setAnimationStartTime(Date.now());
            }
        };

        window.addEventListener('click', handleClick);
        return () => window.removeEventListener('click', handleClick);
    }, [animationStartTime]);

    // Update mouse uniform + nieuwe animatie sequence
    useFrame(({ clock, mouse }) => {
        if (materialRef.current) {
            const time = clock.getElapsedTime();
            // Gebruik Three.js mouse state (wordt gevuld door MouseTracker)
            materialRef.current.uniforms.uMouse.value.set(mouse.x, mouse.y);
            materialRef.current.uniforms.uTime.value = time;

            // Check of animatie is gestart
            if (animationStartTime === null) {
                // Nog niet geklikt - alles blijft in "wacht" state
                materialRef.current.uniforms.uTargetBlink.value = 0;
                materialRef.current.uniforms.uTrailCount.value = 0;
                materialRef.current.uniforms.uDissolveIndex.value = -1;
                return;
            }

            // NIEUWE TIMELINE (op basis van klik):
            // 0-0.2s: target blink 1 (100ms aan, 100ms uit)
            // 0.2-0.4s: target blink 2 (100ms aan, 100ms uit)
            // 0.4-0.9s: trail spawn (15 boxes, elke 33ms)
            // 0.9-1.4s: dissolve (center + 15 trail boxes, elke 33ms)
            // 1.4s+: alleen target box over

            // Bereken tijd sinds animatie start
            const animTime = (Date.now() - animationStartTime) / 1000;
            const animStart = 0;

            // Target blink (2x) - alleen als animatie gestart is
            let blink = 0;
            if (animTime >= animStart && animTime < animStart + 0.1) {
                blink = 1; // Blink 1 aan
            } else if (animTime >= animStart + 0.2 && animTime < animStart + 0.3) {
                blink = 1; // Blink 2 aan
            }
            materialRef.current.uniforms.uTargetBlink.value = blink;

            // Trail spawn (na blinks, 15 boxes x 33ms = ~500ms)
            const trailStart = animStart + 0.4;
            let trailCount = 0;
            if (animTime >= trailStart) {
                const trailTime = animTime - trailStart;
                trailCount = Math.min(Math.floor(trailTime / 0.033) + 1, 15);
            }
            materialRef.current.uniforms.uTrailCount.value = trailCount;

            // Dissolve (center eerst, dan trail van voor naar achter)
            const dissolveStart = animStart + 0.9; // 0.4 + 0.5 = 0.9
            let dissolveIndex = -1;
            if (animTime >= dissolveStart) {
                const dissolveTime = animTime - dissolveStart;
                dissolveIndex = Math.floor(dissolveTime / 0.033); // 0=center, 1-15=trail boxes
            }
            materialRef.current.uniforms.uDissolveIndex.value = dissolveIndex;
        }
    });

    useEffect(() => {
        if (!meshRef.current) return;

        // Fullscreen quad - orthographic projection
        const geometry = new THREE.PlaneGeometry(2, 2);

        const material = new THREE.ShaderMaterial({
            uniforms: {
                uMouse: { value: new THREE.Vector2(0, 0) },
                uTime: { value: 0 },
                uResolution: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) },
                uTargetBlink: { value: 0 }, // 0 or 1 for instant blink
                uTrailCount: { value: 0 }, // Hoeveel trail boxes zichtbaar (0-5)
                uDissolveIndex: { value: -1 }, // Welke box is aan het oplossen (-1 = none, 0 = center, 1-5 = trail boxes)
            },
            vertexShader: `
                varying vec2 vUv;

                void main() {
                    vUv = uv;
                    // Direct NDC coordinates voor fullscreen quad
                    gl_Position = vec4(position.xy, 0.0, 1.0);
                }
            `,
            fragmentShader: `
                uniform vec2 uMouse;
                uniform float uTime;
                uniform float uTargetBlink;
                uniform float uTrailCount;
                uniform float uDissolveIndex;
                varying vec2 vUv;

                // Horizontale lijn functie met betere anti-aliasing
                float lineH(vec2 uv, float y, float thickness) {
                    float d = abs(uv.y - y);
                    return smoothstep(thickness + 0.0005, thickness - 0.0005, d);
                }

                // Verticale lijn functie
                float lineV(vec2 uv, float x, float thickness) {
                    float d = abs(uv.x - x);
                    return smoothstep(thickness + 0.0005, thickness - 0.0005, d);
                }

                // SINGLE LINE DRAWING FUNCTION - gebruikt voor ALLE lijnen
                // orientation: 0 = horizontal, 1 = vertical
                // linePos: y-coord (horizontal) or x-coord (vertical)
                // clipMin, clipMax: bounds to clip line (for box borders)
                vec3 drawLineWithEffects(
                    vec2 uv,
                    float orientation,
                    float linePos,
                    float clipMin,
                    float clipMax,
                    float disturbance,
                    float influence,
                    vec2 mousePos,
                    float thickness,
                    vec3 pink1,
                    vec3 pink2,
                    vec3 orange,
                    float uTime
                ) {
                    // Check if we're within clip bounds
                    float clipCoord = (orientation < 0.5) ? uv.x : uv.y;
                    if(clipCoord < clipMin || clipCoord > clipMax) {
                        return vec3(0.0);
                    }

                    // Calculate distance from edges (fade to 0 at start/end)
                    float lineLength = clipMax - clipMin;
                    float lineCenter = (clipMin + clipMax) * 0.5;
                    float distFromCenter = abs(clipCoord - lineCenter);
                    float normalizedDist = distFromCenter / (lineLength * 0.5);

                    // Fade disturbance naar 0 aan de uiteinden
                    float edgeFade = smoothstep(1.0, 0.7, normalizedDist);
                    float scaledDisturbance = disturbance * edgeFade;

                    float vibLine = linePos + scaledDisturbance;

                    // RGB split
                    float rLine, gLine, bLine;
                    if(orientation < 0.5) {
                        // Horizontal
                        rLine = lineH(uv, vibLine + scaledDisturbance, thickness);
                        gLine = lineH(uv, vibLine, thickness);
                        bLine = lineH(uv, vibLine - scaledDisturbance, thickness);
                    } else {
                        // Vertical
                        rLine = lineV(uv, vibLine + scaledDisturbance, thickness);
                        gLine = lineV(uv, vibLine, thickness);
                        bLine = lineV(uv, vibLine - scaledDisturbance, thickness);
                    }

                    // Base line color (main thick lines)
                    vec3 lineColor = pink1 * rLine + pink2 * gLine + orange * bLine;

                    // EXTRA DUNNE LIJNEN voor elektrisch interference effect
                    float thinThickness = thickness * 0.35; // ~1/3 van main thickness

                    // Extra lijnen met kleine offsets (subtiel, chaotisch)
                    float thin1R, thin1G, thin1B, thin2R, thin2G, thin2B;
                    if(orientation < 0.5) {
                        // Horizontal - extra lijnen boven en onder
                        float offset1 = scaledDisturbance * 1.8;
                        float offset2 = scaledDisturbance * 2.3;
                        thin1R = lineH(uv, vibLine + offset1, thinThickness);
                        thin1G = lineH(uv, vibLine + offset1 * 0.9, thinThickness);
                        thin1B = lineH(uv, vibLine + offset1 * 1.1, thinThickness);
                        thin2R = lineH(uv, vibLine - offset2, thinThickness);
                        thin2G = lineH(uv, vibLine - offset2 * 0.9, thinThickness);
                        thin2B = lineH(uv, vibLine - offset2 * 1.1, thinThickness);
                    } else {
                        // Vertical - extra lijnen links en rechts
                        float offset1 = scaledDisturbance * 1.8;
                        float offset2 = scaledDisturbance * 2.3;
                        thin1R = lineV(uv, vibLine + offset1, thinThickness);
                        thin1G = lineV(uv, vibLine + offset1 * 0.9, thinThickness);
                        thin1B = lineV(uv, vibLine + offset1 * 1.1, thinThickness);
                        thin2R = lineV(uv, vibLine - offset2, thinThickness);
                        thin2G = lineV(uv, vibLine - offset2 * 0.9, thinThickness);
                        thin2B = lineV(uv, vibLine - offset2 * 1.1, thinThickness);
                    }

                    // Add thin lines with reduced opacity (subtiel)
                    vec3 thinLine1 = (pink1 * thin1R + pink2 * thin1G + orange * thin1B) * 0.5;
                    vec3 thinLine2 = (pink1 * thin2R + pink2 * thin2G + orange * thin2B) * 0.4;
                    lineColor += thinLine1 + thinLine2;

                    // Light point effect (alleen als we op de lijn zijn)
                    float onLine = max(max(rLine, gLine), bLine);
                    if(onLine > 0.0) {
                        float distToMouse = length(uv - mousePos);
                        float lightInfluence = influence * onLine;

                        // Core light
                        float coreLight = smoothstep(0.16, 0.0, distToMouse) * 1.2;

                        // Lens flare rays
                        float angle = atan(uv.y - mousePos.y, uv.x - mousePos.x);
                        float rays = 0.0;
                        for(float i = 0.0; i < 6.0; i++) {
                            float rayAngle = angle + uTime * 0.3;
                            float ray = abs(sin((rayAngle + i * 3.14159 / 3.0) * 3.0));
                            ray = pow(ray, 20.0);
                            rays += ray * smoothstep(0.4, 0.0, distToMouse);
                        }
                        rays *= 0.15;

                        // RGB split on light point
                        vec2 offset1 = vec2(disturbance * 3.0, disturbance * 3.0);
                        vec2 offset2 = vec2(-disturbance * 3.0, -disturbance * 3.0);
                        float dist1 = length((uv - mousePos) - offset1);
                        float dist2 = distToMouse;
                        float dist3 = length((uv - mousePos) - offset2);

                        float light1 = (coreLight + rays) * smoothstep(0.2, 0.0, dist1) * lightInfluence;
                        float light2 = (coreLight + rays) * smoothstep(0.2, 0.0, dist2) * lightInfluence;
                        float light3 = (coreLight + rays) * smoothstep(0.2, 0.0, dist3) * lightInfluence;

                        vec3 lightPoint = pink1 * light1 + pink2 * light2 + orange * light3;
                        lineColor += lightPoint * 0.5;
                    }

                    return lineColor;
                }

                void main() {
                    // Centered coordinates (-0.5 to 0.5)
                    vec2 uv = vUv - 0.5;

                    // Afstand van muis tot huidige pixel
                    vec2 mousePos = uMouse * 0.5; // scale to UV space
                    float distToMouse = length(uv - mousePos);

                    // Subtielere verstoring radius
                    float influence = smoothstep(0.2, 0.0, distToMouse);

                    // ELEKTRISCHE GLITCH PATROON - subtieler
                    float angle = atan(uv.y - mousePos.y, uv.x - mousePos.x);

                    // Stepped/blocky noise - zachter
                    float glitch1 = fract(sin(floor(uv.x * 30.0 + uTime * 1.5) * 12.9898) * 43758.5453) * 2.0 - 1.0;
                    float glitch2 = fract(sin(floor(uv.y * 25.0 - uTime * 1.0 + angle * 3.0) * 78.233) * 43758.5453) * 2.0 - 1.0;
                    float glitch3 = fract(sin(floor(distToMouse * 40.0 + uTime * 2.0) * 45.164) * 43758.5453) * 2.0 - 1.0;

                    // Random spikes/jitter - minder frequent
                    float spike1 = step(0.92, fract(sin(uTime * 4.0 + uv.x * 20.0) * 43758.5453)) * (glitch1 * 1.2);
                    float spike2 = step(0.95, fract(sin(uTime * 5.0 + uv.y * 18.0) * 12345.6789)) * (glitch2 * 1.0);

                    // Combineer tot subtieler elektrisch patroon
                    float electricBuzz = (glitch1 * 0.3 + glitch2 * 0.25 + glitch3 * 0.15 + spike1 * 0.1 + spike2 * 0.05);

                    // Verstoring - zachter
                    float disturbance = influence * electricBuzz * 0.012;
                    float thickness = 0.0003;

                    // Roze kleurenschema
                    vec3 pink1 = vec3(1.0, 0.3, 0.65);    // Fel roze (offset)
                    vec3 pink2 = vec3(1.0, 0.2, 0.6);     // Medium roze (center)
                    vec3 orange = vec3(1.0, 0.6, 0.3);    // Oranje (andere offset)

                    // === GEKRUISTE LIJNEN (gebruik SINGLE FUNCTION) ===
                    // Horizontal line (no clip bounds = fullscreen)
                    vec3 hLine = drawLineWithEffects(
                        uv, 0.0, 0.0, -1.0, 1.0,
                        disturbance, influence, mousePos, thickness,
                        pink1, pink2, orange, uTime
                    );

                    // Vertical line (no clip bounds = fullscreen)
                    vec3 vLine = drawLineWithEffects(
                        uv, 1.0, 0.0, -1.0, 1.0,
                        disturbance, influence, mousePos, thickness,
                        pink1, pink2, orange, uTime
                    );

                    // Combineer beide lijnen
                    vec3 col = max(hLine, vLine);

                    // Track of we in een box zitten (voor alpha later)
                    bool inAnyBox = false;

                    // NIEUWE ANIMATIE SYSTEEM
                    // Center box (index 0)
                    vec2 centerPos = vec2(0.5, 0.52);
                    vec2 centerSize = vec2(0.2, 0.38);

                    // Target box (final position, links boven - genoeg ruimte voor logo)
                    vec2 targetPos = vec2(0.15, 0.85); // Genoeg ruimte voor logo boven en tekst rechts
                    vec2 targetSize = vec2(0.12, 0.06);

                    // Trail boxes - 15 intermediate boxes tussen center en target (veel vloeiender)
                    // Index: 0=center, 1-15=trail, 16=target
                    vec2 boxCenters[17];
                    vec2 boxSizes[17];

                    boxCenters[0] = centerPos;
                    boxSizes[0] = centerSize;

                    // Bereken 15 trail boxes tussen center en target
                    for(int i = 1; i <= 15; i++) {
                        float t = float(i) / 16.0;
                        boxCenters[i] = mix(centerPos, targetPos, t);
                        boxSizes[i] = mix(centerSize, targetSize, t);
                    }

                    boxCenters[16] = targetPos;
                    boxSizes[16] = targetSize;

                    // Teken alle boxes die zichtbaar zijn
                    // BELANGRIJK: Teken van achter naar voor (16->0) zodat center box bovenop ligt
                    float borderThickness = 0.0003;

                    // Loop BACKWARDS door alle boxes (16=target, 15-1=trail, 0=center)
                    for(int boxIdx = 16; boxIdx >= 0; boxIdx--) {
                        // Bepaal of deze box zichtbaar is
                        bool visible = false;
                        float boxOpacity = 1.0;

                        if(boxIdx == 0) {
                            // Center box: altijd zichtbaar totdat dissolve begint
                            visible = uDissolveIndex < 0.5;
                        } else if(boxIdx >= 1 && boxIdx <= 15) {
                            // Trail boxes: zichtbaar als uTrailCount >= boxIdx
                            visible = uTrailCount >= float(boxIdx);
                            // Opgelost als uDissolveIndex >= boxIdx
                            if(uDissolveIndex >= float(boxIdx) - 0.5) {
                                visible = false;
                            }
                        } else if(boxIdx == 16) {
                            // Target box: zichtbaar tijdens blink EN na trail compleet
                            if(uTargetBlink > 0.5) {
                                visible = true; // Knippert aan
                            } else if(uTrailCount >= 15.0) {
                                visible = true; // Blijft zichtbaar na trail
                            }
                            // Nooit oplossen
                        }

                        if(!visible) continue;

                        vec2 center = boxCenters[boxIdx];
                        vec2 size = boxSizes[boxIdx];
                        vec2 toCenter = abs(vUv - center);

                        // GEEN SCALING - alle boxes gebruiken dezelfde thickness en disturbance
                        // Alleen de lengte van de lijnen is anders door de size

                        // Zwarte achtergrond binnen box
                        bool insideBox = toCenter.x < size.x && toCenter.y < size.y;
                        if(insideBox) {
                            col = vec3(0.0);
                            inAnyBox = true;
                        }

                        // GEBRUIK DEZELFDE FUNCTIE VOOR ALLE BORDERS
                        // Top border (horizontal)
                        vec3 topLine = drawLineWithEffects(
                            vUv, 0.0, center.y + size.y,
                            center.x - size.x, center.x + size.x,
                            disturbance, influence, mousePos, thickness,
                            pink1, pink2, orange, uTime
                        );
                        col = max(col, topLine);

                        // Bottom border (horizontal)
                        vec3 botLine = drawLineWithEffects(
                            vUv, 0.0, center.y - size.y,
                            center.x - size.x, center.x + size.x,
                            disturbance, influence, mousePos, thickness,
                            pink1, pink2, orange, uTime
                        );
                        col = max(col, botLine);

                        // Left border (vertical)
                        vec3 leftLine = drawLineWithEffects(
                            vUv, 1.0, center.x - size.x,
                            center.y - size.y, center.y + size.y,
                            disturbance, influence, mousePos, thickness,
                            pink1, pink2, orange, uTime
                        );
                        col = max(col, leftLine);

                        // Right border (vertical)
                        vec3 rightLine = drawLineWithEffects(
                            vUv, 1.0, center.x + size.x,
                            center.y - size.y, center.y + size.y,
                            disturbance, influence, mousePos, thickness,
                            pink1, pink2, orange, uTime
                        );
                        col = max(col, rightLine);
                    }

                    // Maak alpha gebaseerd op de brightness van col
                    // Binnen boxes: altijd opaque (alpha = 1.0) zodat zwart zichtbaar blijft
                    // Buiten boxes: alpha gebaseerd op brightness (zwart = transparant)
                    float brightness = max(max(col.r, col.g), col.b);
                    float alpha;

                    if(inAnyBox) {
                        // Binnen een box: altijd opaque
                        alpha = 1.0;
                    } else {
                        // Buiten boxes: alpha gebaseerd op brightness
                        alpha = min(brightness * 5.0, 1.0);
                    }

                    gl_FragColor = vec4(col, alpha);
                }
            `,
            transparent: true,
        });

        meshRef.current.geometry = geometry;
        meshRef.current.material = material;
        materialRef.current = material;

        // Update resolution on resize
        const handleResize = () => {
            if (materialRef.current) {
                materialRef.current.uniforms.uResolution.value.set(
                    window.innerWidth,
                    window.innerHeight
                );
            }
        };
        window.addEventListener('resize', handleResize);

        return () => {
            geometry.dispose();
            material.dispose();
            window.removeEventListener('resize', handleResize);
        };
    }, []);

    return <mesh ref={meshRef} />;
}
