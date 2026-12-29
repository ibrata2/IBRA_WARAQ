// رسومات الملزمة (SVG) — كلها تاخذ ألوانها من متغيرات القالب
export const waveTop = `
<svg class="pg-wave-top" viewBox="0 0 794 92" preserveAspectRatio="none" aria-hidden="true">
  <defs><linearGradient id="wtg" x1="0" x2="1"><stop offset="0" stop-color="var(--c2)"/><stop offset="1" stop-color="var(--c1)"/></linearGradient></defs>
  <path d="M0 0H794V40C700 70 610 18 500 36C390 54 300 82 190 58C120 43 60 40 0 56Z" fill="url(#wtg)"/>
  <path d="M0 64C60 48 120 51 190 66C300 90 390 62 500 44C610 26 700 78 794 48" fill="none" stroke="var(--accent)" stroke-width="2.2" opacity=".9"/>
  <path d="M0 72C80 58 140 64 210 76C310 94 400 70 510 54C620 38 710 84 794 58" fill="none" stroke="var(--accent)" stroke-width="1" opacity=".45"/>
</svg>`;

export const waveBottom = `
<svg class="pg-wave-bot" viewBox="0 0 794 110" preserveAspectRatio="none" aria-hidden="true">
  <defs><linearGradient id="wbg" x1="0" x2="1"><stop offset="0" stop-color="var(--c1)"/><stop offset="1" stop-color="var(--c2)"/></linearGradient></defs>
  <path d="M0 40C110 10 220 14 330 34C450 56 560 62 670 40C720 30 760 26 794 30V110H0Z" fill="url(#wbg)"/>
  <path d="M0 34C110 4 220 8 330 28C450 50 560 56 670 34C720 24 760 20 794 24" fill="none" stroke="var(--accent)" stroke-width="2.4"/>
</svg>`;

// صورة الغلاف: كتاب مفتوح + عدسة مكبرة
export const coverArt = `
<svg viewBox="0 0 600 420" class="cv-art" aria-hidden="true">
  <defs>
    <linearGradient id="pgL" x1="0" x2="1"><stop offset="0" stop-color="#fffdf6"/><stop offset="1" stop-color="#efe6d2"/></linearGradient>
    <linearGradient id="pgR" x1="1" x2="0"><stop offset="0" stop-color="#fffdf6"/><stop offset="1" stop-color="#ebe1ca"/></linearGradient>
    <radialGradient id="lens" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#ffffff" stop-opacity=".9"/><stop offset="1" stop-color="var(--tint)" stop-opacity=".55"/></radialGradient>
    <linearGradient id="rim" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#f4dfa6"/><stop offset=".5" stop-color="var(--accent)"/><stop offset="1" stop-color="#8a6a2c"/></linearGradient>
    <filter id="sh" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="14" stdDeviation="14" flood-color="#000" flood-opacity=".28"/></filter>
  </defs>
  <g filter="url(#sh)">
    <path d="M300 112 C230 88 140 86 52 110 L36 330 C130 306 222 310 300 338Z" fill="var(--c1)"/>
    <path d="M300 112 C370 88 460 86 548 110 L564 330 C470 306 378 310 300 338Z" fill="var(--c1)"/>
    <path d="M300 104 C232 80 146 78 64 100 L54 318 C140 296 226 300 300 326Z" fill="url(#pgL)"/>
    <path d="M300 104 C368 80 454 78 536 100 L546 318 C460 296 374 300 300 326Z" fill="url(#pgR)"/>
  </g>
  <g stroke="#b9ad93" stroke-width="5" stroke-linecap="round" opacity=".55">
    <path d="M96 140 C150 128 210 128 268 140"/><path d="M94 170 C150 158 210 158 268 170"/><path d="M92 200 C150 188 210 188 268 200"/>
    <path d="M90 230 C150 218 210 218 268 230"/><path d="M88 260 C150 248 200 248 240 256"/>
    <path d="M332 140 C390 128 450 128 504 140"/><path d="M332 170 C390 158 450 158 506 170"/><path d="M332 200 C390 188 450 188 508 200"/>
    <path d="M332 230 C390 218 450 218 510 230"/>
  </g>
  <path d="M104 214 C150 204 190 204 220 210" stroke="var(--accent)" stroke-width="9" stroke-linecap="round" opacity=".55"/>
  <path d="M280 320 l14 64 l12 -22 l20 18 l-10 -62z" fill="#b5523b"/>
  <g transform="translate(410 190) rotate(-28)">
    <rect x="-14" y="92" width="28" height="120" rx="12" fill="#22303a"/>
    <rect x="-16" y="84" width="32" height="22" rx="6" fill="url(#rim)"/>
    <circle r="92" fill="url(#lens)" stroke="url(#rim)" stroke-width="16"/>
    <circle r="92" fill="none" stroke="#ffffff" stroke-opacity=".5" stroke-width="3" transform="scale(.86)"/>
    <path d="M-48 -54 a70 70 0 0 1 60 -22" stroke="#fff" stroke-width="9" stroke-linecap="round" opacity=".8" fill="none"/>
  </g>
</svg>`;

