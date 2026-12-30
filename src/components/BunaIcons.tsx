import React, { useState } from 'react';
import type { PowerUpType } from '../game/types';

export function BunaBoltAppIcon({ className = 'w-14 h-14 rounded-2xl border-2 border-[#f59e0b]' }: { className?: string }) {
  const [failed, setFailed] = useState(false);

  return (
    <div
      data-testid="buna-app-icon"
      className={`relative overflow-hidden bg-[#241309] select-none ${className}`}
    >
      {failed ? (
        <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#3b1d0e] to-[#1a0c04] p-2 text-center">
          <SiniSvgIcon className="w-1/2 h-1/2" />
        </div>
      ) : (
        <img
          src="/assets/aistudio/Picsart_26-12-16_15-18-27-003_no_ai_metadata_8e05117c.jpg"
          alt="Buna Bolt"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover pointer-events-none"
        />
      )}
    </div>
  );
}

export function SiniSvgIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      {/* Flared cream porcelain Sini body + stepped foot ring matching reference photo */}
      <path
        d="M2.6 7.4C2.9 9 4 9.7 4.4 11.4c.7 3.2 2 5.4 3.6 6.4v1.6c0 .7.5 1.1 1.2 1.1h5.6c.7 0 1.2-.4 1.2-1.1v-1.6c1.6-1 2.9-3.2 3.6-6.4.4-1.7 1.5-2.4 1.8-4H2.6z"
        fill="#f4f0e6"
        stroke="#2a1910"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      {/* Rolled cream porcelain rim + dark buna coffee */}
      <ellipse cx="12" cy="7.2" rx="9.4" ry="2.7" fill="#f4f0e6" stroke="#2a1910" strokeWidth="1.15" />
      <ellipse cx="12" cy="7.3" rx="7.6" ry="1.75" fill="#261913" />
      {/* Subtle porcelain collar seam below rim */}
      <path d="M4.2 9.6c2.6.8 13 .8 15.6 0" fill="none" stroke="#d5cdbd" strokeWidth="0.85" />

      {/* Left & right brick-red almond leaves */}
      <path d="M6.3 11.4c.8 1.5.9 3.6.3 5.2-.9-1.4-1.1-3.5-.3-5.2z" fill="#8f3829" />
      <path d="M17.7 11.4c-.8 1.5-.9 3.6-.3 5.2.9-1.4 1.1-3.5.3-5.2z" fill="#8f3829" />

      {/* Center green 3-petal lotus crown + calyx bar */}
      <path
        d="M9.7 13.4c-1.1-.3-1.4-1.6-.8-2.2.7.3 1.1 1.1 1.1 2.2zm4.6 0c1.1-.3 1.4-1.6.8-2.2-.7.3-1.1 1.1-1.1 2.2zm-2.3-2.5c.7.7.7 1.8 0 2.5-.7-.7-.7-1.8 0-2.5z"
        fill="none"
        stroke="#1f7a44"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      <rect x="10.2" y="13.5" width="3.6" height="0.9" rx="0.4" fill="#1f7a44" />

      {/* Center brick-red feathered frond stem */}
      <path
        d="M12 14.6v4.1M10.4 15.2l1.6.5 1.6-.5M10.5 16.4l1.5.5 1.5-.5M10.8 17.6l1.2.4 1.2-.4"
        fill="none"
        stroke="#8f3829"
        strokeWidth="1.05"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function RekebotSvgIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      {/* Recessed pale honey wood tray interior */}
      <polygon points="5,7 19,7 20,10 4,10" fill="#d8bc82" stroke="#3b1a0b" strokeWidth="0.9" />
      {/* Back mahogany crossbar */}
      <rect x="4.5" y="5.5" width="15" height="2.1" rx="0.5" fill="#8b3f20" stroke="#3b1a0b" strokeWidth="0.8" />
      {/* Carved mahogany Gondar-castle front facade with rounded turrets & crenellations */}
      <path
        d="M4.5 11.2c0-1.4 1.8-1.4 1.8 0h1c0-1.6 2.2-1.6 2.2 0l2.5-1.5 2.5 1.5c0-1.6 2.2-1.6 2.2 0h1c0-1.4 1.8-1.4 1.8 0v6.2H4.5v-6.2z"
        fill="#8b3f20"
        stroke="#3b1a0b"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
      {/* Pale honey wood lower base strip & carved doorway */}
      <rect x="4.8" y="15.4" width="14.4" height="2.2" fill="#d8bc82" />
      <rect x="11" y="13.8" width="2" height="3.8" rx="0.6" fill="#3b1a0b" />
      {/* Left & right pale honey Aksumite corner tower posts */}
      <path
        d="M2.6 5.4a1.4 1.4 0 0 1 2.8 0V20H2.6V5.4zm16 0a1.4 1.4 0 0 1 2.8 0V20h-2.8V5.4z"
        fill="#d8bc82"
        stroke="#3b1a0b"
        strokeWidth="1"
        strokeLinejoin="round"
      />
      {/* Vertical Aksumite carved window dashes on posts */}
      <path d="M4 8.2v1.6M4 11.6v1.6M4 15v1.6M20 8.2v1.6M20 11.6v1.6M20 15v1.6" stroke="#5c2d0c" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

