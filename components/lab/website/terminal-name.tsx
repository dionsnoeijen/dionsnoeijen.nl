// @ts-nocheck
'use client';

import { useRef, useEffect, useState } from 'react';

export default function TerminalName() {
    const [time, setTime] = useState(0);
    const [typedLines, setTypedLines] = useState<string[]>(['', '']);
    const [fadeOpacity, setFadeOpacity] = useState(0);
    const [startTime, setStartTime] = useState<number | null>(null);
    const [clicked, setClicked] = useState(false);
    const lines = ['> DION_SNOEIJEN', '> DIGITAL_CRAFTSMAN'];

    // Start automatisch na 2.5s (wanneer logo wit is)
    useEffect(() => {
        const timer = setTimeout(() => {
            setStartTime(Date.now());
            setFadeOpacity(1);
        }, 2500);
        return () => clearTimeout(timer);
    }, []);

    // Luister naar klik om te fade out
    useEffect(() => {
        const handleClick = () => {
            if (!clicked) {
                setClicked(true);
            }
        };
        window.addEventListener('click', handleClick);
        return () => window.removeEventListener('click', handleClick);
    }, [clicked]);

    // Timer
    useEffect(() => {
        if (startTime === null) return;

        const interval = setInterval(() => {
            const currentTime = (Date.now() - startTime) / 1000;
            setTime(currentTime);
        }, 50);
        return () => clearInterval(interval);
    }, [startTime]);

    // Fade out bij klik
    useEffect(() => {
        if (clicked) {
            setFadeOpacity(0);
        }
    }, [clicked]);

    // Multi-line typing effect
    useEffect(() => {
        if (startTime === null) return;

        const startDelay = 0; // Start meteen
        const typingSpeed = 80; // ms per character
        const lineDelay = 300; // ms pauze tussen regels

        let typingInterval: NodeJS.Timeout | null = null;

        const timeout = setTimeout(() => {
            let lineIndex = 0;
            let charIndex = 0;

            typingInterval = setInterval(() => {
                if (lineIndex < lines.length) {
                    const currentLine = lines[lineIndex];

                    if (charIndex <= currentLine.length) {
                        setTypedLines(prev => {
                            const newLines = [...prev];
                            newLines[lineIndex] = currentLine.slice(0, charIndex);
                            return newLines;
                        });
                        charIndex++;
                    } else {
                        // Volgende regel
                        lineIndex++;
                        charIndex = 0;
                        // Kleine pauze tussen regels
                        setTimeout(() => {}, lineDelay);
                    }
                } else {
                    if (typingInterval) clearInterval(typingInterval);
                }
            }, typingSpeed);
        }, startDelay);

        return () => {
            clearTimeout(timeout);
            if (typingInterval) clearInterval(typingInterval);
        };
    }, [startTime]);

    const cursorBlink = Math.floor(time * 1.5) % 2 === 0;
    const flicker = 0.85 + (Math.sin(time * 8) * 0.1 + Math.sin(time * 20) * 0.05);

    if (fadeOpacity <= 0) return null;

    return (
        <div
            style={{
                position: 'fixed',
                top: '68%',
                left: '50%',
                transform: 'translate(-50%, -50%)',
                fontSize: '2rem',
                fontFamily: 'monospace',
                fontWeight: 'bold',
                color: '#ffffff',
                textShadow: `
                    2px 0 0 #ff3366,
                    -2px 0 0 #33ffee,
                    0 0 20px rgba(255, 255, 255, 0.5),
                    0 0 40px rgba(255, 255, 255, 0.3)
                `,
                opacity: flicker * fadeOpacity,
                zIndex: 20,
                pointerEvents: 'none',
                letterSpacing: '0.1em',
                animation: 'scanline 8s linear infinite',
                transition: 'opacity 0.3s ease-out',
            }}
        >
            <style jsx>{`
                @keyframes scanline {
                    0%, 100% { filter: brightness(1); }
                    50% { filter: brightness(0.9); }
                }
            `}</style>
            {typedLines.map((line, index) => (
                <div key={index}>
                    {line}
                    {index === typedLines.length - 1 && (
                        <span
                            style={{
                                opacity: cursorBlink ? 1 : 0,
                                marginLeft: '0.2em',
                            }}
                        >
                            _
                        </span>
                    )}
                </div>
            ))}
        </div>
    );
}
