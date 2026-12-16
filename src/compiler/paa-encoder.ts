/**
 * Pure TypeScript Bohemia Interactive .paa Texture Encoder & Validator
 * with MiniLZO (LZO1X-1) mipmap compression and DXT1 / DXT5 block encoding.
 * Zero binary assets stored in src/; generated deterministically into build/.
 */

const LZO_MAX_DIST = 49151; // 0xBFFF
const M2_MAX_DIST = 2048;   // 0x0800
const M3_MAX_DIST = 16384;  // 0x4000
const M4_MIN_DIST = 16385;  // 0x4001

function readU32Hash4(buf: Uint8Array, pos: number): number {
  const v =
    (buf[pos] |
      (buf[pos + 1] << 8) |
      (buf[pos + 2] << 16) |
      (buf[pos + 3] << 24)) >>>
    0;
  return (((v * 0x1e35a7bd) >>> 0) >> 18) & 0x3fff;
}

function emitInitialLiterals(out: number[], src: Uint8Array, start: number, len: number): void {
  if (len <= 0) return;
  if (len <= 238) {
    out.push(17 + len);
  } else {
    // 0-prefixed literal run >= 19 bytes (initial position accepts t < 16)
    out.push(0);
    let rem = len - 18;
    while (rem > 255) {
      out.push(0);
      rem -= 255;
    }
    out.push(rem);
  }
  for (let i = 0; i < len; i += 1) {
    out.push(src[start + i]);
  }
}

function emitPostMatchLiterals(
  out: number[],
  src: Uint8Array,
  start: number,
  len: number,
  lastLitPatchIdx: number,
): void {
  if (len <= 0) return;
  if (len <= 3) {
    out[lastLitPatchIdx] |= len & 3;
    for (let i = 0; i < len; i += 1) {
      out.push(src[start + i]);
    }
    return;
  }
  if (len <= 18) {
    out.push(len - 3);
  } else {
    out.push(0);
    let rem = len - 18;
    while (rem > 255) {
      out.push(0);
      rem -= 255;
    }
    out.push(rem);
  }
  for (let i = 0; i < len; i += 1) {
    out.push(src[start + i]);
  }
}

function emitMatch(out: number[], dist: number, len: number): number {
  if (dist <= M2_MAX_DIST && len >= 3 && len <= 8) {
    const d = dist - 1;
    const patchIdx = out.length;
    out.push(((len - 1) << 5) | ((d & 7) << 2));
    out.push((d >> 3) & 0xff);
    return patchIdx;
  }
  if (dist <= M3_MAX_DIST) {
    const d = dist - 1;
    const remLen = len - 2;
    if (remLen <= 31) {
      out.push(32 | remLen);
    } else {
      out.push(32);
      let r = remLen - 31;
      while (r > 255) {
        out.push(0);
        r -= 255;
      }
      out.push(r);
    }
    const patchIdx = out.length;
    out.push((d & 63) << 2);
    out.push((d >> 6) & 0xff);
    return patchIdx;
  }
  const d = dist - M3_MAX_DIST;
  const t8 = (d >> 14) & 1;
  const off = d & 0x3fff;
  const remLen = len - 2;
  if (remLen <= 7) {
    out.push(16 | (t8 << 3) | remLen);
  } else {
    out.push(16 | (t8 << 3));
    let r = remLen - 7;
    while (r > 255) {
      out.push(0);
      r -= 255;
    }
    out.push(r);
  }
  const patchIdx = out.length;
  out.push((off & 63) << 2);
  out.push((off >> 6) & 0xff);
  return patchIdx;
}

/**
 * Compresses an arbitrary byte buffer into a standard LZO1X-1 stream with EOF marker 0x11 0x00 0x00.
 */