export function PowerUpSvgIcon({
  type,
  className = 'w-6 h-6',
}: {
  type: PowerUpType;
  className?: string;
}) {
  if (type === 'buna_magnet') {
    return (
      <svg
        viewBox="0 0 24 24"
        className={`${className} drop-shadow-[0_0_4px_rgba(250,204,21,0.65)]`}
        aria-hidden="true"
      >
        {/* Subtle warm golden aura glow */}
        <circle cx="12" cy="11.5" r="8.5" fill="#fde047" opacity="0.18" />

        {/* Central green stem + side shoots with thin gold stroke outline */}
        <path
          d="M12 20.5V7.8M12 15.8L7.4 11.4M12 13.6L16.6 9.8"
          fill="none"
          stroke="#facc15"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M12 20.5V7.8M12 15.8L7.4 11.4M12 13.6L16.6 9.8"
          fill="none"
          stroke="#65a34e"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Compound glaucous blue-green Tena Adam leaflets with thin gold outline */}
        <path
          d="M12 13.2C9.5 11.7 7.1 11.6 5.2 13.2C6.4 15.2 9.1 15.2 12 13.2Z"
          fill="#6fa58f"
          stroke="#facc15"
          strokeWidth="0.7"
          strokeLinejoin="round"
        />
        <path
          d="M12 13.2C14.5 11.7 16.9 11.6 18.8 13.2C17.6 15.2 14.9 15.2 12 13.2Z"
          fill="#6fa58f"
          stroke="#facc15"
          strokeWidth="0.7"
          strokeLinejoin="round"
        />
        <path
          d="M10.4 11.4C8.4 9.2 6.8 8.3 4.8 8.9C5.5 11.1 7.6 12.1 10.4 11.4Z"
          fill="#7fb49e"
          stroke="#facc15"
          strokeWidth="0.7"
          strokeLinejoin="round"
        />
        <path
          d="M13.6 10.8C15.6 8.6 17.2 7.7 19.2 8.3C18.5 10.5 16.4 11.5 13.6 10.8Z"
          fill="#7fb49e"
          stroke="#facc15"
          strokeWidth="0.7"
          strokeLinejoin="round"
        />
        <path
          d="M12 10.2C9.6 8.4 9.2 6.2 10.7 4.7C12.2 6 12.8 8 12 10.2Z"
          fill="#8fbe86"
          stroke="#facc15"
          strokeWidth="0.7"
          strokeLinejoin="round"
        />
        <path
          d="M12 10.2C14.4 8.4 14.8 6.2 13.3 4.7C11.8 6 11.2 8 12 10.2Z"
          fill="#8fbe86"
          stroke="#facc15"
          strokeWidth="0.7"
          strokeLinejoin="round"
        />

        {/* Delicate chartreuse-gold Tena Adam blossom crown */}
        <circle cx="12" cy="4.4" r="1.55" fill="#fde047" stroke="#facc15" strokeWidth="0.55" />
        <circle cx="9.6" cy="5.8" r="1.05" fill="#e5d94c" stroke="#facc15" strokeWidth="0.45" />
        <circle cx="14.4" cy="5.8" r="1.05" fill="#e5d94c" stroke="#facc15" strokeWidth="0.45" />
      </svg>
    );
  }
  if (type === 'jebena_boost') {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
        <circle cx="12" cy="14" r="5.5" fill="#1c1917" stroke="#facc15" strokeWidth="1.8" />
        <rect x="10.4" y="4" width="3.2" height="5" rx="1" fill="#1c1917" stroke="#facc15" strokeWidth="1.3" />
        <path d="M3 12l4 1.5-2 2.5zM21 12l-4 1.5 2 2.5z" fill="#facc15" />
      </svg>
    );
  }
  // teff_shield -> Sefed (ሰፌድ) woven Ethiopian tray
  return (
    <svg
      viewBox="0 0 24 24"
      className={`${className} drop-shadow-[0_0_4px_rgba(245,158,11,0.7)]`}
      aria-hidden="true"
    >
      {/* Subtle warm golden-crimson aura */}
      <circle cx="12" cy="12.2" r="10.2" fill="#dc2626" opacity="0.16" />
      {/* Top braided hanging loop */}
      <circle cx="12" cy="2.9" r="1.25" fill="none" stroke="#b91c1c" strokeWidth="1" />
      {/* Natural coiled straw base */}
      <circle cx="12" cy="12.3" r="8.4" fill="#ecdcb5" stroke="#dc2626" strokeWidth="1.6" />
      {/* Segmented multi-color wrapped outer rim accents */}
      <path d="M5.4 6.9A8.4 8.4 0 0 1 12 3.9" fill="none" stroke="#059669" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M12 3.9A8.4 8.4 0 0 1 18.6 6.9" fill="none" stroke="#facc15" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M18.6 17.7A8.4 8.4 0 0 1 12 20.7" fill="none" stroke="#059669" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M12 20.7A8.4 8.4 0 0 1 5.4 17.7" fill="none" stroke="#facc15" strokeWidth="1.7" strokeLinecap="round" />
      {/* Concentric coiled straw rings */}
      <circle cx="12" cy="12.3" r="6.2" fill="none" stroke="#b5945b" strokeWidth="0.6" strokeDasharray="1.6 1.2" />
      <circle cx="12" cy="12.3" r="4.1" fill="none" stroke="#b5945b" strokeWidth="0.6" strokeDasharray="1.4 1.1" />
      {/* Red, yellow, and emerald green geometric woven stripe wedges */}
      <path d="M12 4.7L13.5 9.2H10.5Z" fill="#dc2626" />
      <path d="M19.4 12.3L15.1 13.7V10.9Z" fill="#059669" />
      <path d="M12 19.9L10.5 15.4H13.5Z" fill="#dc2626" />
      <path d="M4.6 12.3L8.9 10.9V13.7Z" fill="#059669" />
      <path d="M17.2 7.1L14.9 10.8L13.4 9.3Z" fill="#facc15" />
      <path d="M6.8 17.5L9.1 13.8L10.6 15.3Z" fill="#facc15" />
      {/* Tight crimson & gold center spiral button */}
      <circle cx="12" cy="12.3" r="2.1" fill="#b91c1c" />
      <circle cx="12" cy="12.3" r="1.0" fill="#facc15" />
    </svg>
  );
}

