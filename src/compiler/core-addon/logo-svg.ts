/**
 * Procedural Vector SVG Generator for the STARGATE SG-2 Title Emblem (1024x256).
 * Uses explicit geometric Roman-chiseled paths (zero external font dependencies)
 * including the iconic Earth Point-of-Origin pyramid and sun ring glyph.
 */

export interface BuildSg2WordmarkSvgOptions {
  hover?: boolean;
}

/**
 * Builds a clean 1024x256 transparent-background SVG wordmark reading
 * "STARGÅTE" (with Earth Point-of-Origin pyramid/sun glyph) over "S G - 2".
 */
export function buildSg2WordmarkSvg(options: BuildSg2WordmarkSvgOptions = {}): string {
  const hover = Boolean(options.hover);
  const silverStops = hover
    ? [
        '<stop offset="0%" stop-color="#ffffff"/>',
        '<stop offset="42%" stop-color="#d8f2ff"/>',
        '<stop offset="56%" stop-color="#7fa4bf"/>',
        '<stop offset="100%" stop-color="#eef8ff"/>',
      ]
    : [
        '<stop offset="0%" stop-color="#ffffff"/>',
        '<stop offset="42%" stop-color="#d5e2ee"/>',
        '<stop offset="56%" stop-color="#697f95"/>',
        '<stop offset="100%" stop-color="#dde7f0"/>',
      ];

  const goldStops = hover
    ? [
        '<stop offset="0%" stop-color="#fff8dc"/>',
        '<stop offset="48%" stop-color="#ffd573"/>',
        '<stop offset="100%" stop-color="#d98a26"/>',
      ]
    : [
        '<stop offset="0%" stop-color="#fff0bd"/>',
        '<stop offset="48%" stop-color="#e5c88f"/>',
        '<stop offset="100%" stop-color="#b47b2a"/>',
      ];

  // Top row letter paths defined inside each 72x82 local cell, positioned at xOffsets, y=50
  const yTop = 50;
  const xPos = [82, 198, 304, 422, 536, 650, 766, 874];

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 256" width="1024" height="256">
  <defs>
    <linearGradient id="sg2SilverGrad" x1="0%" y1="0%" x2="0%" y2="100%">
      ${silverStops.join('\n      ')}
    </linearGradient>
    <linearGradient id="sg2GoldGrad" x1="0%" y1="0%" x2="0%" y2="100%">
      ${goldStops.join('\n      ')}
    </linearGradient>
    <linearGradient id="sg2RuleLeft" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#e5c88f" stop-opacity="0"/>
      <stop offset="55%" stop-color="#e5c88f" stop-opacity="0.75"/>
      <stop offset="100%" stop-color="#7dd3fc" stop-opacity="0.95"/>
    </linearGradient>
    <linearGradient id="sg2RuleRight" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#7dd3fc" stop-opacity="0.95"/>
      <stop offset="45%" stop-color="#e5c88f" stop-opacity="0.75"/>
      <stop offset="100%" stop-color="#e5c88f" stop-opacity="0"/>
    </linearGradient>
    <radialGradient id="sg2SunGlow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#f5b841" stop-opacity="0"/>
      <stop offset="48%" stop-color="#fffbeb" stop-opacity="0.45"/>
      <stop offset="68%" stop-color="#f5b841" stop-opacity="0.32"/>
      <stop offset="100%" stop-color="#f5b841" stop-opacity="0"/>
    </radialGradient>
    <filter id="sg2Shadow" x="-8%" y="-15%" width="116%" height="140%">
      <feGaussianBlur in="SourceAlpha" stdDeviation="3.5"/>
      <feOffset dx="0" dy="3.5" result="offsetblur"/>
      <feComponentTransfer>
        <feFuncA type="linear" slope="0.88"/>
      </feComponentTransfer>
      <feMerge>
        <feMergeNode/>
        <feMergeNode in="SourceGraphic"/>
      </feMerge>
    </filter>
  </defs>

  <g filter="url(#sg2Shadow)">
    <!-- S -->
    <g transform="translate(${xPos[0]}, ${yTop})">
      <path fill="url(#sg2SilverGrad)" stroke="#f8fafc" stroke-opacity="0.35" stroke-width="0.9"
        d="M 59 13 L 52 21 C 46 14 39 11 31 11 C 22 11 16 15 16 22 C 16 29 22 32 36 36 C 53 40 64 46 64 60 C 64 74 51 83 34 83 C 20 83 10 78 3 69 L 11 60 C 18 68 26 72 35 72 C 45 72 51 67 51 60 C 51 53 45 49 31 45 C 14 41 4 35 4 22 C 4 9 16 0 32 0 C 44 0 53 4 59 13 Z"/>
    </g>

    <!-- T -->
    <g transform="translate(${xPos[1]}, ${yTop})">
      <path fill="url(#sg2SilverGrad)" stroke="#f8fafc" stroke-opacity="0.35" stroke-width="0.9"
        d="M 2 1 L 68 1 L 68 13 L 41 13 L 41 82 L 29 82 L 29 13 L 2 13 Z"/>
    </g>

    <!-- A -->
    <g transform="translate(${xPos[2]}, ${yTop})">
      <path fill="url(#sg2SilverGrad)" stroke="#f8fafc" stroke-opacity="0.35" stroke-width="0.9" fill-rule="evenodd"
        d="M 30 1 L 44 1 L 72 82 L 58 82 L 51 61 L 23 61 L 16 82 L 2 82 Z M 37 16 L 26 50 L 48 50 Z"/>
    </g>

    <!-- R -->
    <g transform="translate(${xPos[3]}, ${yTop})">
      <path fill="url(#sg2SilverGrad)" stroke="#f8fafc" stroke-opacity="0.35" stroke-width="0.9" fill-rule="evenodd"
        d="M 6 1 L 41 1 C 57 1 66 10 66 24 C 66 36 58 44 45 46 L 68 82 L 53 82 L 33 48 L 19 48 L 19 82 L 6 82 Z M 19 12 L 19 37 L 39 37 C 48 37 53 32 53 24 C 53 16 48 12 39 12 Z"/>
    </g>

    <!-- G -->
    <g transform="translate(${xPos[4]}, ${yTop})">
      <path fill="url(#sg2SilverGrad)" stroke="#f8fafc" stroke-opacity="0.35" stroke-width="0.9"
        d="M 62 15 L 53 23 C 47 16 40 12 32 12 C 19 12 12 24 12 41 C 12 59 20 71 34 71 C 43 71 49 67 53 62 L 53 49 L 36 49 L 36 38 L 65 38 L 65 69 C 57 78 46 83 33 83 C 12 83 0 67 0 41 C 0 16 13 0 33 0 C 46 0 56 5 62 15 Z"/>
    </g>

    <!-- Earth Point-of-Origin A (chevron legs + hovering open sun ring) -->
    <g transform="translate(${xPos[5]}, ${yTop})">
      <circle cx="37" cy="-12" r="23" fill="url(#sg2SunGlow)"/>
      <circle cx="37" cy="-12" r="10.2" fill="none" stroke="url(#sg2GoldGrad)" stroke-width="4.4"/>
      <path fill="url(#sg2SilverGrad)" stroke="#f8fafc" stroke-opacity="0.4" stroke-width="0.9"
        d="M 31 11 L 43 11 L 72 82 L 57 82 L 37 29 L 17 82 L 2 82 Z"/>
    </g>

    <!-- T -->
    <g transform="translate(${xPos[6]}, ${yTop})">
      <path fill="url(#sg2SilverGrad)" stroke="#f8fafc" stroke-opacity="0.35" stroke-width="0.9"
        d="M 2 1 L 68 1 L 68 13 L 41 13 L 41 82 L 29 82 L 29 13 L 2 13 Z"/>
    </g>

    <!-- E -->
    <g transform="translate(${xPos[7]}, ${yTop})">
      <path fill="url(#sg2SilverGrad)" stroke="#f8fafc" stroke-opacity="0.35" stroke-width="0.9"
        d="M 6 1 L 62 1 L 62 13 L 19 13 L 19 35 L 54 35 L 54 46 L 19 46 L 19 70 L 63 70 L 63 82 L 6 82 Z"/>
    </g>

    <!-- Tapered flanking rules around S G - 2 -->
    <rect x="86" y="189" width="290" height="2.6" rx="1.3" fill="url(#sg2RuleLeft)"/>
    <rect x="648" y="189" width="290" height="2.6" rx="1.3" fill="url(#sg2RuleRight)"/>

    <!-- Subtitle row: S G - 2 in Egyptian Gold (centered around x=512, y=170..210) -->
    <g transform="translate(414, 170) scale(0.46)">
      <!-- S -->
      <path fill="url(#sg2GoldGrad)"
        d="M 59 13 L 52 21 C 46 14 39 11 31 11 C 22 11 16 15 16 22 C 16 29 22 32 36 36 C 53 40 64 46 64 60 C 64 74 51 83 34 83 C 20 83 10 78 3 69 L 11 60 C 18 68 26 72 35 72 C 45 72 51 67 51 60 C 51 53 45 49 31 45 C 14 41 4 35 4 22 C 4 9 16 0 32 0 C 44 0 53 4 59 13 Z"/>
      <!-- G -->
      <g transform="translate(106, 0)">
        <path fill="url(#sg2GoldGrad)"
          d="M 62 15 L 53 23 C 47 16 40 12 32 12 C 19 12 12 24 12 41 C 12 59 20 71 34 71 C 43 71 49 67 53 62 L 53 49 L 36 49 L 36 38 L 65 38 L 65 69 C 57 78 46 83 33 83 C 12 83 0 67 0 41 C 0 16 13 0 33 0 C 46 0 56 5 62 15 Z"/>
      </g>
      <!-- Hyphen -->
      <rect x="210" y="37" width="44" height="11" rx="2" fill="url(#sg2GoldGrad)"/>
      <!-- 2 -->
      <g transform="translate(292, 0)">
        <path fill="url(#sg2GoldGrad)"
          d="M 4 20 C 9 7 21 0 36 0 C 54 0 66 10 66 24 C 66 36 58 45 40 57 L 20 70 L 67 70 L 67 82 L 3 82 L 3 72 L 33 51 C 48 41 53 34 53 24 C 53 16 46 11 36 11 C 26 11 19 16 15 25 Z"/>
      </g>
    </g>
  </g>
</svg>
`;
}