export function lzo1xCompress(src: Uint8Array): Buffer {
  const n = src.length;
  if (n === 0) {
    return Buffer.from([0x11, 0x00, 0x00]);
  }

  const out: number[] = [];
  const dict = new Int32Array(16384);
  dict.fill(-1);

  let pos = 0;
  let litStart = 0;
  let hasEmittedMatch = false;
  let lastLitPatchIdx = -1;

  while (pos + 4 <= n) {
    const h = readU32Hash4(src, pos);
    const cand = dict[h];
    dict[h] = pos;

    const dist = cand >= 0 ? pos - cand : -1;
    if (
      cand >= 0 &&
      dist >= 1 &&
      dist <= LZO_MAX_DIST &&
      src[cand] === src[pos] &&
      src[cand + 1] === src[pos + 1] &&
      src[cand + 2] === src[pos + 2] &&
      (dist <= M3_MAX_DIST || src[cand + 3] === src[pos + 3])
    ) {
      let matchLen = 3;
      while (pos + matchLen < n && src[cand + matchLen] === src[pos + matchLen]) {
        matchLen += 1;
      }

      if (matchLen >= 4 || dist <= M3_MAX_DIST) {
        const litLen = pos - litStart;
        if (!hasEmittedMatch) {
          if (litLen === 0) {
            // Cannot start stream with zero literals; advance one literal byte
            pos += 1;
            continue;
          }
          emitInitialLiterals(out, src, litStart, litLen);
          hasEmittedMatch = true;
        } else {
          emitPostMatchLiterals(out, src, litStart, litLen, lastLitPatchIdx);
        }

        lastLitPatchIdx = emitMatch(out, dist, matchLen);
        pos += matchLen;
        litStart = pos;
        continue;
      }
    }

    pos += 1;
  }

  const tailLen = n - litStart;
  if (!hasEmittedMatch) {
    emitInitialLiterals(out, src, litStart, tailLen);
  } else {
    emitPostMatchLiterals(out, src, litStart, tailLen, lastLitPatchIdx);
  }

  // Standard LZO1X EOF marker
  out.push(0x11, 0x00, 0x00);
  return Buffer.from(out);
}

/**
 * Decompresses a standard LZO1X-1 stream (terminated by 0x11 0x00 0x00).
 */