export function MissionSetSvgIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      {/* Back stacked set card */}
      <rect
        x="6.5"
        y="3"
        width="13.5"
        height="16"
        rx="2.4"
        fill="#92400e"
        stroke="#fcd34d"
        strokeWidth="1.3"
      />
      {/* Front mission set card */}
      <rect
        x="3.5"
        y="6"
        width="13.5"
        height="15.5"
        rx="2.4"
        fill="#261409"
        stroke="#facc15"
        strokeWidth="1.6"
      />
      {/* Three mission lines representing a 3-mission set */}
      <circle cx="6.8" cy="10.2" r="1" fill="#4ade80" />
      <line x1="9" y1="10.2" x2="14.4" y2="10.2" stroke="#fde68a" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="6.8" cy="13.8" r="1" fill="#4ade80" />
      <line x1="9" y1="13.8" x2="14.4" y2="13.8" stroke="#fde68a" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="6.8" cy="17.4" r="1" fill="#4ade80" />
      <line x1="9" y1="17.4" x2="14.4" y2="17.4" stroke="#fde68a" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function TelegramSvgIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="11" fill="#229ED9" />
      <path
        d="M17.3 7.2L5.5 11.75c-.8.32-.79.77-.15.97l3.02.94 7.01-4.42c.33-.2.64-.09.39.13l-5.68 5.13-.21 3.1c.31 0 .45-.14.62-.31l1.48-1.44 3.09 2.28c.57.31.98.15 1.12-.52l2.03-9.55c.21-.83-.32-1.21-.92-.86z"
        fill="#ffffff"
      />
    </svg>
  );
}

