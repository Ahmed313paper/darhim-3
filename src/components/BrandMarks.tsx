import React from 'react';
import { Language } from '../types/dirham';

interface DirhamIconProps {
  size?: number;
  className?: string;
}

/**
 * Rule 6: Custom MIVRA <DirhamIcon />
 * Matches exact orientation of reference 73505.jpg:
 * - Solid #52270A background with flat pure white (#FFFFFF) geometry
 * - Top-left rounded folded spine (↖) with two parallel diagonal fold lines
 * - Top-right pocket opening (↗) with two stacked banknotes & coin ring emblems
 * - Bottom-right rounded snap-clasp strap (↘) with small square cutout
 * - Bottom-left pixel dissolution (↙): 3 notches + 1 inner square cutout + 5 detached white squares
 * - Explicitly dir="ltr" with zero CSS scaleX(-1) or RTL mirroring
 */
export const DirhamIcon: React.FC<DirhamIconProps> = ({ size = 56, className = '' }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 512 512"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`}
      style={{ transform: 'none' }}
      aria-label="Dirham App Icon"
    >
      <rect width="512" height="512" rx="116" fill="#52270A" />

      <g transform="translate(256, 256) rotate(42) translate(-256, -256)">
        {/* Back (upper-left) banknote */}
        <rect x="174" y="102" width="134" height="108" rx="4" fill="#FFFFFF" />
        <rect x="188" y="116" width="106" height="80" fill="#52270A" />
        <path d="M188 116 H214 A26 26 0 0 1 188 142 Z" fill="#FFFFFF" />
        <path d="M294 116 H268 A26 26 0 0 0 294 142 Z" fill="#FFFFFF" />
        {/* Coin emblem inside back banknote */}
        <circle cx="240" cy="176" r="32" fill="#52270A" stroke="#FFFFFF" strokeWidth="8.5" />
        <circle cx="240" cy="176" r="20" fill="#FFFFFF" />

        {/* Front (lower-right) banknote overlapping cleanly */}
        <rect x="228" y="124" width="152" height="96" rx="4" fill="#52270A" />
        <rect x="236" y="132" width="138" height="84" rx="3" fill="#FFFFFF" />
        <rect x="250" y="146" width="110" height="62" fill="#52270A" />
        <path d="M250 146 H274 A24 24 0 0 1 250 170 Z" fill="#FFFFFF" />
        <path d="M360 146 H336 A24 24 0 0 0 360 170 Z" fill="#FFFFFF" />
        {/* Coin emblem inside front banknote */}
        <circle cx="305" cy="194" r="32" fill="#52270A" stroke="#FFFFFF" strokeWidth="8.5" />
        <circle cx="305" cy="194" r="20" fill="#FFFFFF" />

        {/* Back cover outer rim extending on the right behind the clasp */}
        <rect x="254" y="206" width="150" height="166" rx="26" fill="#FFFFFF" />

        {/* Rounded folded spine arch on upper-left */}
        <path
          d="M132 232 V202 C132 183 151 174 169 185 L188 197 L177 212 L160 201 C153 197 148 200 148 208 V232 Z"
          fill="#FFFFFF"
        />

        {/* Main folded wallet body */}
        <rect
          x="132"
          y="206"
          width="256"
          height="168"
          rx="26"
          fill="#FFFFFF"
          stroke="#52270A"
          strokeWidth="12"
        />

        {/* Two parallel diagonal fold crease lines */}
        <line
          x1="158"
          y1="224"
          x2="372"
          y2="224"
          stroke="#52270A"
          strokeWidth="9"
          strokeLinecap="round"
        />
        <line
          x1="158"
          y1="242"
          x2="372"
          y2="242"
          stroke="#52270A"
          strokeWidth="9"
          strokeLinecap="round"
        />

        {/* Rounded snap-clasp strap on lower-right */}
        <rect
          x="314"
          y="264"
          width="86"
          height="52"
          rx="16"
          fill="#FFFFFF"
          stroke="#52270A"
          strokeWidth="11"
        />
        <rect x="331" y="282" width="16" height="16" rx="3" fill="#52270A" />

        {/* Bottom-left pixel dissolution notches (3 edge notches + 1 inner square cutout) */}
        <rect x="148" y="346" width="24" height="28" fill="#52270A" />
        <rect x="196" y="346" width="24" height="28" fill="#52270A" />
        <rect x="244" y="346" width="22" height="28" fill="#52270A" />
        <rect x="216" y="302" width="22" height="22" fill="#52270A" />
      </g>

      {/* 5 detached white MIVRA pixel squares floating toward bottom-left corner */}
      <rect x="84" y="328" width="32" height="32" fill="#FFFFFF" />
      <rect x="138" y="346" width="26" height="26" fill="#FFFFFF" />
      <rect x="180" y="392" width="24" height="24" fill="#FFFFFF" />
      <rect x="130" y="400" width="18" height="18" fill="#FFFFFF" />
      <rect x="94" y="422" width="14" height="14" fill="#FFFFFF" />
    </svg>
  );
};

