// @ts-nocheck
'use client';

import * as THREE from 'three';
import { useRef, useEffect, useState, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export default function LogoMesh() {
    const groupRef = useRef<THREE.Group>(null);
    const materialRef = useRef<THREE.ShaderMaterial>(null);
    const [geometry, setGeometry] = useState<THREE.BufferGeometry | null>(null);
    const [clicked, setClicked] = useState(false);
    const [clickTime, setClickTime] = useState<number | null>(null);

    // Uniforms in useMemo om te voorkomen dat ze opnieuw worden gemaakt
    const uniforms = useMemo(() => ({
        uTime: { value: 0 },
        uMouse: { value: new THREE.Vector2(0, 0) },
        uReveal: { value: 0 },
        uBlack: { value: 0 },
    }), []);

    // Load SVG en converteer naar geometrie
    useEffect(() => {
        const loader = new SVGLoader();
        loader.load(
            '/logo.svg',
            (data) => {
                console.log('SVG loaded!', data);
                const paths = data.paths;
                console.log('Paths:', paths.length);

                // Verzamel alle shapes - maar nu met ExtrudeGeometry voor betere rendering
                const geometries: THREE.BufferGeometry[] = [];

                paths.forEach((path) => {
                    // Skip paths zonder fill (zoals de bounding box rect)
                    if (!path.userData || !path.userData.style || path.userData.style.fill === 'none') {
                        console.log('Skipping path with no fill');
                        return;
                    }

                    const shapes = SVGLoader.createShapes(path);

                    shapes.forEach((shape) => {
                        // Gebruik ExtrudeGeometry met 0 depth voor platte maar correcte geometrie
                        const geometry = new THREE.ExtrudeGeometry(shape, {
                            depth: 0,
                            bevelEnabled: false,
                        });
                        geometries.push(geometry);
                    });
                });

                console.log('Geometries:', geometries.length);

                // Merge alles met BufferGeometryUtils
                if (geometries.length > 0) {
                    const mergedGeometry = mergeGeometries(geometries, false);

                    // Center de geometrie
                    mergedGeometry.computeBoundingBox();
                    const bbox = mergedGeometry.boundingBox!;
                    console.log('BBox MIN:', bbox.min.x, bbox.min.y, bbox.min.z);
                    console.log('BBox MAX:', bbox.max.x, bbox.max.y, bbox.max.z);

                    const center = new THREE.Vector3(
                        -(bbox.max.x + bbox.min.x) / 2,
                        -(bbox.max.y + bbox.min.y) / 2,
                        0
                    );
                    mergedGeometry.translate(center.x, center.y, center.z);

                    // Schaal naar redelijke grootte (SVG is HEEL groot)
                    // Y negatief om SVG om te draaien (SVG Y loopt van boven naar beneden)
                    const scale = 0.004; // 2x groter
                    mergedGeometry.scale(scale, -scale, scale);

                    mergedGeometry.computeBoundingBox();
                    const finalBox = mergedGeometry.boundingBox!;
                    console.log('Final BBox MIN:', finalBox.min.x, finalBox.min.y, finalBox.min.z);
                    console.log('Final BBox MAX:', finalBox.max.x, finalBox.max.y, finalBox.max.z);
                    console.log('Final SIZE:',
                        finalBox.max.x - finalBox.min.x,
                        finalBox.max.y - finalBox.min.y
                    );

                    setGeometry(mergedGeometry);
                }
            },
            undefined,
            (error) => {
                console.error('Error loading SVG:', error);
            }
        );
    }, []);

    // Mouse tracking
    const mouse = useRef({ x: 0, y: 0 });

    useEffect(() => {
        const handleMouseMove = (e: MouseEvent) => {
            // Convert to normalized coordinates (-1 to 1)
            mouse.current.x = (e.clientX / window.innerWidth) * 2 - 1;
            mouse.current.y = -(e.clientY / window.innerHeight) * 2 + 1;
        };
        window.addEventListener('mousemove', handleMouseMove);
        return () => window.removeEventListener('mousemove', handleMouseMove);
    }, []);

    // Listen for click to start dissolve
    useEffect(() => {
        const handleClick = () => {
            if (!clicked) {
                setClicked(true);
                setClickTime(Date.now());
            }
        };
        window.addEventListener('click', handleClick);
        return () => window.removeEventListener('click', handleClick);
    }, [clicked]);

    // Animatie + mouse update + fade out
    useFrame(({ clock }) => {
        if (materialRef.current) {
            const time = clock.getElapsedTime();
            materialRef.current.uniforms.uTime.value = time;
            materialRef.current.uniforms.uMouse.value.set(mouse.current.x, mouse.current.y);
            // Reveal animatie over 1.5 seconden
            materialRef.current.uniforms.uReveal.value = Math.min(time / 1.5, 1.0);

            // Black pixel dissolve effect - start pas na klik!
            let blackProgress = 0;
            if (clicked && clickTime !== null) {
                const timeSinceClick = (Date.now() - clickTime) / 1000;
                const blackDuration = 0.8; // 0.8 seconde voor snellere black dissolve
                blackProgress = Math.min(timeSinceClick / blackDuration, 1.0);
            }
            materialRef.current.uniforms.uBlack.value = blackProgress;
        }
    });

    if (!geometry) return null;

    return (
        <mesh geometry={geometry} position={[0, 0.5, 0.1]}>
            <shaderMaterial
                ref={materialRef}
                uniforms={uniforms}
                vertexShader={`
                    varying vec3 vPosition;
                    varying vec2 vUv;

                    void main() {
                        vPosition = position;
                        vUv = uv;
                        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                    }
                `}
                fragmentShader={`
                    uniform float uTime;
                    uniform float uReveal;
                    uniform float uBlack;
                    varying vec3 vPosition;

                    // Hash voor random vierkantjes
                    float hash21(vec2 f){
                        return fract(sin(dot(f,vec2(12.9898,78.233)))*43758.5453);
                    }

                    // 3D noise voor texture detail
                    float hash(vec3 p){
                        p = fract(p * 0.3183099 + 0.1);
                        p *= 17.0;
                        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
                    }

                    float noise(vec3 x){
                        vec3 p = floor(x);
                        vec3 f = fract(x);
                        f = f * f * (3.0 - 2.0 * f);

                        return mix(
                            mix(mix(hash(p + vec3(0,0,0)), hash(p + vec3(1,0,0)), f.x),
                                mix(hash(p + vec3(0,1,0)), hash(p + vec3(1,1,0)), f.x), f.y),
                            mix(mix(hash(p + vec3(0,0,1)), hash(p + vec3(1,0,1)), f.x),
                                mix(hash(p + vec3(0,1,1)), hash(p + vec3(1,1,1)), f.x), f.y),
                            f.z
                        );
                    }

                    // FBM - meerdere levels van noise
                    float fbm(vec3 p) {
                        float value = 0.0;
                        float amplitude = 0.5;
                        float frequency = 1.0;

                        // 4 octaves van noise
                        for(int i = 0; i < 4; i++) {
                            value += amplitude * noise(p * frequency);
                            frequency *= 2.0;
                            amplitude *= 0.5;
                        }

                        return value;
                    }

                    void main() {
                        vec3 p = vPosition;

                        // Grid grootte
                        float gridSize = 0.1;
                        vec2 cellSize = vec2(gridSize);
                        vec2 cellId = floor(p.xy / cellSize);

                        // Random subdivision - maak sommige cells kleiner
                        if(hash21(cellId + 0.31) < 0.5){
                            cellSize /= 2.0;
                            cellId = floor(p.xy / cellSize);
                        }
                        if(hash21(cellId + 0.41) < 0.5){
                            cellSize /= 2.0;
                            cellId = floor(p.xy / cellSize);
                        }

                        // Random goud/bruin tint per cell
                        float cellHash = hash21(cellId);

                        // High-tech metallic kleuren
                        vec3 darkMetal = vec3(0.15, 0.18, 0.22);   // Donker blauw-grijs
                        vec3 mediumMetal = vec3(0.3, 0.35, 0.42);  // Medium grijs-blauw
                        vec3 lightMetal = vec3(0.5, 0.55, 0.65);   // Licht metallic
                        vec3 cyaan = vec3(0.2, 0.4, 0.5);          // Cyaan accent

                        // Mix tussen de kleuren gebaseerd op cell hash
                        vec3 col;
                        if(cellHash < 0.25) {
                            col = mix(darkMetal, mediumMetal, fract(cellHash * 4.0));
                        } else if(cellHash < 0.5) {
                            col = mix(mediumMetal, lightMetal, fract((cellHash - 0.25) * 4.0));
                        } else if(cellHash < 0.75) {
                            col = mix(lightMetal, cyaan, fract((cellHash - 0.5) * 4.0));
                        } else {
                            col = mix(cyaan, darkMetal, fract((cellHash - 0.75) * 4.0));
                        }

                        // Meerdere levels van noise voor texture detail
                        float noise1 = fbm(p * 3.0);      // Grote details
                        float noise2 = fbm(p * 8.0);      // Middelgrote details
                        float noise3 = fbm(p * 20.0);     // Kleine details

                        // Combineer noise levels
                        float noiseDetail = noise1 * 0.5 + noise2 * 0.3 + noise3 * 0.2;

                        // Apply noise variatie op de kleur - MEER om cell edges te verbergen
                        col *= 0.6 + noiseDetail * 0.7;

                        // Extra blur tussen cells door positionele noise
                        float edgeSoften = fbm(p * 15.0) * 0.2;
                        col += col * edgeSoften;

                        // Geen subtiele donkere grid lines meer - we gebruiken roze hieronder

                        // Oplichtende lijn (diagonaal van linksboven naar rechtsonder)
                        // De lijn beweegt supersnel met meer delay tussen herhalingen
                        float linePos = mod(uTime * 8.0, 20.0) - 10.0; // Speed 8, herhaalt elke 2.5 sec

                        // Check of deze cell door de lijn geraakt wordt
                        vec2 cellCenter = (cellId + 0.5) * cellSize;

                        // Diagonaal: x - y geeft een schuine lijn
                        float diagonal = cellCenter.x - cellCenter.y;

                        // Verstoring voor elektrisch effect
                        // Noise gebaseerd op positie en tijd voor zigzag effect
                        float disturbance1 = noise(vec3(cellCenter * 5.0, uTime * 3.0)) - 0.5;
                        float disturbance2 = noise(vec3(cellCenter * 10.0, uTime * 5.0)) - 0.5;
                        float totalDisturbance = (disturbance1 * 0.15 + disturbance2 * 0.08);

                        // Apply verstoring op de diagonale lijn
                        float distToLine = abs(diagonal - (linePos + totalDisturbance));

                        // Nog bredere lijn voor de nieuwe gradient
                        float glow = smoothstep(0.9, 0.0, distToLine);

                        // Bereken brightness van de onderliggende kleur
                        float baseBrightness = (col.r + col.g + col.b) / 3.0;

                        // Kleuren voor symmetrische gradient
                        vec3 yellowWhite = vec3(1.0, 0.95, 0.7);  // Geel-wit centrum
                        vec3 pink = vec3(1.0, 0.2, 0.6);          // Roze
                        vec3 orange = vec3(1.0, 0.8, 0.2);        // Veel feller oranje (bijna geel)

                        // Normalized afstand (0 = centrum, 1 = rand)
                        float normalizedDist = distToLine / 0.9;

                        // Symmetrische gradient: oranje -> roze -> geel/wit -> roze -> oranje
                        vec3 glowColor;
                        float extraBoost = 1.0;  // Extra boost voor specifieke zones

                        if(normalizedDist < 0.2) {
                            // Centrum: geel-wit (alleen fel voor lichte blokjes)
                            float brightness = smoothstep(0.4, 0.7, baseBrightness);
                            glowColor = mix(pink, yellowWhite, brightness);
                        } else if(normalizedDist < 0.4) {
                            // Middenzone: roze (smaller)
                            float t = (normalizedDist - 0.2) / 0.2;
                            vec3 centerCol = mix(pink, yellowWhite, smoothstep(0.4, 0.7, baseBrightness));
                            glowColor = mix(centerCol, pink, smoothstep(0.0, 1.0, t));
                        } else {
                            // Bredere oranje zone: roze naar oranje (40% tot 100% = 60% ruimte)
                            float t = (normalizedDist - 0.4) / 0.6;
                            glowColor = mix(pink, orange, smoothstep(0.0, 1.0, t));
                            // Extra boost voor het oranje
                            extraBoost = 1.0 + t * 1.8;  // Tot 2.8x feller aan de randen
                        }

                        // Glow intensity met extra boost voor oranje
                        float glowIntensity = mix(1.5, 2.5, baseBrightness) * mix(0.6, 1.0, 1.0 - normalizedDist) * extraBoost;

                        // Elektrisch flickering effect - VEEL STERKER voor cyberpunk
                        float flicker1 = noise(vec3(cellCenter * 3.0, uTime * 12.0));
                        float flicker2 = noise(vec3(cellCenter * 7.0, uTime * 25.0));
                        float flicker3 = noise(vec3(cellCenter * 15.0, uTime * 40.0));
                        float flickering = 0.7 + flicker1 * 0.2 + flicker2 * 0.15 + flicker3 * 0.1;

                        // Random electric glitches
                        float glitchChance = hash21(cellId + floor(uTime * 5.0));
                        float glitch = step(0.98, glitchChance) * 2.0; // 2% kans op hevige spike

                        // Voeg glow toe met flickering en glitches
                        col += glowColor * glow * glowIntensity * flickering * (1.0 + glitch);

                        // Grid overlay gebaseerd op de random subdivided cells
                        vec2 cellPos = mod(p.xy, cellSize) / cellSize;

                        // Bredere scherpe lijnen op de randen van elke cell
                        float gridLineWidth = 0.06;  // 2x breder
                        float gridH = smoothstep(gridLineWidth, 0.0, cellPos.y);
                        gridH += smoothstep(gridLineWidth, 0.0, 1.0 - cellPos.y);
                        float gridV = smoothstep(gridLineWidth, 0.0, cellPos.x);
                        gridV += smoothstep(gridLineWidth, 0.0, 1.0 - cellPos.x);
                        float gridLines = max(gridH, gridV);

                        // Feller roze kleur voor de grid lijnen
                        vec3 gridColor = vec3(1.0, 0.3, 0.65);  // Meer verzadigd roze

                        // Subtiel pulserend effect
                        float gridPulse = 0.5 + 0.5 * sin(uTime * 2.0);
                        float gridAlpha = gridLines * 0.95 * (0.98 + gridPulse * 0.02);  // Feller

                        // Blend grid over het logo
                        col = mix(col, gridColor, gridAlpha);

                        // CYBERPUNK EFFECTEN
                        // Scanlines voor CRT effect
                        float scanline = sin(p.y * 100.0 + uTime * 5.0) * 0.5 + 0.5;
                        scanline = pow(scanline, 3.0) * 0.1;
                        col *= 1.0 - scanline;

                        // Random horizontal glitch bars
                        float glitchBar = step(0.995, hash21(vec2(floor(p.y * 20.0), floor(uTime * 3.0))));
                        if(glitchBar > 0.0) {
                            // Color shift bij glitch
                            col.r += 0.3;
                            col.g -= 0.1;
                        }

                        // Subtiele chromatic aberration op de edges
                        float edgeDist = length(p.xy) * 0.3;
                        col.r *= 1.0 + edgeDist * 0.1;
                        col.b *= 1.0 - edgeDist * 0.1;

                        // GLITCHY REVEAL EFFECT
                        if(uReveal < 1.0) {
                            // Scanline die van boven naar beneden gaat
                            float scanY = mix(-1.5, 1.5, uReveal);

                            // Random offset per cell voor glitchy effect
                            float cellRevealOffset = hash21(cellId) * 0.3 - 0.15;
                            float revealY = p.y - cellRevealOffset;

                            // Verberg alles boven de scanline
                            if(revealY > scanY) {
                                discard;
                            }

                            // Glitchy zone net onder de scanline
                            float distToScan = scanY - revealY;
                            if(distToScan < 0.3) {
                                // Random flicker
                                float flicker = hash21(cellId + floor(uTime * 30.0));
                                if(flicker < 0.3) {
                                    discard;
                                }

                                // Chromatic aberration sterker tijdens reveal
                                float aberration = (0.3 - distToScan) * 3.0;
                                col.r += aberration * 0.3;
                                col.b -= aberration * 0.2;

                                // Random color glitches
                                if(flicker > 0.9) {
                                    col.r += 0.5;
                                    col.g *= 0.5;
                                }
                            }
                        }

                        // Na reveal: scanline van BOVEN naar BENEDEN maakt het wit
                        if(uReveal >= 1.0) {
                            // Start na reveal, loopt over ~1 seconde van boven naar beneden
                            float whiteTime = uTime - 1.5; // Tijd sinds reveal klaar is
                            float whiteDuration = 1.0;

                            if(whiteTime > 0.0 && whiteTime < whiteDuration) {
                                // Scanline beweegt van BOVEN (1.5) naar BENEDEN (-1.5)
                                float whiteScanY = mix(1.5, -1.5, whiteTime / whiteDuration);

                                // Random offset per cell voor glitchy effect
                                float cellWhiteOffset = hash21(cellId) * 0.2 - 0.1;
                                float cellY = p.y - cellWhiteOffset;

                                // Alles BOVEN de scanline wordt wit
                                if(cellY > whiteScanY) {
                                    col = vec3(1.0);
                                }

                                // Glitchy zone net boven de scanline
                                float distToWhiteScan = cellY - whiteScanY;
                                if(distToWhiteScan > -0.3 && distToWhiteScan < 0.0) {
                                    float flicker = hash21(cellId + floor(uTime * 30.0));
                                    if(flicker < 0.3) {
                                        col = vec3(1.0);
                                    }
                                }
                            } else if(whiteTime >= whiteDuration) {
                                // Na de scanline: alles wit
                                col = vec3(1.0);
                            }
                        }

                        // PIXEL DISSOLVE TO BLACK - van ONDER naar BOVEN
                        if(uBlack > 0.0) {
                            // Random threshold per pixel (cell-based)
                            float pixelRandom = hash21(cellId);

                            // Y-positie bepaalt wanneer deze pixel zwart wordt
                            // Normaliseer Y van -1.5..1.5 naar 0..1 (onder naar boven)
                            float normalizedY = (p.y + 1.5) / 3.0;

                            // Voeg random offset toe voor pixel dissolve effect
                            float dissolveThreshold = normalizedY + (pixelRandom - 0.5) * 0.3;

                            // Deze pixel wordt zwart en dan discard
                            if(uBlack > dissolveThreshold) {
                                // Eerst kort zwart worden, dan verdwijnen
                                float pixelProgress = (uBlack - dissolveThreshold);

                                if(pixelProgress < 0.08) {
                                    // Fase 1: Word zwart
                                    col = vec3(0.0);
                                } else {
                                    // Fase 2: Verdwijn (discard)
                                    discard;
                                }
                            }

                            // Flicker effect aan de rand van de dissolve wave
                            float edgeFade = uBlack - dissolveThreshold;
                            if(edgeFade > -0.08 && edgeFade < 0.0) {
                                float flicker = hash21(cellId + floor(uTime * 30.0));
                                if(flicker < 0.3) {
                                    col = vec3(0.0);
                                }
                            }
                        }

                        gl_FragColor = vec4(col, 1.0);
                    }
                `}
                side={THREE.DoubleSide}
                transparent={false}
            />
        </mesh>
    );
}