export function UpgradesTabSvgIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      {/* Sini-inspired ring framing an upward gauge chevron */}
      <circle
        cx="12"
        cy="12"
        r="9"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeDasharray="44 8"
        strokeLinecap="round"
      />
      <path
        d="M12 16.5V8.2M8.4 11.4L12 7.6l3.6 3.8"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M8.8 16.8h6.4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function MultiplierSiniSvgIcon({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
      {/* Background espresso plate */}
      <circle cx="18" cy="18" r="16" fill="#1a0d05" stroke="#78350f" strokeWidth="1.3" />
      {/* 3x Blue outer ring badge */}
      <circle cx="24" cy="13.5" r="7.2" fill="#1e3a8a" stroke="#3b82f6" strokeWidth="2.1" />
      <text
        x="24"
        y="15.8"
        textAnchor="middle"
        fontSize="6.6"
        fontWeight="800"
        fill="#dbeafe"
      >
        3x
      </text>
      {/* 2x Red mid ring badge */}
      <circle cx="12" cy="13.5" r="7.2" fill="#7f1d1d" stroke="#ef4444" strokeWidth="2.1" />
      <text
        x="12"
        y="15.8"
        textAnchor="middle"
        fontSize="6.6"
        fontWeight="800"
        fill="#fee2e2"
      >
        2x
      </text>
      {/* 1x Yellow foreground Sini ring badge */}
      <circle cx="18" cy="22.8" r="7.6" fill="#451a03" stroke="#facc15" strokeWidth="2.2" />
      <ellipse cx="18" cy="21" rx="4.6" ry="1.6" fill="#261913" stroke="#f4f0e6" strokeWidth="0.9" />
      <text
        x="18"
        y="27.2"
        textAnchor="middle"
        fontSize="6.2"
        fontWeight="900"
        fill="#fef08a"
      >
        1x
      </text>
    </svg>
  );
}

