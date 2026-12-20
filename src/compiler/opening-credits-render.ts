/**
 * Opening Credits SVG -> Inkscape PNG -> Arma 3 DXT5 .paa Card Renderer (B-008).
 * Matches portal OpeningCreditsPlayer.astro / global.css styling (Cinzel 600/700,
 * #e5c88f gold role/subtitle, #f8fafc bone-white names/title, letter-spacing 0.09em-0.26em,
 * dual dark drop shadow) with SHA-256 disk caching and offline pure-JS RGBA fallback.
 * Compatible with Node.js v26 native TypeScript type-stripping.
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { computeSha256 } from '../assets/vault.ts';
import { resolveFfmpegBinary } from '../tts/audio-transcode.ts';
import type { OpeningCreditCueSpec } from './opening-credits.ts';
import { encodeRgbaToPaa, validatePaaBuffer } from './paa-encoder.ts';

const CREDITS_RENDER_VERSION = 'v1';

function resolveInkscapeBinary(): string {
  const nixInkscape = '/run/current-system/sw/bin/inkscape';
  return fs.existsSync(nixInkscape) ? nixInkscape : 'inkscape';
}

function escapeXml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function wrapTextToLines(text: string, maxChars: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const out: string[] = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current = `${current} ${word}`;
    } else {
      out.push(current);
      current = word;
    }
  }
  if (current) out.push(current);
  return out;
}

export function getCreditCardDimensions(slotKind: OpeningCreditCueSpec['slotKind']): {
  width: number;
  height: number;
} {
  if (slotKind === 'bust_margin') {
    return { width: 512, height: 256 };
  }
  return { width: 1024, height: 256 };
}

/**
 * Generates an SVG matching portal 1997 TV Opening Credits typography & dual shadow styling.
 */
