// @ts-nocheck
'use client';

import { Canvas, useFrame } from '@react-three/fiber';
import { Stats } from '@react-three/drei';
import RGBLine from './rgb-line';
import LogoMesh from './logo-mesh';
import TerminalName from './terminal-name';
import Logo2D from './logo-2d';
import { Man } from './man';
import { Swirl } from './swirl';
import { Glow } from './glow';
import { Aurora } from './aurora';
import { HologramMenu } from './hologram-menu';
import { EffectComposer, Outline, ToneMapping, Glitch } from '@react-three/postprocessing';
import { BlendFunction, ToneMappingMode, KernelSize, GlitchMode } from 'postprocessing';
import { useRef, useEffect } from 'react';
import * as THREE from 'three';

function MouseTracker() {
    const mouseRef = useRef({ x: 0, y: 0 });

    useEffect(() => {
        const handleMouseMove = (e: globalThis.MouseEvent) => {
            mouseRef.current.x = (e.clientX / window.innerWidth) * 2 - 1;
            mouseRef.current.y = -(e.clientY / window.innerHeight) * 2 + 1;
        };

        window.addEventListener('mousemove', handleMouseMove);
        return () => window.removeEventListener('mousemove', handleMouseMove);
    }, []);

    useFrame(({ mouse }) => {
        // Update Three.js mouse state from window events
        mouse.x = mouseRef.current.x;
        mouse.y = mouseRef.current.y;
    });

    return null;
}

function CameraAnimation() {
    const basePosition = new THREE.Vector3(2.148, -0.417, 4.319);
    const baseTarget = new THREE.Vector3(0.072, -0.096, -0.162);

    useFrame(({ camera, clock }) => {
        const t = clock.getElapsedTime();

        // Veel duidelijkere beweging met grotere amplitude
        const offsetX = Math.sin(t * 0.3) * 0.5 + Math.sin(t * 0.17) * 0.25;
        const offsetY = Math.cos(t * 0.25) * 0.4 + Math.sin(t * 0.33) * 0.2;
        const offsetZ = Math.sin(t * 0.28) * 0.3 + Math.cos(t * 0.35) * 0.15;

        // Apply to camera position
        camera.position.x = basePosition.x + offsetX;
        camera.position.y = basePosition.y + offsetY;
        camera.position.z = basePosition.z + offsetZ;

        // Target movement voor natuurlijke drift
        const targetOffsetX = Math.sin(t * 0.2) * 0.15;
        const targetOffsetY = Math.cos(t * 0.24) * 0.12;
        const targetOffsetZ = Math.sin(t * 0.22) * 0.1;

        const newTarget = new THREE.Vector3(
            baseTarget.x + targetOffsetX,
            baseTarget.y + targetOffsetY,
            baseTarget.z + targetOffsetZ
        );

        camera.lookAt(newTarget);
    });

    return null;
}

export default function BlankCanvas() {
    const manRef = useRef<THREE.Group>(null);

    return (
        <>
            {/* Aurora background layer - onderste laag met zwarte achtergrond */}
            <Canvas
                style={{
                    background: 'black',
                    position: 'fixed',
                    top: 0,
                    left: 0,
                    width: '100vw',
                    height: '100vh',
                    zIndex: 0,
                    pointerEvents: 'none',
                }}
                camera={{ position: [0, 0, 5], fov: 50 }}
            >
                <MouseTracker />
                <Aurora />
            </Canvas>

            {/* RGB lines layer - transparant bovenop aurora */}
            <Canvas
                style={{
                    background: 'transparent',
                    position: 'fixed',
                    top: 0,
                    left: 0,
                    width: '100vw',
                    height: '100vh',
                    zIndex: 1,
                    pointerEvents: 'none',
                }}
                camera={{ position: [0, 0, 5], fov: 50 }}
                gl={{ alpha: true }}
            >
                <MouseTracker />
                <RGBLine />
            </Canvas>

            {/* 3D Logo layer (no mouse events) */}
            <Canvas
                style={{
                    background: 'transparent',
                    position: 'fixed',
                    top: 0,
                    left: 0,
                    width: '100vw',
                    height: '100vh',
                    zIndex: 2,
                    pointerEvents: 'none',
                }}
                camera={{ position: [0, 0, 5], fov: 50 }}
                gl={{ alpha: true }}
            >
                <LogoMesh />
            </Canvas>

            {/* 3D Character layer - fullscreen */}
            <Canvas
                style={{
                    background: 'transparent',
                    position: 'fixed',
                    top: 0,
                    left: 0,
                    width: '100vw',
                    height: '100vh',
                    zIndex: 2,
                    pointerEvents: 'none',
                }}
                camera={{
                    position: [0, 0, 5],
                    fov: 60
                }}
                gl={{ preserveDrawingBuffer: true, alpha: true }}
            >
                <ambientLight intensity={1.0} />
                <directionalLight position={[5, 5, 5]} intensity={1} />

                {/* Man character met effects - uitgezet */}
                {/* <group ref={manRef} position={[0, -1, 0]} renderOrder={1}>
                    <Man />
                </group>

                <mesh position={[0, -1, 0]}>
                    <Swirl />
                </mesh> */}

                <group position={[0, -0.5, 0]}>
                    <Glow />
                </group>

                <CameraAnimation />

                <EffectComposer multisampling={0} autoClear={false}>
                    <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
                    <Glitch
                        delay={[4.0, 12.0]}
                        duration={[0.05, 0.15]}
                        strength={[0.1, 0.2]}
                        mode={GlitchMode.SPORADIC}
                        active
                        ratio={0.1}
                    />
                    {/* <Outline
                        selection={[manRef]}
                        selectionLayer={1}
                        blendFunction={BlendFunction.ADD}
                        edgeStrength={20}
                        pulseSpeed={0.1}
                        visibleEdgeColor={0xffffff}
                        hiddenEdgeColor={0xffffff}
                        kernelSize={KernelSize.SMALL}
                        blur
                        xRay={false}
                    /> */}
                </EffectComposer>
            </Canvas>

            {/* Terminal name overlay */}
            <TerminalName />

            {/* 2D Logo + text (appears after box animation) */}
            <Logo2D />

            {/* Vignette overlay */}
            <div
                style={{
                    position: 'fixed',
                    top: 0,
                    left: 0,
                    width: '100vw',
                    height: '100vh',
                    zIndex: 10,
                    pointerEvents: 'none',
                    background: 'radial-gradient(circle, transparent 60%, rgba(0, 0, 0, 0.6) 85%, rgba(0, 0, 0, 1.0) 100%)',
                }}
            />
        </>
    );
}