export function AgelgelSvgIcon({
  className = 'w-8 h-8',
  isOpen = false,
}: {
  className?: string;
  isOpen?: boolean;
}) {
  return (
    <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
      {/* Tall asymmetric cream raw-hide carrying strap */}
      <path
        d="M15.2 12.6C16.2 7.2 18.8 3.6 15.2 3.6C12.2 3.6 15.4 2.1 19.8 3.7C24.2 5.3 25.4 10.6 25.8 14.8"
        fill="none"
        stroke="#e6d6ae"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M15.2 12.6C16.2 7.2 18.8 3.6 15.2 3.6C12.2 3.6 15.4 2.1 19.8 3.7C24.2 5.3 25.4 10.6 25.8 14.8"
        fill="none"
        stroke="#9a7c4d"
        strokeWidth="0.65"
        strokeLinecap="round"
        opacity="0.7"
      />

      {/* Lower bowl body (warm reddish-brown cognac leather) */}
      <path
        d="M5.4 20.6C5.8 27.6 10.8 32 18 32C25.2 32 30.2 27.6 30.6 20.6Z"
        fill="#a34f26"
        stroke="#4f220c"
        strokeWidth="1.15"
      />
      {/* Warm mottled highlight on lower bowl */}
      <path
        d="M9 22.8C10.4 27.8 14 29.9 18 29.9C22 29.9 25.4 27.8 26.8 23.2"
        fill="none"
        stroke="#c96f3c"
        strokeWidth="1.3"
        strokeLinecap="round"
        opacity="0.55"
      />

      {/* Peeking woven grass/straw collar along the seam */}
      <ellipse cx="18" cy="20.4" rx="12.1" ry="2.2" fill="#cbb788" stroke="#634f2b" strokeWidth="0.85" />
      <path
        d="M7.8 20.3h20.4"
        stroke="#786135"
        strokeWidth="0.9"
        strokeDasharray="1.4 1.3"
      />

      {/* Dark recessed saddle-stitching along lower bowl rim */}
      <path
        d="M6.4 21.8C10.5 23.2 25.5 23.2 29.6 21.8"
        fill="none"
        stroke="#2c1408"
        strokeWidth="1.25"
        strokeDasharray="1.3 1.7"
        strokeLinecap="round"
      />

      {/* Inner warm glow when open */}
      {isOpen && (
        <ellipse cx="18" cy="19.5" rx="7.5" ry="2.3" fill="#fde047" opacity="0.92" />
      )}

      {/* Domed conical lid + crisscrossing rawhide straps */}
      <g transform={isOpen ? 'translate(0, -4.2) rotate(-10 18 17)' : undefined}>
        <path
          d="M4.8 19.6C5.6 17.8 12.2 12.4 18 12.4C23.8 12.4 30.4 17.8 31.2 19.6C28.4 21.4 7.6 21.4 4.8 19.6Z"
          fill="#b86032"
          stroke="#4f220c"
          strokeWidth="1.15"
        />
        {/* Faint pale wear highlight near dome crown */}
        <ellipse cx="20.2" cy="14.1" rx="2.4" ry="0.9" fill="#dfc49c" opacity="0.48" />
        {/* Lid edge stitches */}
        <path
          d="M5.9 19.2C10.5 20.6 25.5 20.6 30.1 19.2"
          fill="none"
          stroke="#3b1908"
          strokeWidth="1.05"
          strokeDasharray="1.2 1.6"
          strokeLinecap="round"
        />
        {/* Top raw-hide harness ring */}
        <ellipse
          cx="18"
          cy="13.2"
          rx="4.4"
          ry="1.2"
          fill="none"
          stroke="#e6d6ae"
          strokeWidth="1.5"
        />
        {/* Crisscrossing rawhide straps over lid down to bowl sides */}
        <path
          d="M14.2 13.7C11 15.6 7.4 17.8 6.4 20.5M21.8 13.7C25 15.6 28.6 17.8 29.6 20.5M19.8 14.2L22.2 22.8"
          fill="none"
          stroke="#e6d6ae"
          strokeWidth="1.55"
          strokeLinecap="round"
        />
        <rect x="21.2" y="21.4" width="2.1" height="2.4" rx="0.5" fill="#d9c698" stroke="#5e4421" strokeWidth="0.45" />
      </g>
    </svg>
  );
}

