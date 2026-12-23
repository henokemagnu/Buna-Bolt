import React, { useEffect, useRef, useState } from 'react';

interface StudioIntroProps {
  onCrossfadeStart: () => void;
  onComplete: () => void;
}

const WORDMARK_REVEAL_MS = 1000;
const PRESENTS_REVEAL_MS = 2300;
const CROSSFADE_START_MS = 9550;
const CROSSFADE_DURATION_MS = 450;

export function StudioIntro({ onCrossfadeStart, onComplete }: StudioIntroProps) {
  const [showEmblem, setShowEmblem] = useState(false);
  const [showWordmark, setShowWordmark] = useState(false);
  const [showPresents, setShowPresents] = useState(false);
  const [crossfading, setCrossfading] = useState(false);
  const onCrossfadeRef = useRef(onCrossfadeStart);
  const onCompleteRef = useRef(onComplete);
  onCrossfadeRef.current = onCrossfadeStart;
  onCompleteRef.current = onComplete;

  useEffect(() => {
    let wordmarkTimer = 0;
    let presentsTimer = 0;
    let fadeTimer = 0;
    let doneTimer = 0;
    const rafId = requestAnimationFrame(() => {
      setShowEmblem(true);
      wordmarkTimer = window.setTimeout(() => setShowWordmark(true), WORDMARK_REVEAL_MS);
      presentsTimer = window.setTimeout(() => setShowPresents(true), PRESENTS_REVEAL_MS);
      fadeTimer = window.setTimeout(() => {
        setCrossfading(true);
        onCrossfadeRef.current();
      }, CROSSFADE_START_MS);
      doneTimer = window.setTimeout(
        () => onCompleteRef.current(),
        CROSSFADE_START_MS + CROSSFADE_DURATION_MS,
      );
    });

    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(wordmarkTimer);
      window.clearTimeout(presentsTimer);
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, []);

  return (
    <div
      data-testid="studio-intro"
      aria-label="Teff Tech Game Studio Presents"
      className={`absolute inset-0 z-50 bg-black flex flex-col items-center justify-center px-6 pb-8 select-none transition-opacity duration-[450ms] ease-in-out ${
        crossfading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Teff Grain Stalks + Hanging Gamepad Emblem (vector replica of studio splash) */}
      <div
        className={`w-[72%] max-w-[270px] -mt-6 transition-all duration-[1200ms] ease-out ${
          showEmblem ? 'opacity-100 scale-100' : 'opacity-0 scale-95'
        }`}
      >
        <svg
          viewBox="0 0 260 215"
          className="w-full h-auto overflow-visible"
          role="img"
          aria-label="Teff Tech Game Studio emblem"
        >
          {/* Main sweeping Teff stalks arching up & right */}
          <path
            d="M44 202 C56 142 104 68 202 24"
            fill="none"
            stroke="#c9c9ce"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <path
            d="M44 202 C46 138 78 72 146 18"
            fill="none"
            stroke="#b8b8be"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path
            d="M46 202 C72 156 122 104 218 68"
            fill="none"
            stroke="#a8a8b0"
            strokeWidth="2"
            strokeLinecap="round"
          />

          {/* Sweeping basal leaf */}
          <path
            d="M44 202 C48 164 62 128 84 98 C72 134 64 166 50 202 Z"
            fill="#c9c9ce"
          />
          <path
            d="M43 202 C35 168 38 134 52 104 C48 138 48 168 47 202 Z"
            fill="#b4b4bc"
          />

          {/* Teff grain spikelet clusters draping along the panicles */}
          {[
            [118, 72, 18],
            [134, 58, 24],
            [152, 46, 28],
            [170, 36, 32],
            [188, 28, 35],
            [128, 38, 12],
            [142, 24, 16],
            [156, 15, 20],
            [112, 52, 10],
            [148, 88, 32],
            [168, 76, 36],
            [188, 66, 38],
            [208, 58, 42],
            [166, 52, 28],
            [186, 42, 34],
            [204, 34, 36],
          ].map(([cx, cy, ang], idx) => (
            <g key={idx} transform={`translate(${cx}, ${cy}) rotate(${ang})`}>
              <path
                d="M0 0 Q10 6 16 18 M0 0 Q5 11 4 21 M-2 2 Q-8 10 -6 20"
                fill="none"
                stroke="#b8b8be"
                strokeWidth="1.2"
                strokeLinecap="round"
              />
              <ellipse cx="14" cy="16" rx="2.6" ry="5.5" transform="rotate(-24 14 16)" fill="#d4d4d8" />
              <ellipse cx="5" cy="19" rx="2.5" ry="5.2" transform="rotate(-6 5 19)" fill="#e4e4e7" />
              <ellipse cx="-5" cy="18" rx="2.4" ry="4.8" transform="rotate(14 -5 18)" fill="#c9c9ce" />
            </g>
          ))}

          {/* Thin cord descending from stem to miniature white gamepad */}
          <path
            d="M84 128 C78 140 80 148 92 152"
            fill="none"
            stroke="#d4d4d8"
            strokeWidth="1.7"
            strokeLinecap="round"
          />

          {/* Compact monochrome controller */}
          <g transform="translate(72, 150) rotate(5)">
            <path
              d="M11 4 H33 C38 4 42 9 43 16 L45 25 C45.8 28.5 42.5 31 39.2 29.5 L32 23 H12 L4.8 29.5 C1.5 31 -1.8 28.5 -1 25 L1 16 C2 9 6 4 11 4 Z"
              fill="#e4e4e7"
            />
            {/* D-pad on left */}
            <rect x="9.5" y="10" width="2.6" height="8" rx="0.6" fill="#09090b" />
            <rect x="6.8" y="12.7" width="8" height="2.6" rx="0.6" fill="#09090b" />
            {/* Face buttons on right */}
            <circle cx="32.5" cy="11.2" r="1.3" fill="#09090b" />
            <circle cx="35.3" cy="14" r="1.3" fill="#09090b" />
            <circle cx="29.7" cy="14" r="1.3" fill="#09090b" />
            <circle cx="32.5" cy="16.8" r="1.3" fill="#09090b" />
            {/* Center tiny dual sticks */}
            <circle cx="17.5" cy="18.2" r="1.9" fill="#09090b" />
            <circle cx="26.5" cy="18.2" r="1.9" fill="#09090b" />
          </g>
        </svg>
      </div>

      {/* TEFF TECH + GAME STUDIO lockup */}
      <div
        className={`text-center -mt-1 transition-all duration-[1100ms] ease-out ${
          showWordmark ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'
        }`}
      >
        <div
          className="text-[28px] sm:text-[31px] font-extrabold tracking-[0.12em] text-white leading-none"
          style={{ fontFamily: "'Orbitron', 'Plus Jakarta Sans', sans-serif" }}
        >
          TEFF TECH
        </div>
        <div className="mt-1.5 text-[12px] font-bold tracking-[0.42em] text-[#e4e4e7] uppercase pl-[0.42em]">
          GAME STUDIO
        </div>

        {/* Script "Presents..." sliding/revealing smoothly during the 10s intro */}
        <div className="mt-3 h-10 flex items-center justify-center overflow-hidden">
          <div
            className="text-[27px] text-[#f4f4f5] leading-none transition-all duration-[1600ms] ease-out"
            style={{
              fontFamily: "'Kaushan Script', 'Brush Script MT', cursive",
              clipPath: showPresents ? 'inset(0 0% 0 0)' : 'inset(0 100% 0 0)',
              opacity: showPresents ? 1 : 0.08,
            }}
          >
            Presents<span className="tracking-widest">...</span>
          </div>
        </div>
      </div>
    </div>
  );
}