export function lzo1xDecompress(src: Uint8Array, expectedSize?: number): Buffer {
  const out: number[] = [];
  let ip = 0;
  let t = src[ip];

  if (t > 17) {
    ip += 1;
    const len = t - 17;
    for (let i = 0; i < len; i += 1) {
      out.push(src[ip++]);
    }
    t = src[ip++];
  } else {
    ip += 1;
    if (t < 16) {
      let len = t;
      if (len === 0) {
        while (src[ip] === 0) {
          len += 255;
          ip += 1;
        }
        len += 15 + src[ip++];
      }
      for (let i = 0; i < len + 3; i += 1) {
        out.push(src[ip++]);
      }
      t = src[ip++];
      if (t < 16) {
        const m = out.length - 0x801 - (t >> 2) - (src[ip++] << 2);
        for (let i = 0; i < 3; i += 1) {
          out.push(out[m + i]);
        }
        const lit = src[ip - 2] & 3;
        if (lit > 0) {
          for (let i = 0; i < lit; i += 1) {
            out.push(src[ip++]);
          }
          t = src[ip++];
        } else {
          t = -1;
        }
      }
    }
  }

  while (ip <= src.length) {
    if (t === -1) {
      t = src[ip++];
      if (t < 16) {
        let len = t;
        if (len === 0) {
          while (src[ip] === 0) {
            len += 255;
            ip += 1;
          }
          len += 15 + src[ip++];
        }
        for (let i = 0; i < len + 3; i += 1) {
          out.push(src[ip++]);
        }
        t = src[ip++];
        if (t < 16) {
          const m = out.length - 0x801 - (t >> 2) - (src[ip++] << 2);
          for (let i = 0; i < 3; i += 1) {
            out.push(out[m + i]);
          }
          const lit = src[ip - 2] & 3;
          if (lit > 0) {
            for (let i = 0; i < lit; i += 1) {
              out.push(src[ip++]);
            }
            t = src[ip++];
          } else {
            t = -1;
          }
          continue;
        }
      }
    }

    let lit = 0;
    let mPos = 0;
    let mLen = 0;

    if (t >= 64) {
      lit = t & 3;
      mPos = out.length - 1 - ((t >> 2) & 7) - (src[ip++] << 3);
      mLen = (t >> 5) + 1;
    } else if (t >= 32) {
      mLen = t & 31;
      if (mLen === 0) {
        while (src[ip] === 0) {
          mLen += 255;
          ip += 1;
        }
        mLen += 31 + src[ip++];
      }
      mLen += 2;
      lit = src[ip] & 3;
      mPos = out.length - 1 - (src[ip] >> 2) - (src[ip + 1] << 6);
      ip += 2;
    } else if (t >= 16) {
      mPos = out.length - ((t & 8) << 11);
      mLen = t & 7;
      if (mLen === 0) {
        while (src[ip] === 0) {
          mLen += 255;
          ip += 1;
        }
        mLen += 7 + src[ip++];
      }
      mLen += 2;
      lit = src[ip] & 3;
      const off = (src[ip] >> 2) + (src[ip + 1] << 6);
      ip += 2;
      if (mPos === out.length && off === 0) {
        break;
      }
      mPos -= off + 0x4000;
    } else {
      lit = t & 3;
      mPos = out.length - 1 - (t >> 2) - (src[ip++] << 2);
      mLen = 2;
    }

    for (let i = 0; i < mLen; i += 1) {
      out.push(out[mPos + i]);
    }
    if (lit > 0) {
      for (let i = 0; i < lit; i += 1) {
        out.push(src[ip++]);
      }
      t = src[ip++];
    } else {
      t = -1;
    }
  }

  const result = Buffer.from(out);
  if (expectedSize !== undefined && result.length !== expectedSize) {
    throw new Error(`LZO1X size mismatch: expected ${expectedSize}, got ${result.length}`);
  }
  return result;
}

function isPowerOfTwo(v: number): boolean {
  return Number.isInteger(v) && v >= 4 && (v & (v - 1)) === 0;
}

function rgb888To565(r: number, g: number, b: number): number {
  const r5 = (r * 31 + 127) >> 8;
  const g6 = (g * 63 + 127) >> 8;
  const b5 = (b * 31 + 127) >> 8;
  return (r5 << 11) | (g6 << 5) | b5;
}

function unpack565(c: number): [number, number, number] {
  const r5 = (c >> 11) & 31;
  const g6 = (c >> 5) & 63;
  const b5 = c & 31;
  return [(r5 << 3) | (r5 >> 2), (g6 << 2) | (g6 >> 4), (b5 << 3) | (b5 >> 2)];
}