/**
 * Animated splash variant sharing exact non-mirrored DirhamIcon geometry
 */
export const DirhamIconAnimated: React.FC<DirhamIconProps> = ({ size = 72, className = '' }) => {
  return (
    <div className={`inline-flex items-center justify-center animate-pulse ${className}`} dir="ltr">
      <DirhamIcon size={size} />
    </div>
  );
};

interface DirhamWordmarkProps {
  language: Language;
  className?: string;
}

/**
 * Rule 6: Custom SVG <DirhamWordmark />
 */
export const DirhamWordmark: React.FC<DirhamWordmarkProps> = ({ language, className = '' }) => {
  if (language === 'en') {
    return (
      <svg
        viewBox="0 0 540 130"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-label="DIRHAM Wordmark"
      >
        {/* D */}
        <path
          d="M28 24 H58 C88 24 106 42 106 66 C106 90 88 108 58 108 H28 V24 Z M48 42 V90 H58 C76 90 86 80 86 66 C86 52 76 42 58 42 H48 Z"
          fill="currentColor"
        />
        {/* I */}
        <rect x="122" y="24" width="21" height="84" rx="4" fill="currentColor" />
        {/* R */}
        <path
          d="M161 24 H197 C216 24 228 35 228 52 C228 65 220 75 207 78 L230 108 H206 L186 80 H181 V108 H161 V24 Z M181 41 V64 H195 C203 64 208 59 208 52 C208 45 203 41 195 41 H181 Z"
          fill="currentColor"
        />
        {/* H with intertwined currency ring */}
        <rect x="244" y="24" width="20" height="84" rx="4" fill="currentColor" />
        <rect x="304" y="24" width="20" height="84" rx="4" fill="currentColor" />
        <circle cx="284" cy="66" r="27" stroke="currentColor" strokeWidth="14" />
        <circle cx="284" cy="66" r="21" stroke="currentColor" strokeOpacity="0.45" strokeWidth="6" />
        {/* A */}
        <path
          d="M342 108 L368 24 H392 L418 108 H396 L390 88 H370 L364 108 H342 Z M374 71 H386 L380 48 L374 71 Z"
          fill="currentColor"
        />
        {/* M with pixel-dissolved right tail */}
        <path
          d="M432 108 V38 C432 29 439 24 448 24 C455 24 461 28 465 34 L474 49 L483 34 C487 28 493 24 500 24 C509 24 516 29 516 38 V92 H496 V49 L482 72 H466 L452 49 V108 H432 Z"
          fill="currentColor"
        />
        <rect x="498" y="96" width="11" height="11" fill="currentColor" />
        <rect x="514" y="101" width="13" height="13" fill="currentColor" />
        <rect x="496" y="114" width="9" height="9" fill="currentColor" />
        <rect x="519" y="119" width="7" height="7" fill="currentColor" />
        <rect x="530" y="106" width="6" height="6" fill="currentColor" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 540 155"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="شعار دِرهَم"
    >
      {/* د */}
      <path
        d="M412 42 H454 C478 42 494 58 494 82 V106 H406 V85 H471 V80 C471 68 463 62 450 62 H412 V42 Z"
        fill="currentColor"
      />
      {/* ر */}
      <path
        d="M366 42 H389 V90 C389 113 372 128 345 128 H332 V107 H344 C360 107 366 100 366 88 V42 Z"
        fill="currentColor"
      />
      {/* هـ with intertwined currency ring */}
      <path
        d="M234 26 C276 10 318 32 318 74 V106 H210 V85 H295 V74 C295 46 268 34 242 46 L234 26 Z"
        fill="currentColor"
      />
      <circle cx="265" cy="74" r="24" stroke="currentColor" strokeWidth="13" />
      <circle cx="265" cy="74" r="18" stroke="currentColor" strokeOpacity="0.4" strokeWidth="6" />
      {/* م */}
      <path
        d="M172 42 C196 42 214 58 214 82 V106 H120 C112 106 108 110 108 118 V125 H86 V116 C86 95 99 85 119 85 H132 C131 82 130 78 130 74 C130 55 148 42 172 42 Z M172 62 C160 62 151 69 151 77 C151 84 160 88 172 88 C184 88 192 84 192 76 C192 68 184 62 172 62 Z"
        fill="currentColor"
      />
      <rect x="86" y="128" width="11" height="11" fill="currentColor" />
      <rect x="70" y="133" width="11" height="11" fill="currentColor" />
      <rect x="56" y="127" width="8" height="8" fill="currentColor" />
      <rect x="74" y="145" width="8" height="8" fill="currentColor" />
      <rect x="44" y="139" width="6" height="6" fill="currentColor" />
    </svg>
  );
};

interface MivraBrownFooterLogoProps {
  className?: string;
}

/**
 * Official MIVRA Brown/White Split Leaf + MIVRA (brown A triangle) + ميرفا Footer Logo (Ref 73522.jpg)
 */
export const MivraBrownFooterLogo: React.FC<MivraBrownFooterLogoProps> = ({ className = '' }) => {
  return (
    <svg
      viewBox="0 0 360 272"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="MIVRA ميرفا"
    >
      {/* Diagonal Split Leaf Icon (bottom-left to top-right) */}
      {/* Upper-left half + stem in solid pure white (#FFFFFF) */}
      <path
        d="M253 16 C204 20 156 44 134 80 C123 97 123 114 126 125 L103 151 C99 155 99 161 103 164 C107 167 112 165 115 160 L132 135 C163 92 204 51 253 16 Z"
        fill="#FFFFFF"
      />

      {/* Lower-right half in MIVRA signature brown (#52270A) with jagged pixel-stepped notch */}
      <path
        d="M254 20 C209 54 170 92 137 134 C156 141 184 138 205 123 L213 115 L202 104 L212 94 L201 83 L212 72 L223 83 L233 73 L222 62 L231 53 C242 41 250 30 254 20 Z"
        fill="#52270A"
      />

      {/* 3 detached MIVRA brown (#52270A) pixel squares floating to the right */}
      <rect x="242" y="64" width="9" height="9" fill="#52270A" />
      <rect x="228" y="84" width="13" height="13" fill="#52270A" />
      <rect x="252" y="82" width="8" height="8" fill="#52270A" />

      {/* MIVRA geometric uppercase wordmark in pure white (#FFFFFF) */}
      {/* M */}
      <path
        d="M42 216 V183 C42 179 45 176 49 176 C52 176 55 178 57 181 L70 202 L83 181 C85 178 88 176 91 176 C95 176 98 179 98 183 V216 H90 V188 L75 212 H65 L50 188 V216 H42 Z"
        fill="#FFFFFF"
      />
      {/* I */}
      <rect x="114" y="176" width="9" height="40" rx="2" fill="#FFFFFF" />
      {/* V */}
      <path
        d="M137 176 H146 L160 206 L174 176 H183 L165 216 H155 L137 176 Z"
        fill="#FFFFFF"
      />
      {/* R */}
      <path
        d="M196 176 H222 C233 176 240 181 240 190 C240 197 235 202 227 203 L241 216 H230 L217 204 H205 V216 H196 V176 Z M205 183 V197 H221 C227 197 231 194 231 190 C231 186 227 183 221 183 H205 Z"
        fill="#FFFFFF"
      />
      {/* A with inner triangle filled in MIVRA brown (#52270A) */}
      <path
        d="M252 216 L275 176 H287 L310 216 H298 L292 206 H270 L264 216 H252 Z"
        fill="#FFFFFF"
      />
      <path d="M271 203 H291 L281 184 L271 203 Z" fill="#52270A" />

      {/* ميرفا Arabic subtitle directly beneath MIVRA in pure white (#FFFFFF) */}
      <g fill="#FFFFFF">
        {/* ا */}
        <rect x="118" y="226" width="5.5" height="27" rx="2.5" />
        {/* ف (smooth rounded loop + dot above + baseline connecting to ي/م) */}
        <path
          d="M140 232 C145.5 232 149 235.5 149 241.5 V248 H155 V253 H131 C124 253 120 249.5 120 244 V242.5 H125.5 V244 C125.5 246.5 127.5 248 131.5 248 H143.5 V245.5 C142.2 246.4 140.5 247 138.5 247 C133.5 247 130 244 130 239.5 C130 235 134 232 140 232 Z M139.5 236.5 C137 236.5 135.2 237.8 135.2 239.6 C135.2 241.5 137 242.8 139.5 242.8 C142 242.8 143.8 241.5 143.8 239.6 C143.8 237.8 142 236.5 139.5 236.5 Z"
        />
        <circle cx="139.5" cy="226.5" r="2.7" />
        {/* ر */}
        <path d="M167 239 H173 V249 C173 256.5 167 261.5 157.5 261.5 H153 V256.5 H157.5 C163.5 256.5 167 253.5 167 248.5 V239 Z" />
        {/* ي + م seamlessly joined */}
        <path
          d="M192 237.5 H198 V248 H212.5 V246.5 C212 245.5 211.5 244.2 211.5 242.8 C211.5 238.2 215.8 235 221.8 235 C228.5 235 233.5 239 233.5 244.8 C233.5 250 229 253 222 253 H184 V248 H192 V237.5 Z M221.8 239.8 C218.8 239.8 216.8 241.2 216.8 243.8 C216.8 246.4 218.8 248 221.8 248 C225.2 248 227.5 246.4 227.5 243.8 C227.5 241.2 225.2 239.8 221.8 239.8 Z"
        />
        <circle cx="190" cy="259" r="2.5" />
        <circle cx="198.5" cy="259" r="2.5" />
      </g>
    </svg>
  );
};

interface MivraWordmarkProps {
  className?: string;
}

/**
 * Legacy compact MIVRA leaf wordmark export (preserved for compatibility)
 */
export const MivraWordmark: React.FC<MivraWordmarkProps> = ({ className = '' }) => {
  return (
    <svg
      viewBox="0 0 180 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="MIVRA"
    >
      <path d="M12 40 V14 L24 30 L36 14 V40" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
      <line x1="50" y1="14" x2="50" y2="40" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" />
      <path d="M62 14 L73 40 L84 14" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M96 40 V14 H109 C115 14 118 18 118 23 C118 28 115 31 109 31 H96 M108 31 L119 40" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M130 40 L141 14 L152 40" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M141 12 C141 6 146 3 151 3 C151 8 147 12 141 12 Z" fill="currentColor" />
      <path d="M149 12 C152 7 158 7 161 9 C159 13 154 14 149 12 Z" fill="currentColor" opacity="0.85" />
    </svg>
  );
};

/**
 * Compact MIVRA Signature for Settings Footer:
 * 26px diagonal split leaf (white upper-left + brown lower-right with notched edge + 3 pixels),
 * clean geometric MIVRA with #C67C3E inner A triangle, and ميرفا centered below.
 */
export const MivraCompactSignature: React.FC = () => {
  return (
    <div className="flex flex-col items-center justify-center gap-1 select-none">
      <svg
        width="26"
        height="26"
        viewBox="0 0 180 155"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <path
          d="M145 12 C100 16 56 38 36 72 C26 88 26 104 29 114 L8 138 C4 142 4 148 8 150 C12 153 17 151 20 146 L35 124 C63 83 100 45 145 12 Z"
          fill="#FFFFFF"
        />
        <path
          d="M146 16 C105 48 69 83 39 123 C57 129 83 126 102 112 L109 105 L99 95 L108 86 L98 76 L108 66 L118 76 L127 67 L117 57 L125 49 C135 38 142 26 146 16 Z"
          fill="#7C3F18"
        />
        <rect x="135" y="58" width="9" height="9" fill="#7C3F18" />
        <rect x="122" y="76" width="12" height="12" fill="#7C3F18" />
        <rect x="144" y="74" width="8" height="8" fill="#7C3F18" />
      </svg>

      <svg
        height="13"
        viewBox="0 0 280 42"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-label="MIVRA"
      >
        {/* M */}
        <path
          d="M6 41 V8 C6 4 9 1 13 1 C16 1 19 3 21 6 L34 27 L47 6 C49 3 52 1 55 1 C59 1 62 4 62 8 V41 H54 V13 L39 37 H29 L14 13 V41 H6 Z"
          fill="#FFFFFF"
        />
        {/* I */}
        <rect x="78" y="1" width="9" height="40" rx="2" fill="#FFFFFF" />
        {/* V */}
        <path d="M101 1 H110 L124 31 L138 1 H147 L129 41 H119 L101 1 Z" fill="#FFFFFF" />
        {/* R */}
        <path
          d="M160 1 H186 C197 1 204 6 204 15 C204 22 199 27 191 28 L205 41 H194 L181 29 H169 V41 H160 V1 Z M169 8 V22 H185 C191 22 195 19 195 15 C195 11 191 8 185 8 H169 Z"
          fill="#FFFFFF"
        />
        {/* A with inner triangle tinted #C67C3E */}
        <path d="M216 41 L239 1 H251 L274 41 H262 L256 31 H234 L228 41 H216 Z" fill="#FFFFFF" />
        <path d="M235 28 H255 L245 9 L235 28 Z" fill="#C67C3E" />
      </svg>

      <span className="text-[11px] font-medium text-[#B8A394] leading-none">
        ميرفا
      </span>
    </div>
  );
};

