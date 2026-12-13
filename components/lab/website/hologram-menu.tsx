// @ts-nocheck
'use client'

import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { Text } from '@react-three/drei'

interface MenuItem {
    label: string
    onClick: () => void
}

interface HologramMenuProps {
    items?: MenuItem[]
}

export function HologramMenu({ items = [
    { label: 'HOME', onClick: () => console.log('Home') },
    { label: 'ABOUT', onClick: () => console.log('About') },
    { label: 'WORK', onClick: () => console.log('Work') },
    { label: 'CONTACT', onClick: () => console.log('Contact') },
] }: HologramMenuProps) {
    const groupRef = useRef<THREE.Group>(null)
    const scanLineRef = useRef<THREE.Mesh>(null)

    useFrame((state) => {
        const time = state.clock.getElapsedTime()

        // Rotate entire menu slowly
        if (groupRef.current) {
            groupRef.current.rotation.y = time * 0.15
        }

        // Scan line movement
        if (scanLineRef.current) {
            scanLineRef.current.position.y = Math.sin(time * 2) * 0.8
        }
    })

    return (
        <group ref={groupRef} position={[0, 0, 0]}>
            {/* Outer ring - single thin wireframe */}
            <mesh rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[2.5, 0.01, 8, 64]} />
                <meshBasicMaterial
                    color="#ff3366"
                    transparent
                    opacity={0.8}
                    wireframe
                />
            </mesh>

            {/* Inner ring - thinner */}
            <mesh rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[1.8, 0.008, 8, 64]} />
                <meshBasicMaterial
                    color="#33ffee"
                    transparent
                    opacity={0.6}
                    wireframe
                />
            </mesh>

            {/* Scan line */}
            <mesh ref={scanLineRef} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[2.5, 0.015, 8, 64]} />
                <meshBasicMaterial
                    color="#ffffff"
                    transparent
                    opacity={0.4}
                />
            </mesh>

            {/* Menu items - minimal boxes */}
            {items.map((item, i) => {
                const angle = (i / items.length) * Math.PI * 2 - Math.PI / 2
                const radius = 2.5
                const x = Math.cos(angle) * radius
                const z = Math.sin(angle) * radius

                return (
                    <group key={i} position={[x, 0, z]} rotation={[0, -angle, 0]}>
                        {/* Sharp text - monospace style */}
                        <Text
                            position={[0, 0, 0.1]}
                            fontSize={0.2}
                            color="#ffffff"
                            anchorX="center"
                            anchorY="middle"
                            letterSpacing={0.1}
                        >
                            {item.label}
                        </Text>

                        {/* Minimal box frame */}
                        <lineSegments>
                            <edgesGeometry args={[new THREE.BoxGeometry(1.2, 0.4, 0.02)]} />
                            <lineBasicMaterial color="#ff3366" transparent opacity={0.8} />
                        </lineSegments>
                    </group>
                )
            })}

            {/* Center cross/target */}
            <mesh>
                <boxGeometry args={[0.3, 0.02, 0.02]} />
                <meshBasicMaterial color="#33ffee" />
            </mesh>
            <mesh>
                <boxGeometry args={[0.02, 0.3, 0.02]} />
                <meshBasicMaterial color="#33ffee" />
            </mesh>
        </group>
    )
}