function encodeDxt1ColorBlock(
  rgba: Uint8Array,
  imgW: number,
  bx: number,
  by: number,
  out: Buffer,
  outOffset: number,
): void {
  let minR = 255;
  let minG = 255;
  let minB = 255;
  let maxR = 0;
  let maxG = 0;
  let maxB = 0;

  const pxR = new Uint8Array(16);
  const pxG = new Uint8Array(16);
  const pxB = new Uint8Array(16);

  for (let py = 0; py < 4; py += 1) {
    for (let px = 0; px < 4; px += 1) {
      const idx = ((by + py) * imgW + (bx + px)) * 4;
      const r = rgba[idx];
      const g = rgba[idx + 1];
      const b = rgba[idx + 2];
      const p = py * 4 + px;
      pxR[p] = r;
      pxG[p] = g;
      pxB[p] = b;
      if (r < minR) minR = r;
      if (g < minG) minG = g;
      if (b < minB) minB = b;
      if (r > maxR) maxR = r;
      if (g > maxG) maxG = g;
      if (b > maxB) maxB = b;
    }
  }

  let c0 = rgb888To565(maxR, maxG, maxB);
  let c1 = rgb888To565(minR, minG, minB);

  // Force 4-color opaque DXT1 block mode (c0 > c1)
  if (c0 === c1) {
    const exactCode = c0 > 0 ? 0 : 1;
    if (c0 === 0) {
      c0 = 1;
      c1 = 0;
    } else {
      c1 = c0 - 1;
    }
    out.writeUInt16LE(c0, outOffset);
    out.writeUInt16LE(c1, outOffset + 2);
    const packed = exactCode === 0 ? 0x00000000 : 0x55555555;
    out.writeUInt32LE(packed >>> 0, outOffset + 4);
    return;
  }

  if (c0 < c1) {
    const tmp = c0;
    c0 = c1;
    c1 = tmp;
  }

  const [r0, g0, b0] = unpack565(c0);
  const [r1, g1, b1] = unpack565(c1);
  const palR = [r0, r1, (2 * r0 + r1) / 3, (r0 + 2 * r1) / 3];
  const palG = [g0, g1, (2 * g0 + g1) / 3, (g0 + 2 * g1) / 3];
  const palB = [b0, b1, (2 * b0 + b1) / 3, (b0 + 2 * b1) / 3];

  let indices = 0;
  for (let p = 0; p < 16; p += 1) {
    let bestIdx = 0;
    let bestErr = Number.MAX_SAFE_INTEGER;
    const r = pxR[p];
    const g = pxG[p];
    const b = pxB[p];
    for (let k = 0; k < 4; k += 1) {
      const dr = r - palR[k];
      const dg = g - palG[k];
      const db = b - palB[k];
      const err = dr * dr + dg * dg + db * db;
      if (err < bestErr) {
        bestErr = err;
        bestIdx = k;
      }
    }
    indices |= bestIdx << (p * 2);
  }

  out.writeUInt16LE(c0, outOffset);
  out.writeUInt16LE(c1, outOffset + 2);
  out.writeUInt32LE(indices >>> 0, outOffset + 4);
}

function encodeDxt5AlphaBlock(
  rgba: Uint8Array,
  imgW: number,
  bx: number,
  by: number,
  out: Buffer,
  outOffset: number,
): void {
  let minA = 255;
  let maxA = 0;
  const pxA = new Uint8Array(16);

  for (let py = 0; py < 4; py += 1) {
    for (let px = 0; px < 4; px += 1) {
      const idx = ((by + py) * imgW + (bx + px)) * 4;
      const a = rgba[idx + 3];
      pxA[py * 4 + px] = a;
      if (a < minA) minA = a;
      if (a > maxA) maxA = a;
    }
  }

  if (maxA === minA) {
    out[outOffset] = maxA;
    out[outOffset + 1] = minA;
    out.fill(0, outOffset + 2, outOffset + 8);
    return;
  }

  const a0 = maxA;
  const a1 = minA;
  out[outOffset] = a0;
  out[outOffset + 1] = a1;

  const palA = [
    a0,
    a1,
    (6 * a0 + 1 * a1) / 7,
    (5 * a0 + 2 * a1) / 7,
    (4 * a0 + 3 * a1) / 7,
    (3 * a0 + 4 * a1) / 7,
    (2 * a0 + 5 * a1) / 7,
    (1 * a0 + 6 * a1) / 7,
  ];

  let bits = 0n;
  for (let p = 0; p < 16; p += 1) {
    const a = pxA[p];
    let bestCode = 0;
    let bestErr = 256;
    for (let k = 0; k < 8; k += 1) {
      const err = Math.abs(a - palA[k]);
      if (err < bestErr) {
        bestErr = err;
        bestCode = k;
      }
    }
    bits |= BigInt(bestCode) << BigInt(p * 3);
  }

  for (let i = 0; i < 6; i += 1) {
    out[outOffset + 2 + i] = Number((bits >> BigInt(i * 8)) & 0xffn);
  }
}