// صورة الخاتمة: كتاب مغلق وقلم
export const closingArt = `
<svg viewBox="0 0 560 360" class="cl-art" aria-hidden="true">
  <defs>
    <linearGradient id="bc" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="var(--c2)"/><stop offset="1" stop-color="var(--c1)"/></linearGradient>
    <filter id="sh2" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="16" stdDeviation="14" flood-color="#000" flood-opacity=".3"/></filter>
  </defs>
  <g filter="url(#sh2)" transform="translate(280 190) skewX(-18) rotate(-14)">
    <rect x="-200" y="-104" width="400" height="236" rx="10" fill="#203038"/>
    <rect x="-196" y="-100" width="392" height="216" rx="6" fill="#f4ecd8"/>
    <rect x="-200" y="-120" width="400" height="230" rx="10" fill="url(#bc)"/>
    <rect x="-186" y="-106" width="372" height="202" rx="6" fill="none" stroke="var(--accent)" stroke-width="2"/>
    <rect x="-100" y="-60" width="200" height="104" rx="6" fill="var(--c1)" stroke="var(--accent)" stroke-width="2"/>
    <path d="M-70 -30H70M-70 -6H60M-70 18H30" stroke="var(--accent)" stroke-opacity=".7" stroke-width="6" stroke-linecap="round"/>
    <path d="M-40 110 l0 70 l20 -24 l20 24 l0 -70z" fill="#b5523b"/>
  </g>
  <g transform="translate(470 70) rotate(28)">
    <rect x="-9" y="-70" width="18" height="140" rx="5" fill="var(--c1)"/>
    <rect x="-9" y="-70" width="18" height="18" fill="var(--accent)"/>
    <path d="M-9 70 L0 96 L9 70Z" fill="#e2c084"/><path d="M-3 86 L0 96 L3 86Z" fill="#333"/>
  </g>
</svg>`;

export const defaultLogo = `
<svg viewBox="0 0 120 120" class="logo-svg">
  <defs><linearGradient id="lg1" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="var(--c2)"/><stop offset="1" stop-color="var(--c1)"/></linearGradient></defs>
  <circle cx="60" cy="60" r="56" fill="url(#lg1)" stroke="var(--accent)" stroke-width="5"/>
  <path d="M60 40 C50 34 38 33 28 36 V82 C38 79 50 80 60 86Z" fill="#fff" opacity=".95"/>
  <path d="M60 40 C70 34 82 33 92 36 V82 C82 79 70 80 60 86Z" fill="#fff" opacity=".8"/>
  <path d="M60 40V86" stroke="var(--accent)" stroke-width="3"/>
</svg>`;

export const tgIcon = `<svg viewBox="0 0 24 24" class="ic"><circle cx="12" cy="12" r="12" fill="currentColor"/><path d="M5.5 11.8l11-4.3c.5-.2 1 .1.8.9l-1.9 8.9c-.1.6-.5.8-1 .5l-2.9-2.1-1.4 1.3c-.2.2-.3.3-.6.3l.2-3 5.4-4.9c.2-.2 0-.3-.3-.1l-6.7 4.2-2.9-.9c-.6-.2-.6-.6.2-.9z" fill="#fff"/></svg>`;
export const bookIcon = `<svg viewBox="0 0 24 24" class="ic"><rect width="24" height="24" rx="6" fill="currentColor"/><path d="M12 7.5c-1.6-1-3.6-1.2-5.5-.8v10c1.9-.4 3.9-.2 5.5.8m0-10c1.6-1 3.6-1.2 5.5-.8v10c-1.9-.4-3.9-.2-5.5.8m0-10v10" stroke="#fff" stroke-width="1.4" fill="none" stroke-linejoin="round"/></svg>`;

// زخرفة نجمة ثمانية (هندسية) للغلاف
export const starPattern = `
<svg class="cx-stars" width="794" height="1123" aria-hidden="true">
  <defs><pattern id="st8" width="96" height="96" patternUnits="userSpaceOnUse">
    <g fill="none" stroke="var(--accent)" stroke-width="1.4"><rect x="24" y="24" width="48" height="48"/><rect x="24" y="24" width="48" height="48" transform="rotate(45 48 48)"/><circle cx="48" cy="48" r="13"/>
    <path d="M48 0V14M48 82V96M0 48H14M82 48H96M0 0L24 24M96 0L72 24M0 96L24 72M96 96L72 72"/></g></pattern>
    <linearGradient id="cgx" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="var(--c2)"/><stop offset="1" stop-color="var(--c1)"/></linearGradient></defs>
  <rect width="794" height="1123" fill="url(#cgx)"/><rect width="794" height="1123" fill="url(#st8)" opacity=".34"/>
  <rect x="24" y="24" width="746" height="1075" rx="10" fill="none" stroke="var(--accent)" stroke-width="2.5"/><rect x="33" y="33" width="728" height="1057" rx="6" fill="none" stroke="var(--accent)" stroke-opacity=".5"/>
</svg>`;
const cor = `<path d="M4 92V22Q4 4 22 4H92M14 74V30Q14 14 30 14H74" /><path d="M24 24l17 0l-17 17z" fill="var(--accent)" stroke="none"/><rect x="33" y="33" width="15" height="15" transform="rotate(45 40.500 40.500)"/><circle cx="96" cy="4" r="3.500" fill="var(--accent)" stroke="none"/><circle cx="4" cy="96" r="3.500" fill="var(--accent)" stroke="none"/>`;
export const cornerFrame = `
<svg class="pg-frame" width="794" height="1123" viewBox="0 0 794 1123" aria-hidden="true">
  <rect x="19" y="19" width="756" height="1085" rx="16" fill="none" stroke="var(--c1)" stroke-width="2"/>
  <rect x="26" y="26" width="742" height="1071" rx="11" fill="none" stroke="var(--accent)" stroke-width="1"/>
  <g fill="none" stroke="var(--accent)" stroke-width="2.200"><g transform="translate(26 26)">${cor}</g><g transform="translate(768 26) scale(-1 1)">${cor}</g><g transform="translate(26 1097) scale(1 -1)">${cor}</g><g transform="translate(768 1097) scale(-1 -1)">${cor}</g></g>
</svg>`;
