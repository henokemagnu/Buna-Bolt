export interface PresetAvatarOption {
  id: string;
  label: string;
  dataUrl: string;
}

function makeCeremonyBadgeDataUrl(
  bgTop: string,
  bgBottom: string,
  glowColor: string,
  rimColor: string,
  innerSvg: string,
): string {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">` +
    `<defs>` +
    `<linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">` +
    `<stop offset="0%" stop-color="${bgTop}"/>` +
    `<stop offset="100%" stop-color="${bgBottom}"/>` +
    `</linearGradient>` +
    `<radialGradient id="glow" cx="50%" cy="42%" r="54%">` +
    `<stop offset="0%" stop-color="${glowColor}" stop-opacity="0.48"/>` +
    `<stop offset="100%" stop-color="${glowColor}" stop-opacity="0"/>` +
    `</radialGradient>` +
    `<clipPath id="circ"><circle cx="60" cy="60" r="56"/></clipPath>` +
    `</defs>` +
    `<circle cx="60" cy="60" r="58" fill="url(#bg)"/>` +
    `<g clip-path="url(#circ)">` +
    `<circle cx="60" cy="52" r="52" fill="url(#glow)"/>` +
    innerSvg +
    `</g>` +
    `<circle cx="60" cy="60" r="56.5" fill="none" stroke="${rimColor}" stroke-width="2.5" stroke-opacity="0.72"/>` +
    `</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

// 1. Jebena Pour — black clay jebena pouring a golden stream into a porcelain cup
const JEBENA_POUR_SVG = `
  <defs>
    <linearGradient id="jb" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#3b261d"/><stop offset="55%" stop-color="#1c110c"/><stop offset="100%" stop-color="#0d0705"/></linearGradient>
    <linearGradient id="st" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#fde047"/><stop offset="100%" stop-color="#b45309"/></linearGradient>
  </defs>
  <g transform="rotate(24 44 48)">
    <path d="M36 22h16l-3 22h-10z" fill="url(#jb)" stroke="#d97706" stroke-width="1.6"/>
    <ellipse cx="44" cy="22" rx="9" ry="3.2" fill="#2c1a12" stroke="#f59e0b" stroke-width="1.4"/>
    <circle cx="44" cy="59" r="19" fill="url(#jb)" stroke="#d97706" stroke-width="1.8"/>
    <path d="M27 52c-10-4-12 10-3 14" fill="none" stroke="#1f120c" stroke-width="4.5" stroke-linecap="round"/>
    <path d="M61 52l14-9" stroke="#2c1a12" stroke-width="5.5" stroke-linecap="round"/>
    <ellipse cx="37" cy="55" rx="4.5" ry="9" fill="#a87049" opacity="0.28"/>
    <path d="M29 63q15 6 30 0" fill="none" stroke="#f59e0b" stroke-width="1.8" opacity="0.8"/>
  </g>
  <path d="M69 44Q80 54 81 79" fill="none" stroke="url(#st)" stroke-width="4" stroke-linecap="round"/>
  <path d="M69 44Q79 54 80 77" fill="none" stroke="#fef9c3" stroke-width="1.3" stroke-linecap="round" opacity="0.85"/>
  <ellipse cx="81" cy="81" rx="15" ry="4" fill="#fffbeb" stroke="#78350f" stroke-width="1.5"/>
  <path d="M67 81h28l-3.5 14c-1 4.5-5 7.5-10.5 7.5s-9.5-3-10.5-7.5z" fill="#fef3c7" stroke="#451a03" stroke-width="1.8"/>
  <ellipse cx="81" cy="81" rx="11.5" ry="2.6" fill="#451a03"/>
  <path d="M70 90h22" stroke="#15803d" stroke-width="2.4"/>
  <ellipse cx="81" cy="103" rx="18" ry="3.5" fill="#78350f" opacity="0.45"/>
`;

// 2. Sini Trio — classic handleless porcelain sini cups with crema
const SINI_TRIO_SVG = `
  <ellipse cx="60" cy="96" rx="44" ry="8" fill="#451a03" opacity="0.5"/>
  <g transform="translate(-26 6) scale(0.84)">
    <path d="M38 56h44l-5 24c-1 6-6 10-12 10H55c-6 0-11-4-12-10z" fill="#fffbeb" stroke="#451a03" stroke-width="2.2"/>
    <ellipse cx="60" cy="56" rx="22" ry="5.5" fill="#fef3c7" stroke="#451a03" stroke-width="1.8"/>
    <ellipse cx="60" cy="56.5" rx="18" ry="3.6" fill="#5c260a"/>
    <path d="M41 69h38" stroke="#dc2626" stroke-width="3.2"/>
    <path d="M43 76h34" stroke="#15803d" stroke-width="2.6"/>
  </g>
  <g transform="translate(26 6) scale(0.84)">
    <path d="M38 56h44l-5 24c-1 6-6 10-12 10H55c-6 0-11-4-12-10z" fill="#fffbeb" stroke="#451a03" stroke-width="2.2"/>
    <ellipse cx="60" cy="56" rx="22" ry="5.5" fill="#fef3c7" stroke="#451a03" stroke-width="1.8"/>
    <ellipse cx="60" cy="56.5" rx="18" ry="3.6" fill="#5c260a"/>
    <path d="M41 69h38" stroke="#eab308" stroke-width="3.2"/>
    <path d="M43 76h34" stroke="#15803d" stroke-width="2.6"/>
  </g>
  <path d="M51 34c-3-6 4-9 1-16M60 32c-3-6 4-10 1-17M69 34c-3-6 4-9 1-16" fill="none" stroke="#fef3c7" stroke-width="2.6" stroke-linecap="round" opacity="0.82"/>
  <path d="M34 50h52l-6 31c-1.5 7.5-7.5 12-15 12h-10c-7.5 0-13.5-4.5-15-12z" fill="#fffdf5" stroke="#3b1808" stroke-width="2.4"/>
  <ellipse cx="60" cy="50" rx="26" ry="6.5" fill="#fef3c7" stroke="#3b1808" stroke-width="2"/>
  <ellipse cx="60" cy="50.5" rx="21.5" ry="4.4" fill="#3a1606"/>
  <ellipse cx="56" cy="50" rx="9" ry="1.8" fill="#d97706" opacity="0.65"/>
  <path d="M38 64h44" stroke="#15803d" stroke-width="3.6"/>
  <path d="M40 71.5h40" stroke="#facc15" stroke-width="3.4"/>
  <path d="M42 78.5h36" stroke="#b91c1c" stroke-width="3.2"/>
`;

// 3. Green Buna Beans — freshly harvested unroasted coffee cherries and green beans
const GREEN_BUNA_BEANS_SVG = `
  <defs>
    <radialGradient id="ch1" cx="35%" cy="30%" r="65%"><stop offset="0%" stop-color="#f87171"/><stop offset="55%" stop-color="#dc2626"/><stop offset="100%" stop-color="#7f1d1d"/></radialGradient>
    <linearGradient id="gb1" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#bef264"/><stop offset="55%" stop-color="#65a30d"/><stop offset="100%" stop-color="#365314"/></linearGradient>
    <linearGradient id="lf1" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#4ade80"/><stop offset="100%" stop-color="#14532d"/></linearGradient>
  </defs>
  <path d="M60 66C36 62 24 44 26 24c20 2 36 16 34 42z" fill="url(#lf1)" stroke="#0f3d1f" stroke-width="2"/>
  <path d="M60 66C84 62 96 44 94 24c-20 2-36 16-34 42z" fill="url(#lf1)" stroke="#0f3d1f" stroke-width="2"/>
  <path d="M29 27c14 14 24 24 31 39M91 27c-14 14-24 24-31 39" fill="none" stroke="#86efac" stroke-width="1.6" opacity="0.65"/>
  <circle cx="44" cy="52" r="14" fill="url(#ch1)" stroke="#450a0a" stroke-width="2"/>
  <ellipse cx="40" cy="47" rx="3.5" ry="5" fill="#fecaca" opacity="0.65"/>
  <circle cx="76" cy="52" r="14" fill="url(#ch1)" stroke="#450a0a" stroke-width="2"/>
  <ellipse cx="72" cy="47" rx="3.5" ry="5" fill="#fecaca" opacity="0.65"/>
  <g transform="rotate(-18 47 80)">
    <ellipse cx="47" cy="80" rx="14" ry="20" fill="url(#gb1)" stroke="#1a2e05" stroke-width="2.2"/>
    <path d="M47 61c-5 10 5 28 0 38" fill="none" stroke="#1a2e05" stroke-width="2.6" stroke-linecap="round"/>
  </g>
  <g transform="rotate(18 73 80)">
    <ellipse cx="73" cy="80" rx="14" ry="20" fill="url(#gb1)" stroke="#1a2e05" stroke-width="2.2"/>
    <path d="M73 61c5 10-5 28 0 38" fill="none" stroke="#1a2e05" stroke-width="2.6" stroke-linecap="round"/>
  </g>
`;

// 4. Roasted Buna — glossy dark-roasted coffee beans with warm steam wisps
const ROASTED_BUNA_SVG = `
  <defs>
    <linearGradient id="rb1" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#8c4a27"/><stop offset="45%" stop-color="#47200d"/><stop offset="100%" stop-color="#1e0b03"/></linearGradient>
    <linearGradient id="rb2" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#a85b30"/><stop offset="48%" stop-color="#5c2810"/><stop offset="100%" stop-color="#240e04"/></linearGradient>
  </defs>
  <path d="M40 34c-4-7 6-10 3-18M60 28c-4-8 6-11 2-19M80 34c-4-7 6-10 3-18" fill="none" stroke="#fef3c7" stroke-width="3" stroke-linecap="round" opacity="0.72"/>
  <g transform="rotate(-28 45 72)">
    <ellipse cx="45" cy="72" rx="19" ry="28" fill="url(#rb1)" stroke="#1a0802" stroke-width="2.4"/>
    <ellipse cx="38" cy="60" rx="5.5" ry="11" fill="#f59e0b" opacity="0.22"/>
    <path d="M45 45c-8 14 8 40 0 54" fill="none" stroke="#160702" stroke-width="4" stroke-linecap="round"/>
  </g>
  <g transform="rotate(24 72 68)">
    <ellipse cx="72" cy="68" rx="20" ry="29" fill="url(#rb2)" stroke="#1a0802" stroke-width="2.4"/>
    <ellipse cx="64" cy="56" rx="6" ry="12" fill="#fde68a" opacity="0.28"/>
    <path d="M72 40c8 15-8 42 0 56" fill="none" stroke="#1a0802" stroke-width="4.2" stroke-linecap="round"/>
  </g>
`;

// 5. Mitad Roaster — clay roasting pan with glowing embers and beans
const MITAD_ROASTER_SVG = `
  <defs>
    <radialGradient id="fire" cx="50%" cy="65%" r="55%"><stop offset="0%" stop-color="#fde047"/><stop offset="45%" stop-color="#f97316"/><stop offset="100%" stop-color="#9a3412" stop-opacity="0"/></radialGradient>
    <linearGradient id="pan" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#4b3228"/><stop offset="100%" stop-color="#170d09"/></linearGradient>
  </defs>
  <ellipse cx="60" cy="86" rx="40" ry="18" fill="url(#fire)"/>
  <path d="M36 96q6-18 14-8q10-20 20 0q8-10 14 8z" fill="#f97316" opacity="0.9"/>
  <path d="M44 96q5-11 10-4q6-13 12 0q5-6 10 4z" fill="#fde047"/>
  <path d="M18 68c0 15 19 22 42 22s42-7 42-22z" fill="url(#pan)" stroke="#0f0704" stroke-width="2.2"/>
  <ellipse cx="60" cy="68" rx="42" ry="11" fill="#2d1d16" stroke="#f59e0b" stroke-width="1.6"/>
  <ellipse cx="60" cy="68" rx="34" ry="7.5" fill="#1b0e09"/>
  <g fill="#6b3417" stroke="#f59e0b" stroke-width="0.6">
    <ellipse cx="44" cy="68" rx="6" ry="3.8" transform="rotate(-18 44 68)"/>
    <ellipse cx="58" cy="66" rx="6.2" ry="3.8" transform="rotate(14 58 66)"/>
    <ellipse cx="73" cy="68" rx="6" ry="3.8" transform="rotate(-8 73 68)"/>
    <ellipse cx="51" cy="72" rx="5.5" ry="3.4" transform="rotate(22 51 72)"/>
    <ellipse cx="66" cy="72" rx="5.8" ry="3.4" transform="rotate(-24 66 72)"/>
  </g>
  <path d="M72 56l26-26" stroke="#c27a45" stroke-width="4.5" stroke-linecap="round"/>
  <path d="M72 56l26-26" stroke="#fde68a" stroke-width="1.2" stroke-linecap="round" opacity="0.55"/>
  <path d="M40 50c-3-6 4-9 1-16M58 46c-3-6 4-10 1-17" fill="none" stroke="#fef3c7" stroke-width="2.5" stroke-linecap="round" opacity="0.65"/>
`;

// 6. Buna Smoke — aromatic incense/frankincense (etan) curls over glowing coals
const BUNA_SMOKE_SVG = `
  <defs>
    <linearGradient id="sm" x1="0" y1="1" x2="0" y2="0"><stop offset="0%" stop-color="#fde68a" stop-opacity="0.9"/><stop offset="55%" stop-color="#f5f5f4" stop-opacity="0.72"/><stop offset="100%" stop-color="#ffffff" stop-opacity="0.18"/></linearGradient>
    <linearGradient id="pot" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#8c4a2b"/><stop offset="50%" stop-color="#b86b3f"/><stop offset="100%" stop-color="#5c2812"/></linearGradient>
  </defs>
  <path d="M58 64C44 52 74 42 54 29c-9-6 6-14 8-19" fill="none" stroke="url(#sm)" stroke-width="5.5" stroke-linecap="round"/>
  <path d="M68 62c12-10-12-20 8-34 6-4 3-11-2-15" fill="none" stroke="url(#sm)" stroke-width="4" stroke-linecap="round"/>
  <path d="M49 62c-10-11 6-21-7-35" fill="none" stroke="url(#sm)" stroke-width="3" stroke-linecap="round"/>
  <ellipse cx="60" cy="64" rx="18" ry="6" fill="#2d170e"/>
  <circle cx="53" cy="62" r="4" fill="#ef4444"/><circle cx="60" cy="60" r="4.5" fill="#f97316"/><circle cx="67" cy="62" r="4" fill="#fde047"/>
  <path d="M36 65h48c-2 10-8 16-18 18v8h12c3 0 5 3 5 6H37c0-3 2-6 5-6h12v-8c-10-2-16-8-18-18z" fill="url(#pot)" stroke="#2b1206" stroke-width="2.2" stroke-linejoin="round"/>
  <path d="M40 72h40" stroke="#fde047" stroke-width="2" stroke-dasharray="4 3" opacity="0.8"/>
`;

// 7. Rekebot Stand — ornate wooden coffee ceremony table silhouette
const REKEBOT_STAND_SVG = `
  <defs>
    <linearGradient id="wd" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#c97d41"/><stop offset="55%" stop-color="#8b421c"/><stop offset="100%" stop-color="#451c08"/></linearGradient>
    <linearGradient id="tr" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f3d29b"/><stop offset="100%" stop-color="#b87e3c"/></linearGradient>
  </defs>
  <polygon points="24,42 96,42 102,52 18,52" fill="url(#tr)" stroke="#3b1808" stroke-width="2"/>
  <rect x="24" y="34" width="72" height="9" rx="2" fill="url(#wd)" stroke="#2d1206" stroke-width="2"/>
  <path d="M26 52h68v34H26z" fill="url(#wd)" stroke="#2d1206" stroke-width="2"/>
  <path d="M33 60c0-5 7-5 7 0v26h-7zM47 60c0-5 7-5 7 0v26h-7zM66 60c0-5 7-5 7 0v26h-7zM80 60c0-5 7-5 7 0v26h-7z" fill="#3b1808"/>
  <path d="M55 68c0-6 10-6 10 0v18H55z" fill="#1c0a03" stroke="#f59e0b" stroke-width="1.2"/>
  <rect x="16" y="28" width="11" height="66" rx="3" fill="url(#tr)" stroke="#2d1206" stroke-width="2"/>
  <rect x="93" y="28" width="11" height="66" rx="3" fill="url(#tr)" stroke="#2d1206" stroke-width="2"/>
  <path d="M21.5 38v7M21.5 52v7M21.5 66v7M21.5 80v7M98.5 38v7M98.5 52v7M98.5 66v7M98.5 80v7" stroke="#5c2d0c" stroke-width="2.2" stroke-linecap="round"/>
  <rect x="22" y="84" width="76" height="8" rx="1.5" fill="url(#tr)" stroke="#2d1206" stroke-width="1.8"/>
  <path d="M50 34v-4l10-8 10 8v4z" fill="#1f120c" stroke="#f59e0b" stroke-width="1.2"/>
`;

// 8. Kolo Bowl — woven/earthen bowl brimming with golden toasted barley & corn
const KOLO_BOWL_SVG = `
  <defs>
    <linearGradient id="bw" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#c26e37"/><stop offset="100%" stop-color="#5c240d"/></linearGradient>
    <radialGradient id="kl" cx="50%" cy="40%" r="60%"><stop offset="0%" stop-color="#fef08a"/><stop offset="100%" stop-color="#b45309"/></radialGradient>
  </defs>
  <ellipse cx="60" cy="57" rx="36" ry="21" fill="url(#kl)" stroke="#78350f" stroke-width="2"/>
  <g stroke="#78350f" stroke-width="1">
    <ellipse cx="42" cy="52" rx="6.5" ry="4.5" fill="#fde047" transform="rotate(-15 42 52)"/>
    <ellipse cx="56" cy="46" rx="7" ry="4.5" fill="#f59e0b" transform="rotate(10 56 46)"/>
    <ellipse cx="72" cy="49" rx="6.8" ry="4.5" fill="#fef08a" transform="rotate(-22 72 49)"/>
    <ellipse cx="49" cy="58" rx="6.5" ry="4.5" fill="#d97706" transform="rotate(20 49 58)"/>
    <ellipse cx="63" cy="55" rx="7" ry="4.5" fill="#fde68a" transform="rotate(-10 63 55)"/>
    <ellipse cx="79" cy="57" rx="6" ry="4.2" fill="#b45309" transform="rotate(14 79 57)"/>
    <ellipse cx="36" cy="60" rx="6" ry="4" fill="#fbbf24" transform="rotate(8 36 60)"/>
    <ellipse cx="55" cy="63" rx="6.8" ry="4.2" fill="#fef08a" transform="rotate(-18 55 63)"/>
    <ellipse cx="70" cy="62" rx="6.2" ry="4" fill="#f59e0b" transform="rotate(24 70 62)"/>
    <circle cx="48" cy="49" r="3.4" fill="#92400e"/>
    <circle cx="67" cy="44" r="3.6" fill="#92400e"/>
  </g>
  <path d="M22 60c2 22 17 34 38 34s36-12 38-34z" fill="url(#bw)" stroke="#2b1206" stroke-width="2.4"/>
  <path d="M27 68h66" stroke="#fde047" stroke-width="3" stroke-dasharray="6 4"/>
  <path d="M33 78h54" stroke="#15803d" stroke-width="2.6" stroke-dasharray="5 5"/>
  <ellipse cx="60" cy="60" rx="38" ry="7" fill="none" stroke="#fef3c7" stroke-width="2" opacity="0.65"/>
`;

// 9. Chechebsa / Flatbread — spiced traditional berbere-butter flatbread plate
const CHECHEBSA_FLATBREAD_SVG = `
  <defs>
    <radialGradient id="pl" cx="50%" cy="45%" r="55%"><stop offset="0%" stop-color="#fef3c7"/><stop offset="100%" stop-color="#c28e52"/></radialGradient>
    <radialGradient id="fb" cx="45%" cy="38%" r="55%"><stop offset="0%" stop-color="#fbbf24"/><stop offset="55%" stop-color="#dc2626"/><stop offset="100%" stop-color="#7f1d1d"/></radialGradient>
  </defs>
  <ellipse cx="60" cy="66" rx="45" ry="30" fill="url(#pl)" stroke="#451a03" stroke-width="2.4"/>
  <ellipse cx="60" cy="64" rx="38" ry="23" fill="#fffbeb" stroke="#d97706" stroke-width="1.5"/>
  <g stroke="#7f1d1d" stroke-width="1.6" stroke-linejoin="round">
    <path d="M32 64c0-14 14-21 28-21s28 7 28 21-14 18-28 18-28-4-28-18z" fill="url(#fb)"/>
    <path d="M38 56c10-6 22 4 36-3M40 67c11 5 24-4 39 2M48 75c8-3 18 3 26-2" fill="none" stroke="#fef08a" stroke-width="3" stroke-linecap="round" opacity="0.82"/>
    <path d="M52 50c4 8-2 15 4 23M67 48c-3 8 4 14-1 22" fill="none" stroke="#991b1b" stroke-width="2.2" stroke-linecap="round"/>
  </g>
  <circle cx="60" cy="60" r="8" fill="#fef08a" opacity="0.92"/>
  <circle cx="58" cy="58" r="3" fill="#ffffff" opacity="0.7"/>
`;

// 10. Tena Adam Herb — delicate rue leaf sprig emblem
const TENA_ADAM_HERB_SVG = `
  <defs>
    <linearGradient id="ta" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#86efac"/><stop offset="50%" stop-color="#16a34a"/><stop offset="100%" stop-color="#14532d"/></linearGradient>
  </defs>
  <circle cx="60" cy="60" r="40" fill="none" stroke="#fde047" stroke-width="1.8" stroke-dasharray="4 4" opacity="0.65"/>
  <path d="M60 95V30" stroke="#fde68a" stroke-width="3.2" stroke-linecap="round"/>
  <g fill="url(#ta)" stroke="#0d3b1e" stroke-width="1.8">
    <ellipse cx="60" cy="27" rx="9" ry="12"/>
    <ellipse cx="42" cy="40" rx="13" ry="8.5" transform="rotate(-32 42 40)"/>
    <ellipse cx="78" cy="40" rx="13" ry="8.5" transform="rotate(32 78 40)"/>
    <ellipse cx="38" cy="58" rx="15" ry="9" transform="rotate(-18 38 58)"/>
    <ellipse cx="82" cy="58" rx="15" ry="9" transform="rotate(18 82 58)"/>
    <ellipse cx="43" cy="76" rx="12" ry="8" transform="rotate(-12 43 76)"/>
    <ellipse cx="77" cy="76" rx="12" ry="8" transform="rotate(12 77 76)"/>
  </g>
  <circle cx="60" cy="26" r="2.6" fill="#fef08a"/>
  <circle cx="44" cy="40" r="2" fill="#dcfce7" opacity="0.8"/>
  <circle cx="76" cy="40" r="2" fill="#dcfce7" opacity="0.8"/>
`;

// 11. Abujedid Cloth — woven cotton ceremony cloth motif
const ABUJEDID_CLOTH_SVG = `
  <defs>
    <linearGradient id="cl" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffdf7"/><stop offset="100%" stop-color="#e7dcc6"/></linearGradient>
  </defs>
  <rect x="22" y="24" width="76" height="72" rx="8" fill="url(#cl)" stroke="#5c2d16" stroke-width="2.2"/>
  <g stroke="#d6c5a3" stroke-width="1.4" opacity="0.75">
    <path d="M22 36h76M22 48h76M22 60h76M22 72h76M22 84h76"/>
    <path d="M36 24v72M48 24v72M60 24v72M72 24v72M84 24v72"/>
  </g>
  <rect x="22" y="47" width="76" height="5" fill="#15803d" opacity="0.88"/>
  <rect x="22" y="54" width="76" height="6" fill="#eab308" opacity="0.92"/>
  <rect x="22" y="62" width="76" height="5" fill="#b91c1c" opacity="0.88"/>
  <polygon points="60,40 72,57 60,74 48,57" fill="#fffdf7" stroke="#5c2d16" stroke-width="2.4"/>
  <polygon points="60,47 67,57 60,67 53,57" fill="#f59e0b"/>
  <circle cx="60" cy="57" r="3.5" fill="#261409"/>
`;

// 12. Habesha Trim — restrained green-gold-crimson geometric tibeb emblem
const HABESHA_TRIM_SVG = `
  <circle cx="60" cy="60" r="46" fill="#1f1008" stroke="#f59e0b" stroke-width="2.5"/>
  <circle cx="60" cy="60" r="39" fill="none" stroke="#15803d" stroke-width="3.2" stroke-dasharray="10 5"/>
  <circle cx="60" cy="60" r="33" fill="none" stroke="#b91c1c" stroke-width="2.6" stroke-dasharray="8 6"/>
  <polygon points="60,24 96,60 60,96 24,60" fill="#2c160a" stroke="#fde047" stroke-width="2.6"/>
  <polygon points="60,34 86,60 60,86 34,60" fill="none" stroke="#15803d" stroke-width="2.2"/>
  <polygon points="60,43 77,60 60,77 43,60" fill="#b91c1c" stroke="#fde68a" stroke-width="1.8"/>
  <circle cx="60" cy="60" r="7" fill="#fde047"/>
  <circle cx="60" cy="60" r="2.8" fill="#261409"/>
`;

// 13. Coal Brazier — glowing charcoal ember ring (mandeja)
const COAL_BRAZIER_SVG = `
  <defs>
    <radialGradient id="emb" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#fef08a"/><stop offset="40%" stop-color="#f97316"/><stop offset="78%" stop-color="#991b1b"/><stop offset="100%" stop-color="#2b0c06"/></radialGradient>
  </defs>
  <circle cx="60" cy="60" r="38" fill="#1c110d" stroke="#d97706" stroke-width="3.2"/>
  <circle cx="60" cy="60" r="30" fill="url(#emb)"/>
  <g fill="#26100a" stroke="#fb923c" stroke-width="1.4">
    <polygon points="44,44 58,40 55,54 42,56"/>
    <polygon points="62,40 78,46 74,59 60,55"/>
    <polygon points="40,60 56,58 58,74 44,72"/>
    <polygon points="62,59 78,61 74,76 60,74"/>
    <polygon points="52,70 67,71 64,82 54,81"/>
  </g>
  <path d="M46 38c0-7 6-10 4-16M60 35c0-8 7-11 4-18M74 38c0-7 6-10 4-16" fill="none" stroke="#fde68a" stroke-width="2.4" stroke-linecap="round" opacity="0.78"/>
`;

// 14. Abol Round — 1st / Abol badge with golden steam
const ABOL_ROUND_SVG = `
  <circle cx="60" cy="60" r="44" fill="#3a1c0a" stroke="#fde047" stroke-width="3"/>
  <circle cx="60" cy="60" r="37" fill="none" stroke="#f59e0b" stroke-width="1.4" stroke-dasharray="3 3"/>
  <path d="M48 39c-2-5 4-7 2-12M60 37c-2-5 4-8 2-13M72 39c-2-5 4-7 2-12" fill="none" stroke="#fde047" stroke-width="2.4" stroke-linecap="round"/>
  <text x="60" y="64" font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="25" font-weight="800" fill="#fef08a" text-anchor="middle">1ST</text>
  <text x="60" y="83" font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="15" font-weight="800" letter-spacing="2" fill="#f59e0b" text-anchor="middle">ABOL</text>
`;

// 15. Tona Round — 2nd / Tona badge with amber glow
const TONA_ROUND_SVG = `
  <circle cx="60" cy="60" r="44" fill="#341809" stroke="#fb923c" stroke-width="3"/>
  <circle cx="60" cy="60" r="37" fill="none" stroke="#fde68a" stroke-width="1.4" stroke-dasharray="3 3" opacity="0.8"/>
  <path d="M52 38c-2-5 4-7 2-11M68 38c-2-5 4-7 2-11" fill="none" stroke="#fdba74" stroke-width="2.4" stroke-linecap="round"/>
  <polygon points="60,24 62.6,30 69,30.5 64,34.5 65.5,41 60,37.5 54.5,41 56,34.5 51,30.5 57.4,30" fill="#fde047"/>
  <text x="60" y="66" font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="25" font-weight="800" fill="#ffedd5" text-anchor="middle">2ND</text>
  <text x="60" y="84" font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="15" font-weight="800" letter-spacing="2" fill="#fb923c" text-anchor="middle">TONA</text>
`;

// 16. Baraka Round — 3rd / Baraka blessing star-cup badge
const BARAKA_ROUND_SVG = `
  <circle cx="60" cy="60" r="44" fill="#2d170b" stroke="#4ade80" stroke-width="2.8"/>
  <circle cx="60" cy="60" r="37" fill="none" stroke="#fde047" stroke-width="1.4" stroke-dasharray="4 3" opacity="0.85"/>
  <polygon points="60,21 63,28 70,28.5 64.5,33 66,40 60,36 54,40 55.5,33 50,28.5 57,28" fill="#fde047"/>
  <path d="M47 45h26l-3 12c-.8 3.2-3.5 5.2-7 5.2h-6c-3.5 0-6.2-2-7-5.2z" fill="#fffbeb" stroke="#78350f" stroke-width="1.6"/>
  <ellipse cx="60" cy="45" rx="13" ry="2.6" fill="#451a03"/>
  <text x="60" y="77" font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="15" font-weight="800" letter-spacing="1.2" fill="#86efac" text-anchor="middle">BARAKA</text>
  <text x="60" y="91" font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="11" font-weight="800" fill="#fde047" text-anchor="middle">3RD</text>
`;

// 17. Bolt Jebena — Buna Bolt lightning strike arcing beside a black jebena
const BOLT_JEBENA_SVG = `
  <defs>
    <linearGradient id="bj" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#3f271d"/><stop offset="100%" stop-color="#110906"/></linearGradient>
    <linearGradient id="bl" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#fef9c3"/><stop offset="100%" stop-color="#f59e0b"/></linearGradient>
  </defs>
  <g transform="translate(-8 4)">
    <path d="M40 24h14l-2 25H42z" fill="url(#bj)" stroke="#f59e0b" stroke-width="1.8"/>
    <ellipse cx="47" cy="24" rx="8" ry="3" fill="#2d1b13" stroke="#f59e0b" stroke-width="1.6"/>
    <circle cx="47" cy="68" r="22" fill="url(#bj)" stroke="#f59e0b" stroke-width="2"/>
    <path d="M27 59c-10-4-11 12-1 17" fill="none" stroke="#1e110c" stroke-width="5" stroke-linecap="round"/>
    <path d="M64 56l13-11" stroke="#2d1b13" stroke-width="5.5" stroke-linecap="round"/>
    <path d="M30 71q17 8 34 0" fill="none" stroke="#fbbf24" stroke-width="2"/>
  </g>
  <polygon points="83,16 60,58 76,58 68,100 98,51 80,51" fill="url(#bl)" stroke="#78350f" stroke-width="2.4" stroke-linejoin="round"/>
`;

// 18. Espresso Crema Swirl — stylized coffee-ring runner emblem
const ESPRESSO_CREMA_SWIRL_SVG = `
  <defs>
    <radialGradient id="ec" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#7c3615"/><stop offset="68%" stop-color="#3b1506"/><stop offset="100%" stop-color="#1a0902"/></radialGradient>
  </defs>
  <circle cx="60" cy="60" r="44" fill="#fffbeb" stroke="#5c2810" stroke-width="3"/>
  <circle cx="60" cy="60" r="37" fill="url(#ec)"/>
  <path d="M60 29c19 0 32 15 30 33-2 17-16 29-33 27-14-1-24-13-22-27 2-12 12-20 23-19 10 1 16 9 14 19-1 7-7 11-14 10-5-1-8-5-7-10" fill="none" stroke="#f59e0b" stroke-width="4.8" stroke-linecap="round"/>
  <path d="M60 33c15 0 26 12 24 27-1 14-13 23-27 22-10-1-18-10-16-20 1-8 8-14 16-13 6 1 10 6 9 12" fill="none" stroke="#fef3c7" stroke-width="2" stroke-linecap="round" opacity="0.88"/>
  <circle cx="60" cy="60" r="4.5" fill="#fde047"/>
`;

export const ETHIOPIAN_COFFEE_CEREMONY_AVATARS: readonly PresetAvatarOption[] = [
  {
    id: 'jebena_pour',
    label: 'Jebena Pour',
    dataUrl: makeCeremonyBadgeDataUrl('#78350f', '#241006', '#fde047', '#f59e0b', JEBENA_POUR_SVG),
  },
  {
    id: 'sini_trio',
    label: 'Sini Trio',
    dataUrl: makeCeremonyBadgeDataUrl('#92400e', '#261107', '#fef08a', '#fbbf24', SINI_TRIO_SVG),
  },
  {
    id: 'green_buna_beans',
    label: 'Green Buna Beans',
    dataUrl: makeCeremonyBadgeDataUrl('#1f5132', '#122918', '#86efac', '#84cc16', GREEN_BUNA_BEANS_SVG),
  },
  {
    id: 'roasted_buna',
    label: 'Roasted Buna',
    dataUrl: makeCeremonyBadgeDataUrl('#8c4318', '#220e05', '#fb923c', '#d97706', ROASTED_BUNA_SVG),
  },
  {
    id: 'mitad_roaster',
    label: 'Mitad Roaster',
    dataUrl: makeCeremonyBadgeDataUrl('#7c2d12', '#1f0b05', '#f97316', '#f59e0b', MITAD_ROASTER_SVG),
  },
  {
    id: 'buna_smoke',
    label: 'Buna Smoke',
    dataUrl: makeCeremonyBadgeDataUrl('#573422', '#1c0f08', '#fef3c7', '#d97706', BUNA_SMOKE_SVG),
  },
  {
    id: 'rekebot_stand',
    label: 'Rekebot Stand',
    dataUrl: makeCeremonyBadgeDataUrl('#9a4e1c', '#2b1206', '#fde68a', '#f59e0b', REKEBOT_STAND_SVG),
  },
  {
    id: 'kolo_bowl',
    label: 'Kolo Bowl',
    dataUrl: makeCeremonyBadgeDataUrl('#a16207', '#2b1506', '#fef08a', '#fbbf24', KOLO_BOWL_SVG),
  },
  {
    id: 'chechebsa_flatbread',
    label: 'Chechebsa',
    dataUrl: makeCeremonyBadgeDataUrl('#991b1b', '#2b0d06', '#fbbf24', '#f97316', CHECHEBSA_FLATBREAD_SVG),
  },
  {
    id: 'tena_adam_herb',
    label: 'Tena Adam Herb',
    dataUrl: makeCeremonyBadgeDataUrl('#166534', '#0f2918', '#4ade80', '#eab308', TENA_ADAM_HERB_SVG),
  },
  {
    id: 'abujedid_cloth',
    label: 'Abujedid Cloth',
    dataUrl: makeCeremonyBadgeDataUrl('#6c4327', '#241208', '#fef3c7', '#eab308', ABUJEDID_CLOTH_SVG),
  },
  {
    id: 'habesha_trim',
    label: 'Habesha Trim',
    dataUrl: makeCeremonyBadgeDataUrl('#3f1d0d', '#160903', '#fde047', '#f59e0b', HABESHA_TRIM_SVG),
  },
  {
    id: 'coal_brazier',
    label: 'Coal Brazier',
    dataUrl: makeCeremonyBadgeDataUrl('#7f1d1d', '#1c0a06', '#f97316', '#fb923c', COAL_BRAZIER_SVG),
  },
  {
    id: 'abol_round',
    label: 'Abol Round',
    dataUrl: makeCeremonyBadgeDataUrl('#854d0e', '#261306', '#fde047', '#fde047', ABOL_ROUND_SVG),
  },
  {
    id: 'tona_round',
    label: 'Tona Round',
    dataUrl: makeCeremonyBadgeDataUrl('#9a3412', '#261106', '#fdba74', '#fb923c', TONA_ROUND_SVG),
  },
  {
    id: 'baraka_round',
    label: 'Baraka Round',
    dataUrl: makeCeremonyBadgeDataUrl('#14532d', '#1a1208', '#fde047', '#4ade80', BARAKA_ROUND_SVG),
  },
  {
    id: 'bolt_jebena',
    label: 'Bolt Jebena',
    dataUrl: makeCeremonyBadgeDataUrl('#b45309', '#241005', '#fde047', '#fde047', BOLT_JEBENA_SVG),
  },
  {
    id: 'espresso_crema_swirl',
    label: 'Espresso Crema Swirl',
    dataUrl: makeCeremonyBadgeDataUrl('#6c3114', '#1d0b04', '#fcd34d', '#f59e0b', ESPRESSO_CREMA_SWIRL_SVG),
  },
];

export const CEREMONY_AVATAR_IDS = [
  'jebena_pour',
  'sini_trio',
  'green_buna_beans',
  'roasted_buna',
  'mitad_roaster',
  'buna_smoke',
  'rekebot_stand',
  'kolo_bowl',
  'chechebsa_flatbread',
  'tena_adam_herb',
  'abujedid_cloth',
  'habesha_trim',
  'coal_brazier',
  'abol_round',
  'tona_round',
  'baraka_round',
  'bolt_jebena',
  'espresso_crema_swirl',
] as const;

export type CeremonyAvatarId = (typeof CEREMONY_AVATAR_IDS)[number];

const CEREMONY_AVATAR_ID_SET = new Set<string>(CEREMONY_AVATAR_IDS);
const CEREMONY_AVATAR_BY_ID = new Map<string, PresetAvatarOption>(
  ETHIOPIAN_COFFEE_CEREMONY_AVATARS.map((opt) => [opt.id, opt]),
);
const CEREMONY_AVATAR_ID_BY_DATA_URL = new Map<string, CeremonyAvatarId>(
  ETHIOPIAN_COFFEE_CEREMONY_AVATARS.map((opt) => [opt.dataUrl, opt.id as CeremonyAvatarId]),
);

export function isValidCeremonyAvatarId(raw: unknown): raw is CeremonyAvatarId {
  return typeof raw === 'string' && CEREMONY_AVATAR_ID_SET.has(raw.trim());
}

export function getCeremonyAvatarDataUrlById(raw: unknown): string | null {
  if (!isValidCeremonyAvatarId(raw)) return null;
  return CEREMONY_AVATAR_BY_ID.get(raw.trim())?.dataUrl ?? null;
}

export function getCeremonyAvatarIdByDataUrl(raw: unknown): CeremonyAvatarId | null {
  if (typeof raw !== 'string') return null;
  return CEREMONY_AVATAR_ID_BY_DATA_URL.get(raw) ?? null;
}