function encodeMipBlocks(
  rgba: Uint8Array,
  width: number,
  height: number,
  format: 'dxt1' | 'dxt5',
): Buffer {
  const bytesPerBlock = format === 'dxt5' ? 16 : 8;
  const blocksX = width >> 2;
  const blocksY = height >> 2;
  const raw = Buffer.alloc(blocksX * blocksY * bytesPerBlock);
  let outOffset = 0;

  for (let by = 0; by < height; by += 4) {
    for (let bx = 0; bx < width; bx += 4) {
      if (format === 'dxt5') {
        encodeDxt5AlphaBlock(rgba, width, bx, by, raw, outOffset);
        encodeDxt1ColorBlock(rgba, width, bx, by, raw, outOffset + 8);
      } else {
        encodeDxt1ColorBlock(rgba, width, bx, by, raw, outOffset);
      }
      outOffset += bytesPerBlock;
    }
  }
  return raw;
}

function downsampleBox2x2(
  src: Uint8Array,
  srcW: number,
  srcH: number,
): { rgba: Uint8Array; width: number; height: number } {
  const dstW = srcW >> 1;
  const dstH = srcH >> 1;
  const dst = new Uint8Array(dstW * dstH * 4);

  for (let y = 0; y < dstH; y += 1) {
    for (let x = 0; x < dstW; x += 1) {
      const i00 = ((y * 2) * srcW + x * 2) * 4;
      const i10 = i00 + 4;
      const i01 = i00 + srcW * 4;
      const i11 = i01 + 4;
      const outIdx = (y * dstW + x) * 4;
      for (let c = 0; c < 4; c += 1) {
        dst[outIdx + c] = (src[i00 + c] + src[i10 + c] + src[i01 + c] + src[i11 + c] + 2) >> 2;
      }
    }
  }
  return { rgba: dst, width: dstW, height: dstH };
}

function computeAverageColorTag(rgba: Uint8Array): [number, number, number, number] {
  const pxCount = rgba.length / 4;
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let sumA = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    sumR += rgba[i];
    sumG += rgba[i + 1];
    sumB += rgba[i + 2];
    sumA += rgba[i + 3];
  }
  return [
    Math.round(sumB / pxCount) & 0xff,
    Math.round(sumG / pxCount) & 0xff,
    Math.round(sumR / pxCount) & 0xff,
    Math.round(sumA / pxCount) & 0xff,
  ];
}

/**
 * Encodes raw RGBA pixels (power-of-two width & height >= 4) into a Bohemia .paa texture.
 */
