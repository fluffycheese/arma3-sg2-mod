/**
 * Reads exact terrain elevation grids from Arma 3 OPRW v25 .wrp files inside PBOs.
 * Used at build time to stamp real ASL heights and atlOffsets onto generated mission.sqm files.
 */

import fs from 'node:fs';
import path from 'node:path';

const DEFAULT_WORKSHOP_DIR = '/mnt/data/games/steamapps/workshop/content/107410';
const GREAT_DUNES_WORKSHOP_ID = '2649072767';
const GREAT_DUNES_PBO_REL = path.join('addons', 'jsp_dunes.pbo');

const heightmapCache = new Map();

/**
 * Resolves the local Great Dunes (jsp_dunes.pbo) path if Steam Workshop is installed.
 */
export function resolveGreatDunesPboPath() {
  const roots = [];
  if (process.env.ARMA_WORKSHOP_DIR) {
    roots.push(process.env.ARMA_WORKSHOP_DIR);
  }
  roots.push(DEFAULT_WORKSHOP_DIR);

  for (const root of roots) {
    const candidate = path.join(root, GREAT_DUNES_WORKSHOP_ID, GREAT_DUNES_PBO_REL);
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

/**
 * Pure-JS LZO1X decompressor matching Bohemia Interactive OPRW v25 streams.
 */
function lzo1xDecompress(src, startOff, expectedLen) {
  const out = Buffer.allocUnsafe(expectedLen);
  let ip = startOff;
  let op = 0;
  let t = 0;
  let gt = false;

  if (src[ip] > 17) {
    t = src[ip++] - 17;
    if (t < 4) {
      while (t-- > 0) out[op++] = src[ip++];
      t = src[ip++];
      gt = true;
    } else {
      while (t-- > 0) out[op++] = src[ip++];
      t = src[ip++];
      if (t >= 16) {
        gt = true;
      } else {
        let mPos = op - 1 - 0x0800 - (t >> 2) - (src[ip++] << 2);
        out[op++] = out[mPos++];
        out[op++] = out[mPos++];
        out[op++] = out[mPos++];
        t = src[ip - 2] & 3;
        while (t-- > 0) out[op++] = src[ip++];
        t = src[ip++];
        gt = true;
      }
    }
  }

  outer: while (true) {
    if (!gt) {
      t = src[ip++];
      if (t < 16) {
        if (t === 0) {
          while (src[ip] === 0) {
            t += 255;
            ip += 1;
          }
          t += 15 + src[ip++];
        }
        t += 3;
        while (t-- > 0) out[op++] = src[ip++];
        t = src[ip++];
        if (t < 16) {
          let mPos = op - (1 + 0x0800) - (t >> 2) - (src[ip++] << 2);
          out[op++] = out[mPos++];
          out[op++] = out[mPos++];
          out[op++] = out[mPos++];
          t = src[ip - 2] & 3;
          if (t === 0) continue;
          while (t-- > 0) out[op++] = src[ip++];
          t = src[ip++];
        }
      }
    }
    gt = false;

    while (true) {
      let mPos;
      let mLen;
      if (t >= 64) {
        mPos = op - 1 - ((t >> 2) & 7) - (src[ip++] << 3);
        mLen = (t >> 5) - 1 + 2;
      } else if (t >= 32) {
        t &= 31;
        if (t === 0) {
          while (src[ip] === 0) {
            t += 255;
            ip += 1;
          }
          t += 31 + src[ip++];
        }
        mPos = op - 1 - ((src[ip] >> 2) + (src[ip + 1] << 6));
        ip += 2;
        mLen = t + 2;
      } else if (t >= 16) {
        mPos = op - ((t & 8) << 11);
        t &= 7;
        if (t === 0) {
          while (src[ip] === 0) {
            t += 255;
            ip += 1;
          }
          t += 7 + src[ip++];
        }
        mPos -= (src[ip] >> 2) + (src[ip + 1] << 6);
        ip += 2;
        if (mPos === op) break outer;
        mPos -= 0x4000;
        mLen = t + 2;
      } else {
        mPos = op - 1 - (t >> 2) - (src[ip++] << 2);
        out[op++] = out[mPos++];
        out[op++] = out[mPos++];
        t = src[ip - 2] & 3;
        if (t === 0) break;
        while (t-- > 0) out[op++] = src[ip++];
        t = src[ip++];
        continue;
      }

      while (mLen-- > 0) out[op++] = out[mPos++];

      t = src[ip - 2] & 3;
      if (t === 0) break;
      while (t-- > 0) out[op++] = src[ip++];
      t = src[ip++];
    }
  }

  return { out, endOff: ip, written: op };
}

function skipPacket(buf, offset) {
  const mask = buf.readUInt16LE(offset);
  let cur = offset + 2;
  for (let i = 0; i < 16; i += 1) {
    if (mask & (1 << i)) {
      cur = skipPacket(buf, cur);
    } else {
      cur += 4;
    }
  }
  return cur;
}

function skipGrid(buf, offset) {
  const present = buf[offset];
  if (present === 0) {
    return offset + 5;
  }
  return skipPacket(buf, offset + 1);
}

function extractWrpFromPbo(pboPath) {
  const buf = fs.readFileSync(pboPath);
  let off = 0;
  const entries = [];

  while (off < buf.length) {
    const end = buf.indexOf(0, off);
    const name = buf.toString('latin1', off, end);
    off = end + 1;
    const method = buf.readUInt32LE(off);
    off += 16; // method, origSize, reserved, timestamp
    const dataSize = buf.readUInt32LE(off);
    off += 4;

    if (name === '' && method === 0x56657273) {
      while (buf[off] !== 0) {
        off = buf.indexOf(0, off) + 1;
        off = buf.indexOf(0, off) + 1;
      }
      off += 1;
      continue;
    }
    if (name === '') {
      break;
    }
    entries.push({ name, dataSize });
  }

  let dataOff = off;
  for (const entry of entries) {
    if (entry.name.toLowerCase().endsWith('.wrp')) {
      return buf.subarray(dataOff, dataOff + entry.dataSize);
    }
    dataOff += entry.dataSize;
  }
  throw new Error(`No .wrp entry found inside PBO: ${pboPath}`);
}

/**
 * Creates a flat fallback heightmap for headless environments without Workshop PBOs.
 */
export function createFlatFallbackHeightmap(baseHeight = 100) {
  return {
    mapX: 1,
    mapY: 1,
    cellSize: 1,
    minElev: baseHeight,
    maxElev: baseHeight,
    getHeight: () => baseHeight,
    getMaxHeightInRect: () => baseHeight,
    getMinHeightInRect: () => baseHeight,
    getSurfacePitchRoll: (_x, _z, yawRad = 0) => [0, yawRad, 0],
  };
}

/**
 * Loads and caches an OPRW v25 heightmap from a terrain PBO.
 */
export function loadWrpHeightmapFromPbo(pboPath) {
  const resolved = path.resolve(pboPath);
  if (heightmapCache.has(resolved)) {
    return heightmapCache.get(resolved);
  }

  const wrp = extractWrpFromPbo(resolved);
  const magic = wrp.toString('ascii', 0, 4);
  const version = wrp.readUInt32LE(4);
  if (magic !== 'OPRW' || version !== 25) {
    throw new Error(`Unsupported WRP format (${magic} v${version}) in ${resolved}`);
  }

  const layerX = wrp.readUInt32LE(12);
  const mapX = wrp.readUInt32LE(20);
  const mapY = wrp.readUInt32LE(24);
  const layerCellSize = wrp.readFloatLE(28);
  const cellSize = (layerX * layerCellSize) / mapX;

  let cur = 32;
  cur = skipGrid(wrp, cur); // Geography
  cur = skipGrid(wrp, cur); // SoundMap
  const nPeaks = wrp.readUInt32LE(cur);
  cur += 4 + nPeaks * 12;
  cur = skipGrid(wrp, cur); // RvmatLayerIndex

  const clutter = lzo1xDecompress(wrp, cur, mapX * mapY);
  const grass = lzo1xDecompress(wrp, clutter.endOff, mapX * mapY);
  const elev = lzo1xDecompress(wrp, grass.endOff, mapX * mapY * 4);
  if (elev.written !== mapX * mapY * 4) {
    throw new Error(`Unexpected elevation byte count ${elev.written} (expected ${mapX * mapY * 4})`);
  }

  const floats = new Float32Array(elev.out.buffer, elev.out.byteOffset, mapX * mapY);
  let minElev = Infinity;
  let maxElev = -Infinity;
  for (let i = 0; i < floats.length; i += 1) {
    const h = floats[i];
    if (h < minElev) minElev = h;
    if (h > maxElev) maxElev = h;
  }

  function getHeight(x, z) {
    const gx = Math.max(0, Math.min(mapX - 1.001, x / cellSize));
    const gz = Math.max(0, Math.min(mapY - 1.001, z / cellSize));
    const x0 = Math.floor(gx);
    const z0 = Math.floor(gz);
    const fx = gx - x0;
    const fz = gz - z0;
    const h00 = floats[z0 * mapX + x0];
    const h10 = floats[z0 * mapX + x0 + 1];
    const h01 = floats[(z0 + 1) * mapX + x0];
    const h11 = floats[(z0 + 1) * mapX + x0 + 1];
    return (h00 * (1 - fx) + h10 * fx) * (1 - fz) + (h01 * (1 - fx) + h11 * fx) * fz;
  }

  function getMaxHeightInRect(cx, cz, halfRadius, step = 5) {
    let maxH = -Infinity;
    for (let dx = -halfRadius; dx <= halfRadius; dx += step) {
      for (let dz = -halfRadius; dz <= halfRadius; dz += step) {
        const h = getHeight(cx + dx, cz + dz);
        if (h > maxH) maxH = h;
      }
    }
    return maxH;
  }

  function getMinHeightInRect(cx, cz, halfRadius, step = 4) {
    let minH = Infinity;
    for (let dx = -halfRadius; dx <= halfRadius; dx += step) {
      for (let dz = -halfRadius; dz <= halfRadius; dz += step) {
        const h = getHeight(cx + dx, cz + dz);
        if (h < minH) minH = h;
      }
    }
    return minH;
  }

  function getSurfacePitchRoll(x, z, yawRad = 0, sampleDist = 2) {
    const sinY = Math.sin(yawRad);
    const cosY = Math.cos(yawRad);
    // Forward vector in SQM (X east, Z north) is [sin(yaw), cos(yaw)]; right vector is [cos(yaw), -sin(yaw)].
    const hFwd = getHeight(x + sinY * sampleDist, z + cosY * sampleDist);
    const hBack = getHeight(x - sinY * sampleDist, z - cosY * sampleDist);
    const hRight = getHeight(x + cosY * sampleDist, z - sinY * sampleDist);
    const hLeft = getHeight(x - cosY * sampleDist, z + sinY * sampleDist);
    const pitchRad = Math.atan2(hFwd - hBack, sampleDist * 2);
    const rollRad = Math.atan2(hLeft - hRight, sampleDist * 2);
    return [Number(pitchRad.toFixed(4)), Number(yawRad.toFixed(4)), Number(rollRad.toFixed(4))];
  }

  const result = {
    mapX,
    mapY,
    cellSize,
    minElev,
    maxElev,
    getHeight,
    getMaxHeightInRect,
    getMinHeightInRect,
    getSurfacePitchRoll,
  };
  heightmapCache.set(resolved, result);
  return result;
}

function buildHeightmapApi(mapX, mapY, cellSize, minElev, maxElev, getHeight, extra = {}) {
  function getMaxHeightInRect(cx, cz, halfRadius, step = 5) {
    let maxH = -Infinity;
    for (let dx = -halfRadius; dx <= halfRadius; dx += step) {
      for (let dz = -halfRadius; dz <= halfRadius; dz += step) {
        const h = getHeight(cx + dx, cz + dz);
        if (h > maxH) maxH = h;
      }
    }
    return maxH;
  }

  function getMinHeightInRect(cx, cz, halfRadius, step = 4) {
    let minH = Infinity;
    for (let dx = -halfRadius; dx <= halfRadius; dx += step) {
      for (let dz = -halfRadius; dz <= halfRadius; dz += step) {
        const h = getHeight(cx + dx, cz + dz);
        if (h < minH) minH = h;
      }
    }
    return minH;
  }

  function getSurfacePitchRoll(x, z, yawRad = 0, sampleDist = 2) {
    const sinY = Math.sin(yawRad);
    const cosY = Math.cos(yawRad);
    const hFwd = getHeight(x + sinY * sampleDist, z + cosY * sampleDist);
    const hBack = getHeight(x - sinY * sampleDist, z - cosY * sampleDist);
    const hRight = getHeight(x + cosY * sampleDist, z - sinY * sampleDist);
    const hLeft = getHeight(x - cosY * sampleDist, z + sinY * sampleDist);
    const pitchRad = Math.atan2(hFwd - hBack, sampleDist * 2);
    const rollRad = Math.atan2(hLeft - hRight, sampleDist * 2);
    return [Number(pitchRad.toFixed(4)), Number(yawRad.toFixed(4)), Number(rollRad.toFixed(4))];
  }

  return {
    mapX,
    mapY,
    cellSize,
    minElev,
    maxElev,
    getHeight,
    getMaxHeightInRect,
    getMinHeightInRect,
    getSurfacePitchRoll,
    ...extra,
  };
}

/**
 * Applies declarative cosine-feathered terrain pads onto a heightmap,
 * matching Arma 3 setTerrainHeight grid quantization.
 */
export function applyTerrainPads(heightmap, pads = []) {
  if (!pads || pads.length === 0 || heightmap.mapX <= 1) {
    return buildHeightmapApi(
      heightmap.mapX,
      heightmap.mapY,
      heightmap.cellSize,
      heightmap.minElev,
      heightmap.maxElev,
      heightmap.getHeight,
      { rawHeightmap: heightmap.rawHeightmap ?? heightmap },
    );
  }

  const raw = heightmap.rawHeightmap ?? heightmap;
  const { mapX, mapY, cellSize } = raw;
  const overrides = new Map();
  let minElev = raw.minElev;
  let maxElev = raw.maxElev;

  for (const pad of pads) {
    const [cx, cz] = pad.center;
    const flatR = pad.flatRadius;
    const blendR = pad.blendRadius;
    const outerR = flatR + blendR;
    const targetAsl = pad.targetAsl;

    const minGx = Math.max(0, Math.floor((cx - outerR) / cellSize));
    const maxGx = Math.min(mapX - 1, Math.ceil((cx + outerR) / cellSize));
    const minGz = Math.max(0, Math.floor((cz - outerR) / cellSize));
    const maxGz = Math.min(mapY - 1, Math.ceil((cz + outerR) / cellSize));

    for (let gz = minGz; gz <= maxGz; gz += 1) {
      for (let gx = minGx; gx <= maxGx; gx += 1) {
        const vx = gx * cellSize;
        const vz = gz * cellSize;
        const d = Math.hypot(vx - cx, vz - cz);
        if (d > outerR) continue;

        const key = `${gx}_${gz}`;
        const curH = overrides.has(key) ? overrides.get(key) : raw.getHeight(vx, vz);
        let newH;
        if (d <= flatR) {
          newH = targetAsl;
        } else {
          const t = (d - flatR) / Math.max(blendR, 0.001);
          const w = 0.5 * (1 + Math.cos(t * Math.PI));
          newH = curH + (targetAsl - curH) * w;
        }
        overrides.set(key, newH);
        if (newH < minElev) minElev = newH;
        if (newH > maxElev) maxElev = newH;
      }
    }
  }

  const sampleGrid = (gx, gz) => {
    const clampedX = Math.max(0, Math.min(mapX - 1, gx));
    const clampedZ = Math.max(0, Math.min(mapY - 1, gz));
    const key = `${clampedX}_${clampedZ}`;
    if (overrides.has(key)) return overrides.get(key);
    return raw.getHeight(clampedX * cellSize, clampedZ * cellSize);
  };

  function getHeight(x, z) {
    const gx = Math.max(0, Math.min(mapX - 1.001, x / cellSize));
    const gz = Math.max(0, Math.min(mapY - 1.001, z / cellSize));
    const x0 = Math.floor(gx);
    const z0 = Math.floor(gz);
    const fx = gx - x0;
    const fz = gz - z0;
    const h00 = sampleGrid(x0, z0);
    const h10 = sampleGrid(x0 + 1, z0);
    const h01 = sampleGrid(x0, z0 + 1);
    const h11 = sampleGrid(x0 + 1, z0 + 1);
    return (h00 * (1 - fx) + h10 * fx) * (1 - fz) + (h01 * (1 - fx) + h11 * fx) * fz;
  }

  return buildHeightmapApi(mapX, mapY, cellSize, minElev, maxElev, getHeight, {
    rawHeightmap: raw,
    appliedPads: pads,
  });
}

/**
 * Validates declarative Terrain Pads against safety constraints:
 * minimum flat/blend radii and maximum vertical delta from raw WRP terrain.
 */
export function validateTerrainPads(rawHeightmap, pads = [], options = {}) {
  const maxDeltaM = options.maxDeltaM ?? 4.0;
  const minBlendM = options.minBlendM ?? 12;
  const minFlatM = options.minFlatM ?? 5;
  const errors = [];

  for (const pad of pads) {
    const label = pad?.id ?? 'unknown_pad';
    if (!Array.isArray(pad.center) || pad.center.length !== 2) {
      errors.push(`${label}: center must be [x, z]`);
      continue;
    }
    if (typeof pad.flatRadius !== 'number' || pad.flatRadius < minFlatM) {
      errors.push(`${label}: flatRadius (${pad.flatRadius}) must be >= ${minFlatM}m`);
    }
    if (typeof pad.blendRadius !== 'number' || pad.blendRadius < minBlendM) {
      errors.push(`${label}: blendRadius (${pad.blendRadius}) must be >= ${minBlendM}m`);
    }
    if (typeof pad.targetAsl !== 'number' || !Number.isFinite(pad.targetAsl)) {
      errors.push(`${label}: targetAsl must be a finite number`);
      continue;
    }
    if (rawHeightmap && rawHeightmap.mapX > 1) {
      const [cx, cz] = pad.center;
      const flatR = pad.flatRadius;
      let maxDelta = 0;
      const step = Math.max(4, rawHeightmap.cellSize);
      for (let dx = -flatR; dx <= flatR; dx += step) {
        for (let dz = -flatR; dz <= flatR; dz += step) {
          if (Math.hypot(dx, dz) > flatR) continue;
          const delta = Math.abs(rawHeightmap.getHeight(cx + dx, cz + dz) - pad.targetAsl);
          if (delta > maxDelta) maxDelta = delta;
        }
      }
      if (maxDelta > maxDeltaM) {
        errors.push(
          `${label}: max terrain delta ${maxDelta.toFixed(2)}m exceeds ${maxDeltaM.toFixed(2)}m cap`,
        );
      }
    }
  }

  return errors;
}