export function SurpriseBoxCadenceSvgIcon({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
      {/* Distance radar arcs */}
      <path
        d="M7.5 8.5a14 14 0 0 1 21 0"
        fill="none"
        stroke="#fbbf24"
        strokeWidth="1.55"
        strokeLinecap="round"
        opacity="0.72"
      />
      <path
        d="M11 11.2a9 9 0 0 1 14 0"
        fill="none"
        stroke="#fde047"
        strokeWidth="1.55"
        strokeLinecap="round"
      />
      {/* Agelgel carry loop */}
      <path
        d="M16 17.4C16.8 13.5 19 11.2 21.8 12.2C24 13 24.4 16 24.6 18.6"
        fill="none"
        stroke="#e6d6ae"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      {/* Lower leather bowl */}
      <path
        d="M7.2 22.4C7.6 28 11.8 31.4 18 31.4C24.2 31.4 28.4 28 28.8 22.4Z"
        fill="#a34f26"
        stroke="#f59e0b"
        strokeWidth="1.2"
      />
      {/* Woven seam */}
      <ellipse cx="18" cy="22.1" rx="10.2" ry="1.7" fill="#cbb788" />
      {/* Domed lid & straps */}
      <path
        d="M6.8 21.5C7.6 19.9 13 16.4 18 16.4C23 16.4 28.4 19.9 29.2 21.5C26.8 23 9.2 23 6.8 21.5Z"
        fill="#b86032"
        stroke="#fde047"
        strokeWidth="1.05"
      />
      <ellipse cx="18" cy="17.1" rx="3.4" ry="0.95" fill="none" stroke="#e6d6ae" strokeWidth="1.2" />
      <path
        d="M15 17.5C12.2 19 9.4 20.6 8.4 22.4M21 17.5C23.8 19 26.6 20.6 27.6 22.4M19.4 17.8L21.3 24.4"
        fill="none"
        stroke="#e6d6ae"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function PowerUpAbundanceSvgIcon({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
      {/* Espresso medallion & radiant abundance ring */}
      <circle cx="18" cy="18" r="16" fill="#1a0d05" stroke="#78350f" strokeWidth="1.3" />
      <circle cx="18" cy="18" r="12.2" fill="none" stroke="#f59e0b" strokeWidth="0.9" strokeDasharray="3 2.5" opacity="0.65" />

      {/* Top-left: Tena Adam Magnet sprout */}
      <circle cx="11.5" cy="13.5" r="5.3" fill="#14532d" stroke="#facc15" strokeWidth="1.2" />
      <path d="M11.5 16.6V10.6M11.5 13.6l-2.3-1.6M11.5 12.8l2.2-1.5" stroke="#86efac" strokeWidth="1.3" strokeLinecap="round" />
      <circle cx="11.5" cy="10.2" r="1.15" fill="#fde047" />

      {/* Top-right: Sefed (ሰፌድ) */}
      <circle cx="24.5" cy="13.5" r="5.3" fill="#ecdcb5" stroke="#dc2626" strokeWidth="1.35" />
      <path d="M24.5 8.2A5.3 5.3 0 0 1 29.8 13.5" fill="none" stroke="#059669" strokeWidth="1.35" />
      <path d="M24.5 18.8A5.3 5.3 0 0 1 19.2 13.5" fill="none" stroke="#facc15" strokeWidth="1.35" />
      <path d="M24.5 9.2L25.5 11.7H23.5Z" fill="#dc2626" />
      <path d="M24.5 17.8L23.5 15.3H25.5Z" fill="#059669" />
      <circle cx="24.5" cy="13.5" r="1.45" fill="#b91c1c" />
      <circle cx="24.5" cy="13.5" r="0.65" fill="#facc15" />

      {/* Bottom-center: Jebena Nitro */}
      <circle cx="18" cy="24" r="4.4" fill="#1c1917" stroke="#facc15" strokeWidth="1.4" />
      <rect x="16.9" y="16.8" width="2.2" height="3.2" rx="0.7" fill="#1c1917" stroke="#facc15" strokeWidth="1.1" />
      <path d="M10.8 23.2l2.8.9-1.4 1.8zM25.2 23.2l-2.8.9 1.4 1.8z" fill="#facc15" />

      {/* Top crown upward spark */}
      <path d="M18 4.6l1.3 2.1h-2.6z" fill="#4ade80" />
    </svg>
  );
}

export function InfoCircleSvgIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <circle
        cx="12"
        cy="12"
        r="9.75"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.1"
      />
      <circle cx="12" cy="7.4" r="1.45" fill="currentColor" />
      <rect x="10.75" y="10.6" width="2.5" height="6.4" rx="1.25" fill="currentColor" />
    </svg>
  );
}