export function encodeRgbaToPaa(
  rgba: Uint8Array,
  width: number,
  height: number,
  format: 'dxt1' | 'dxt5' = 'dxt1',
): Buffer {
  if (!isPowerOfTwo(width) || !isPowerOfTwo(height)) {
    throw new Error(`PAA dimensions must be power-of-two >= 4 (got ${width}x${height})`);
  }
  if (rgba.length !== width * height * 4) {
    throw new Error(`Expected ${width * height * 4} RGBA bytes, got ${rgba.length}`);
  }

  const mips: Array<{ wField: number; width: number; height: number; payload: Buffer }> = [];
  let curRgba = rgba;
  let curW = width;
  let curH = height;

  while (curW >= 4 && curH >= 4 && mips.length < 16) {
    const rawBlocks = encodeMipBlocks(curRgba, curW, curH, format);
    let wField = curW;
    let payload = rawBlocks;

    if (curW >= 256 || rawBlocks.length >= 16384) {
      const compressed = lzo1xCompress(rawBlocks);
      if (compressed.length < rawBlocks.length) {
        wField = curW | 0x8000;
        payload = compressed;
      }
    }

    mips.push({ wField, width: curW, height: curH, payload });

    if (curW === 4 || curH === 4) break;
    const next = downsampleBox2x2(curRgba, curW, curH);
    curRgba = next.rgba;
    curW = next.width;
    curH = next.height;
  }

  const magic = format === 'dxt5' ? 0xff05 : 0xff01;
  const avgColor = computeAverageColorTag(rgba);

  const tagParts: Buffer[] = [];
  const pushTag = (name: string, payload: Buffer): void => {
    const hdr = Buffer.alloc(12);
    hdr.write('GGAT', 0, 'latin1');
    hdr.write(name, 4, 'latin1');
    hdr.writeUInt32LE(payload.length, 8);
    tagParts.push(hdr, payload);
  };

  pushTag('CGVA', Buffer.from(avgColor));
  pushTag('CXAM', Buffer.from([0xff, 0xff, 0xff, 0xff]));
  if (format === 'dxt5') {
    const galf = Buffer.alloc(4);
    galf.writeUInt32LE(2, 0);
    pushTag('GALF', galf);
  }
  const sffoPayload = Buffer.alloc(64);
  pushTag('SFFO', sffoPayload);

  const tagsLen = tagParts.reduce((acc, b) => acc + b.length, 0);
  const firstMipOffset = 2 + tagsLen + 2; // magic + tags + uint16 paletteCount

  let runningOffset = firstMipOffset;
  mips.forEach((mip, idx) => {
    sffoPayload.writeUInt32LE(runningOffset, idx * 4);
    runningOffset += 7 + mip.payload.length;
  });

  const magicBuf = Buffer.alloc(2);
  magicBuf.writeUInt16LE(magic, 0);

  const paletteBuf = Buffer.alloc(2);
  paletteBuf.writeUInt16LE(0, 0);

  const mipBuffers: Buffer[] = [];
  for (const mip of mips) {
    const mipHdr = Buffer.alloc(7);
    mipHdr.writeUInt16LE(mip.wField, 0);
    mipHdr.writeUInt16LE(mip.height, 2);
    const sz = mip.payload.length;
    mipHdr[4] = sz & 0xff;
    mipHdr[5] = (sz >> 8) & 0xff;
    mipHdr[6] = (sz >> 16) & 0xff;
    mipBuffers.push(mipHdr, mip.payload);
  }

  const eofBuf = Buffer.alloc(6, 0);
  return Buffer.concat([magicBuf, ...tagParts, paletteBuf, ...mipBuffers, eofBuf]);
}

export interface ValidatePaaResult {
  valid: boolean;
  errors: string[];
  format?: 'dxt1' | 'dxt5';
  width?: number;
  height?: number;
  mipCount?: number;
}

/**
 * Validates .paa structure, GGATSFFO mip offsets, LZO1X decompression, and DXT byte counts.
 */
