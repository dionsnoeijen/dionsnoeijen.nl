// @ts-nocheck
'use client';

import { useState, useEffect } from 'react';

export default function Logo2D() {
    const [visible, setVisible] = useState(false);
    const [revealProgress, setRevealProgress] = useState(0);
    const [animationStartTime, setAnimationStartTime] = useState<number | null>(null);

    // Luister naar klik om animatie te starten
    useEffect(() => {
        const handleClick = () => {
            if (animationStartTime === null) {
                setAnimationStartTime(Date.now());
            }
        };
        window.addEventListener('click', handleClick);
        return () => window.removeEventListener('click', handleClick);
    }, [animationStartTime]);

    // Check wanneer te verschijnen met glitchy reveal
    useEffect(() => {
        if (animationStartTime === null) return;

        const interval = setInterval(() => {
            const currentTime = (Date.now() - animationStartTime) / 1000;

            // Start glitchy reveal na 1.8s (na logo dissolve + box animatie)
            if (currentTime >= 1.8) {
                setVisible(true);
                const revealDuration = 0.4; // 0.4 seconde glitchy reveal
                const progress = Math.min((currentTime - 1.8) / revealDuration, 1.0);
                setRevealProgress(progress);
            }
        }, 16); // ~60fps
        return () => clearInterval(interval);
    }, [animationStartTime]);

    if (!visible) return null;

    // Target box: x=0.15 (15vw center), size=0.12 (12vw width), y=0.85 (UV, dus 15vh van boven)
    // Box loopt van (15-6)=9vw tot (15+6)=21vw

    // Glitchy scanline reveal effect
    const isRevealing = revealProgress < 1.0;
    const glitchIntensity = isRevealing ? (1.0 - revealProgress) * 3 : 0;

    return (
        <div
            style={{
                position: 'fixed',
                left: '15vw',
                top: '15vh',
                transform: 'translate(-50%, -50%)',
                zIndex: 20,
                pointerEvents: 'none',
                width: '12vw',
                height: '6vh',
                overflow: 'hidden', // Belangrijk voor clip effect
            }}
        >
            <div
                style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px',
                    width: '100%',
                    height: '100%',
                    transform: isRevealing
                        ? `translateY(${(1 - revealProgress) * -100}%)` // Slide in van boven
                        : 'translateY(0)',
                    filter: isRevealing
                        ? `blur(${glitchIntensity * 2}px) brightness(${1 + glitchIntensity * 0.5})`
                        : 'none',
                    animation: isRevealing ? 'scanlineGlitch 0.1s infinite' : 'none',
                }}
            >
            <style jsx>{`
                @keyframes scanlineGlitch {
                    0%, 100% { transform: translateY(0); }
                    25% { transform: translateY(-1px); }
                    50% { transform: translateY(1px); }
                    75% { transform: translateY(-0.5px); }
                }
            `}</style>
            {/* SVG logo - links in de box */}
            <img
                src="/logo.svg"
                alt="DS"
                style={{
                    width: '45px',
                    height: '45px',
                    filter: 'brightness(0) invert(1)', // Maak wit
                    flexShrink: 0,
                }}
            />

            {/* Tekst rechts van logo - binnen de box */}
            <div
                style={{
                    fontFamily: 'monospace',
                    fontSize: '0.85rem',
                    fontWeight: 'bold',
                    color: '#ffffff',
                    whiteSpace: 'nowrap',
                    textShadow: `
                        1px 0 0 #ff3366,
                        -1px 0 0 #33ffee,
                        0 0 10px rgba(255, 255, 255, 0.3)
                    `,
                    lineHeight: '1.3',
                }}
            >
                DION SNOEIJEN<br />
                DIGITAL CRAFTSMAN
            </div>
            </div>
        </div>
    );
}