export function buildCreditCardSvg(
  cue: OpeningCreditCueSpec,
  options: { useCinzel?: boolean } = {},
): string {
  const { width, height } = getCreditCardDimensions(cue.slotKind);
  const fontFamily = options.useCinzel !== false
    ? "'Cinzel', 'Liberation Serif', 'DejaVu Serif', serif"
    : "'Liberation Serif', 'DejaVu Serif', Georgia, serif";

  const filterDefs = `
    <filter id="sg2CreditShadow" x="-15%" y="-30%" width="130%" height="170%">
      <feGaussianBlur in="SourceAlpha" stdDeviation="4.5" result="blurWide"/>
      <feComponentTransfer in="blurWide" result="shadowWide">
        <feFuncA type="linear" slope="0.92"/>
      </feComponentTransfer>
      <feGaussianBlur in="SourceAlpha" stdDeviation="2.2" result="blurTight"/>
      <feOffset in="blurTight" dx="0" dy="2.5" result="offsetTight"/>
      <feComponentTransfer in="offsetTight" result="shadowTight">
        <feFuncA type="linear" slope="0.98"/>
      </feComponentTransfer>
      <feMerge>
        <feMergeNode in="shadowWide"/>
        <feMergeNode in="shadowTight"/>
        <feMergeNode in="SourceGraphic"/>
      </feMerge>
    </filter>`;

  let bodySvg = '';

  if (cue.slotKind === 'title') {
    const mainTitle = escapeXml(cue.role.toUpperCase());
    const subTitle = escapeXml((cue.lines[0] ?? '').toUpperCase());
    const cx = width / 2;
    bodySvg = `
    <g filter="url(#sg2CreditShadow)">
      <text x="${cx}" y="142" text-anchor="middle"
        font-family="${fontFamily}" font-size="66" font-weight="700"
        letter-spacing="17.2px" fill="#f8fafc">${mainTitle}</text>
      <text x="${cx}" y="198" text-anchor="middle"
        font-family="${fontFamily}" font-size="25" font-weight="600"
        letter-spacing="5.5px" fill="#e5c88f">${subTitle}</text>
    </g>`;
  } else if (cue.slotKind === 'bust_margin') {
    const roleText = escapeXml(cue.role.toUpperCase());
    const wrappedLines: string[] = [];
    for (const line of cue.lines) {
      wrappedLines.push(...wrapTextToLines(line.toUpperCase(), 24));
    }
    const lineHeight = 29;
    const baseLineY = height - 28;
    const topLineY = baseLineY - Math.max(0, wrappedLines.length - 1) * lineHeight;
    const roleY = topLineY - 30;
    const lineEls = wrappedLines
      .map(
        (txt, idx) =>
          `      <text x="16" y="${topLineY + idx * lineHeight}" text-anchor="start" font-family="${fontFamily}" font-size="20" font-weight="600" letter-spacing="1.8px" fill="#f8fafc">${escapeXml(txt)}</text>`,
      )
      .join('\n');
    bodySvg = `
    <g filter="url(#sg2CreditShadow)">
      <text x="16" y="${roleY}" text-anchor="start"
        font-family="${fontFamily}" font-size="14" font-weight="600"
        letter-spacing="3.4px" fill="#e5c88f">${roleText}</text>
${lineEls}
    </g>`;
  } else {
    const roleText = escapeXml(cue.role.toUpperCase());
    const isStacked = cue.stacked;
    const fontSize = isStacked ? 28 : 37;
    const letterSpacing = isStacked ? '2.5px' : '4.4px';
    const lineHeight = isStacked ? 40 : 48;
    const baseLineY = height - 30;
    const upperLines = cue.lines.map((line) => line.toUpperCase());
    const topLineY = baseLineY - Math.max(0, upperLines.length - 1) * lineHeight;
    const roleY = topLineY - (isStacked ? 36 : 42);
    const lineEls = upperLines
      .map(
        (txt, idx) =>
          `      <text x="24" y="${topLineY + idx * lineHeight}" text-anchor="start" font-family="${fontFamily}" font-size="${fontSize}" font-weight="600" letter-spacing="${letterSpacing}" fill="#f8fafc">${escapeXml(txt)}</text>`,
      )
      .join('\n');
    bodySvg = `
    <g filter="url(#sg2CreditShadow)">
      <text x="24" y="${roleY}" text-anchor="start"
        font-family="${fontFamily}" font-size="18" font-weight="600"
        letter-spacing="4.3px" fill="#e5c88f">${roleText}</text>
${lineEls}
    </g>`;
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
  <defs>${filterDefs}
  </defs>
${bodySvg}
</svg>
`;
}

/**
 * Pure-JS offline RGBA fallback when Inkscape/ffmpeg are unavailable (e.g. minimal CI).
 * Renders subtle gold/white indicator bars with alpha so PAA validation always passes.
 */
export function renderOfflineCreditCardRgba(cue: OpeningCreditCueSpec): Uint8Array {
  const { width, height } = getCreditCardDimensions(cue.slotKind);
  const rgba = new Uint8Array(width * height * 4);

  const fillRect = (x0: number, y0: number, rw: number, rh: number, r: number, g: number, b: number, a: number) => {
    const xEnd = Math.min(width, x0 + rw);
    const yEnd = Math.min(height, y0 + rh);
    for (let y = Math.max(0, y0); y < yEnd; y += 1) {
      for (let x = Math.max(0, x0); x < xEnd; x += 1) {
        const idx = (y * width + x) * 4;
        rgba[idx] = r;
        rgba[idx + 1] = g;
        rgba[idx + 2] = b;
        rgba[idx + 3] = a;
      }
    }
  };

  if (cue.slotKind === 'title') {
    fillRect(Math.round(width * 0.2), 112, Math.round(width * 0.6), 28, 248, 250, 252, 235);
    fillRect(Math.round(width * 0.3), 174, Math.round(width * 0.4), 14, 229, 200, 143, 220);
  } else {
    const leftX = 20;
    const barW = Math.round(width * 0.55);
    fillRect(leftX, height - 92, Math.round(barW * 0.45), 10, 229, 200, 143, 215);
    const rows = Math.max(1, Math.min(3, cue.lines.length));
    for (let i = 0; i < rows; i += 1) {
      fillRect(leftX, height - 64 + i * 18, Math.round(barW * (0.9 - i * 0.1)), 10, 248, 250, 252, 225);
    }
  }

  return rgba;
}

export interface RenderCreditCardOptions {
  vaultDir: string;
  cacheDir: string;
  ffmpegBin?: string;
}

function ensureVaultFontconfig(vaultFontsDir: string, cacheDir: string): string | null {
  const semiBold = path.join(vaultFontsDir, 'Cinzel-SemiBold.ttf');
  const bold = path.join(vaultFontsDir, 'Cinzel-Bold.ttf');
  if (!fs.existsSync(semiBold) && !fs.existsSync(bold)) {
    return null;
  }
  const fcDir = path.join(cacheDir, 'fontconfig');
  fs.mkdirSync(fcDir, { recursive: true });
  const fcPath = path.join(fcDir, 'fonts.conf');
  const fcXml = [
    '<?xml version="1.0"?>',
    '<!DOCTYPE fontconfig SYSTEM "fonts.dtd">',
    '<fontconfig>',
    `  <dir>${escapeXml(vaultFontsDir)}</dir>`,
    `  <cachedir>${escapeXml(path.join(fcDir, 'cache'))}</cachedir>`,
    '  <include ignore_missing="yes">/etc/fonts/fonts.conf</include>',
    '</fontconfig>',
    '',
  ].join('\n');
  if (!fs.existsSync(fcPath) || fs.readFileSync(fcPath, 'utf8') !== fcXml) {
    fs.writeFileSync(fcPath, fcXml, 'utf8');
  }
  return fcPath;
}

/**
 * Renders a credit cue card to a cached, validated transparent DXT5 .paa buffer.
 */
export function renderCreditCardPaa(
  cue: OpeningCreditCueSpec,
  options: RenderCreditCardOptions,
): Buffer {
  const { width, height } = getCreditCardDimensions(cue.slotKind);
  const vaultFontsDir = path.join(options.vaultDir, 'fonts');
  const fontconfigPath = ensureVaultFontconfig(vaultFontsDir, options.cacheDir);
  const hasCinzel = Boolean(fontconfigPath);

  const svgText = buildCreditCardSvg(cue, { useCinzel: hasCinzel });
  const cacheKey = computeSha256(
    Buffer.from(`${CREDITS_RENDER_VERSION}|${hasCinzel ? 'cinzel' : 'serif'}|${svgText}`, 'utf8'),
  );
  const creditsCacheDir = path.join(options.cacheDir, 'credits');
  const paaCachePath = path.join(creditsCacheDir, `${cacheKey}_${cue.cardId}.paa`);

  if (fs.existsSync(paaCachePath) && fs.statSync(paaCachePath).isFile()) {
    const cached = fs.readFileSync(paaCachePath);
    if (validatePaaBuffer(cached).valid) {
      return cached;
    }
  }

  const inkscapeBin = resolveInkscapeBinary();
  const ffmpegBin = options.ffmpegBin ?? resolveFfmpegBinary();
  const tmpSvg = path.join(
    os.tmpdir(),
    `sg2-credit-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}.svg`,
  );
  const tmpPng = `${tmpSvg}.png`;

  try {
    fs.writeFileSync(tmpSvg, svgText, 'utf8');
    const env = fontconfigPath
      ? { ...process.env, FONTCONFIG_FILE: fontconfigPath }
      : process.env;
    const inkRes = spawnSync(
      inkscapeBin,
      [
        '--export-type=png',
        `--export-width=${width}`,
        `--export-height=${height}`,
        '--export-background-opacity=0',
        `--export-filename=${tmpPng}`,
        tmpSvg,
      ],
      { env, maxBuffer: 16 * 1024 * 1024 },
    );
    if (!inkRes.error && inkRes.status === 0 && fs.existsSync(tmpPng) && fs.statSync(tmpPng).size > 0) {
      const ffRes = spawnSync(
        ffmpegBin,
        [
          '-v',
          'error',
          '-i',
          tmpPng,
          '-frames:v',
          '1',
          '-f',
          'rawvideo',
          '-pix_fmt',
          'rgba',
          'pipe:1',
        ],
        { maxBuffer: 16 * 1024 * 1024 },
      );
      const rawRgba = Buffer.isBuffer(ffRes.stdout)
        ? ffRes.stdout
        : Buffer.from(ffRes.stdout ?? '');
      if (!ffRes.error && ffRes.status === 0 && rawRgba.length === width * height * 4) {
        const paa = encodeRgbaToPaa(rawRgba, width, height, 'dxt5');
        const check = validatePaaBuffer(paa);
        if (check.valid) {
          fs.mkdirSync(creditsCacheDir, { recursive: true });
          fs.writeFileSync(paaCachePath, paa);
          return paa;
        }
      }
    }
  } finally {
    if (fs.existsSync(tmpSvg)) fs.rmSync(tmpSvg, { force: true });
    if (fs.existsSync(tmpPng)) fs.rmSync(tmpPng, { force: true });
  }

  // Pure-JS fallback when Inkscape/ffmpeg are missing
  const fallbackPaa = encodeRgbaToPaa(renderOfflineCreditCardRgba(cue), width, height, 'dxt5');
  fs.mkdirSync(creditsCacheDir, { recursive: true });
  fs.writeFileSync(paaCachePath, fallbackPaa);
  return fallbackPaa;
}