export function validatePaaBuffer(buf: Buffer): ValidatePaaResult {
  const errors: string[] = [];
  if (buf.length < 24) {
    return { valid: false, errors: ['PAA buffer shorter than 24 bytes'] };
  }

  const magic = buf.readUInt16LE(0);
  let format: 'dxt1' | 'dxt5' | undefined;
  if (magic === 0xff01) format = 'dxt1';
  else if (magic === 0xff05) format = 'dxt5';
  else errors.push(`Unsupported PAA magic 0x${magic.toString(16)}`);

  let pos = 2;
  let sffoOffsets: number[] = [];

  while (pos + 12 <= buf.length && buf.toString('latin1', pos, pos + 4) === 'GGAT') {
    const tagName = buf.toString('latin1', pos + 4, pos + 8);
    const tagLen = buf.readUInt32LE(pos + 8);
    const payloadStart = pos + 12;
    const payloadEnd = payloadStart + tagLen;
    if (payloadEnd > buf.length) {
      errors.push(`Tag ${tagName} extends past EOF`);
      return { valid: false, errors };
    }
    if (tagName === 'SFFO' && tagLen === 64) {
      sffoOffsets = [];
      for (let i = 0; i < 16; i += 1) {
        sffoOffsets.push(buf.readUInt32LE(payloadStart + i * 4));
      }
    }
    pos = payloadEnd;
  }

  if (pos + 2 > buf.length) {
    errors.push('Missing palette count header');
    return { valid: false, errors };
  }
  const paletteCount = buf.readUInt16LE(pos);
  pos += 2 + paletteCount * 3;

  let mipCount = 0;
  let topWidth: number | undefined;
  let topHeight: number | undefined;

  while (pos + 4 <= buf.length) {
    const wRaw = buf.readUInt16LE(pos);
    const h = buf.readUInt16LE(pos + 2);
    if (wRaw === 0 && h === 0) {
      if (pos + 6 !== buf.length) {
        errors.push(`Unexpected trailing bytes after mipmap terminator (at ${pos} of ${buf.length})`);
      }
      break;
    }
    if (pos + 7 > buf.length) {
      errors.push('Truncated mipmap header');
      break;
    }
    const mipStartOffset = pos;
    const payloadSize = buf[pos + 4] | (buf[pos + 5] << 8) | (buf[pos + 6] << 16);
    pos += 7;
    if (pos + payloadSize > buf.length) {
      errors.push(`Mipmap ${mipCount} payload extends past EOF`);
      break;
    }
    const compressed = (wRaw & 0x8000) !== 0;
    const mipW = wRaw & 0x7fff;
    if (mipCount === 0) {
      topWidth = mipW;
      topHeight = h;
    }
    if (sffoOffsets.length > mipCount && sffoOffsets[mipCount] !== mipStartOffset) {
      errors.push(
        `GGATSFFO[${mipCount}] offset mismatch: expected ${mipStartOffset}, got ${sffoOffsets[mipCount]}`,
      );
    }

    if (format) {
      const expectedBytes = format === 'dxt5' ? mipW * h : (mipW * h) >> 1;
      const payload = buf.subarray(pos, pos + payloadSize);
      if (compressed) {
        try {
          lzo1xDecompress(payload, expectedBytes);
        } catch (err) {
          errors.push(
            `Mipmap ${mipCount} LZO1X decompression failed: ${err instanceof Error ? err.message : String(err)}`,
          );
        }
      } else if (payload.length !== expectedBytes) {
        errors.push(
          `Mipmap ${mipCount} uncompressed byte mismatch: expected ${expectedBytes}, got ${payload.length}`,
        );
      }
    }

    pos += payloadSize;
    mipCount += 1;
  }

  if (mipCount === 0) {
    errors.push('No mipmaps found');
  }

  return {
    valid: errors.length === 0,
    errors,
    format,
    width: topWidth,
    height: topHeight,
    mipCount,
  };
}

// Minimal 5x7 crisp bitmap font for geometric procedural SG-2 banners & icons
const FONT_5X7: Record<string, string[]> = {
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  A: ['00100', '01010', '10001', '10001', '11111', '10001', '10001'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  G: ['01111', '10000', '10000', '10111', '10001', '10001', '01110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
};

function setPixel(
  buf: Uint8Array,
  w: number,
  h: number,
  x: number,
  y: number,
  r: number,
  g: number,
  b: number,
  a: number,
): void {
  if (x < 0 || y < 0 || x >= w || y >= h) return;
  const idx = (y * w + x) * 4;
  buf[idx] = r;
  buf[idx + 1] = g;
  buf[idx + 2] = b;
  buf[idx + 3] = a;
}

function fillRect(
  buf: Uint8Array,
  w: number,
  h: number,
  x0: number,
  y0: number,
  rw: number,
  rh: number,
  r: number,
  g: number,
  b: number,
  a: number,
): void {
  for (let y = y0; y < y0 + rh; y += 1) {
    for (let x = x0; x < x0 + rw; x += 1) {
      setPixel(buf, w, h, x, y, r, g, b, a);
    }
  }
}

/**
 * Generates transparent-alpha RGBA for the top-center STARGATE SG-2 title emblem (512x128).
 */
export function renderSg2BannerLogoRgba(width = 512, height = 128, hover = false): Buffer {
  const buf = new Uint8Array(width * height * 4);
  const label = 'STARGATE SG-2';
  const scaleX = Math.max(2, Math.floor((width * 0.86) / (label.length * 6 - 1)));
  const scaleY = Math.max(2, Math.floor((height * 0.42) / 7));
  const totalTextW = (label.length * 6 - 1) * scaleX;
  const startX = Math.floor((width - totalTextW) / 2);
  const startY = Math.floor(height * 0.22);

  const fg = hover ? [125, 224, 255, 255] : [230, 238, 245, 245];
  const accent = hover ? [255, 195, 72, 255] : [214, 152, 48, 240];

  // Drop shadow + foreground letters
  for (let ci = 0; ci < label.length; ci += 1) {
    const ch = label[ci];
    const glyph = FONT_5X7[ch] ?? FONT_5X7[' '];
    const gx = startX + ci * 6 * scaleX;
    const isSg2 = ci >= 9;
    const col = isSg2 ? accent : fg;

    for (let row = 0; row < 7; row += 1) {
      for (let colBit = 0; colBit < 5; colBit += 1) {
        if (glyph[row][colBit] !== '1') continue;
        fillRect(
          buf,
          width,
          height,
          gx + colBit * scaleX + 2,
          startY + row * scaleY + 2,
          scaleX,
          scaleY,
          4,
          10,
          16,
          210,
        );
        fillRect(
          buf,
          width,
          height,
          gx + colBit * scaleX,
          startY + row * scaleY,
          scaleX,
          scaleY,
          col[0],
          col[1],
          col[2],
          col[3],
        );
      }
    }
  }

  // Lower chevron underline rule
  const barY = Math.floor(height * 0.77);
  const barW = Math.floor(width * 0.56);
  const barX = Math.floor((width - barW) / 2);
  fillRect(buf, width, height, barX, barY, barW, 3, accent[0], accent[1], accent[2], 225);

  return Buffer.from(buf);
}

/**
 * Generates transparent-alpha 64x64 Stargate ring emblem with amber chevron and SG2 core.
 */
export function renderSg2SmallIconRgba(size = 64): Buffer {
  const buf = new Uint8Array(size * size * 4);
  const cx = (size - 1) / 2;
  const cy = (size - 1) / 2;
  const outerR = size * 0.44;
  const innerR = size * 0.31;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);
      if (dist <= outerR && dist >= innerR) {
        const isTopChevron = y < size * 0.25 && Math.abs(dx) < size * 0.14;
        if (isTopChevron) {
          setPixel(buf, size, size, x, y, 240, 152, 42, 255);
        } else {
          setPixel(buf, size, size, x, y, 168, 204, 224, 245);
        }
      } else if (dist < innerR) {
        setPixel(buf, size, size, x, y, 10, 28, 44, 215);
      }
    }
  }
  return Buffer.from(buf);
}

/**
 * Generates a deterministic obsidian-and-amber fallback RGBA buffer for offline/no-vault builds.
 */
export function renderOfflineSplashRgba(width: number, height: number): Buffer {
  const buf = new Uint8Array(width * height * 4);
  const cx = width / 2;
  const cy = height / 2;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const dx = Math.abs(x - cx) / cx;
      const dy = Math.abs(y - cy) / cy;
      const glow = Math.max(0, 1 - Math.hypot(dx, dy));
      const idx = (y * width + x) * 4;
      buf[idx] = Math.round(8 + glow * 26);
      buf[idx + 1] = Math.round(14 + glow * 34);
      buf[idx + 2] = Math.round(22 + glow * 44);
      buf[idx + 3] = 255;
    }
  }
  return Buffer.from(buf);
}
