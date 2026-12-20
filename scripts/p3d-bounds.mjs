/**
 * P3D Bounds Scanner & Committed Registry for arma3-sg2-mod.
 * Parses ODOL (v40-v67 and v68+) and MLOD (P3DM LOD0) headers from installed
 * Steam Workshop and Arma 3 PBOs to record exact boundingCenter.y and footprints
 * in docs/p3d-bounds-cache.json.
 *
 * Usage: node scripts/p3d-bounds.mjs [--out <path>]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_REPO_ROOT = path.resolve(SCRIPT_DIR, '..');
export const DEFAULT_BOUNDS_CACHE_PATH = path.join(DEFAULT_REPO_ROOT, 'docs', 'p3d-bounds-cache.json');
const DEFAULT_WORKSHOP_DIR = '/mnt/data/games/steamapps/workshop/content/107410';
const DEFAULT_ARMA_DIR = '/mnt/data/games/steamapps/common/Arma 3';

export const QUARANTINED_CLASSES = {
  SGA_SGC_OLIVE: {
    reason: 'Broken uniform config spawns units in underwear; use SGA_SG1_Uniform',
  },
  Single_block_nq_wl: {
    reason: 'Single_block_nq.p3d has +35.27m floating centerY; use Naquida_Crate_wl',
  },
  sga_dhd_static: {
    reason: 'scope=1, missing AnimationSources/crystal_access; use sga_dhd_simple',
  },
};

/**
 * Classname -> P3D source lookup hints for all non-infantry static props and vehicles
 * used in abydos_sandbox.jsp_dunes and ep00.VR (plus reusable Episode props).
 */
export const CLASSNAME_TO_MODEL_HINTS = {
  Land_KN7_Abydos_Pyramid: {
    root: 'workshop',
    relDir: '1100647027',
    pboMatch: 'kn7.pbo',
    p3dMatch: 'abydos_pyramid.p3d',
  },
  Land_Laptop_unfolded_F: {
    root: 'arma',
    relDir: 'Addons',
    pboMatch: 'structures_f.pbo',
    p3dMatch: 'laptop_unfolded_f.p3d',
  },
  Land_jbad_Boulder_01: {
    root: 'workshop',
    relDir: '520618345',
    pboMatch: 'jbad_rocks.pbo',
    p3dMatch: 'jbad_boulder_01.p3d',
  },
  Land_jbad_Boulder_01B: {
    root: 'workshop',
    relDir: '520618345',
    pboMatch: 'jbad_rocks.pbo',
    p3dMatch: 'jbad_boulder_01b.p3d',
  },
  Land_jbad_Boulder_01C: {
    root: 'workshop',
    relDir: '520618345',
    pboMatch: 'jbad_rocks.pbo',
    p3dMatch: 'jbad_boulder_01c.p3d',
  },
  Land_jbad_Boulder_06_Cave: {
    root: 'workshop',
    relDir: '520618345',
    pboMatch: 'jbad_rocks.pbo',
    p3dMatch: 'jbad_boulder_06_cave.p3d',
  },
  Land_jbad_House3: {
    root: 'workshop',
    relDir: '520618345',
    pboMatch: 'afghan_houses.pbo',
    p3dMatch: 'jbad_house3.p3d',
  },
  Land_jbad_House5: {
    root: 'workshop',
    relDir: '520618345',
    pboMatch: 'afghan_houses.pbo',
    p3dMatch: 'jbad_house5.p3d',
  },
  Land_jbad_House6: {
    root: 'workshop',
    relDir: '520618345',
    pboMatch: 'afghan_houses.pbo',
    p3dMatch: 'jbad_house6.p3d',
  },
  Land_jbad_House_1: {
    root: 'workshop',
    relDir: '520618345',
    pboMatch: 'afghan_houses.pbo',
    p3dMatch: 'jbad_house_1.p3d',
  },
  Land_jbad_stone_05: {
    root: 'workshop',
    relDir: '520618345',
    pboMatch: 'jbad_rocks.pbo',
    p3dMatch: 'jbad_stone_05.p3d',
  },
  Medieval_well: {
    root: 'workshop',
    relDir: '1100647027',
    pboMatch: 'medieval_props.pbo',
    p3dMatch: 'medieval_well.p3d',
  },
  Naquida_Crate_wl: {
    root: 'workshop',
    relDir: '1100647027',
    pboMatch: 'stargate_props.pbo',
    p3dMatch: 'naquida_crate_wl.p3d',
  },
  SGA_BW_StargateRamp_StoneGrey: {
    root: 'workshop',
    relDir: '1100647027',
    pboMatch: 'sga_bw_buildings.pbo',
    p3dMatch: 'sga_bw_stargateramp_stonegrey.p3d',
  },
  SGC_xtra_wl: {
    root: 'workshop',
    relDir: '1100647027',
    pboMatch: 'sgc_interior.pbo',
    p3dMatch: 'sgc_xtra.p3d',
  },
  SG_DeathGlider_heli: {
    root: 'workshop',
    relDir: '1100647027',
    pboMatch: 'sga_deathglider.pbo',
    p3dMatch: 'deathglider.p3d',
  },
  Tent_carpet1: {
    root: 'workshop',
    relDir: '1100647027',
    pboMatch: 'sg_map_props.pbo',
    p3dMatch: 'tent_carpet.p3d',
  },
  WL_BigTent_Brown: {
    root: 'workshop',
    relDir: '1100647027',
    pboMatch: 'sg_map_props.pbo',
    p3dMatch: 'bigtent_brown.p3d',
  },
  sga_dhd_simple: {
    root: 'workshop',
    relDir: '1100647027',
    pboMatch: 'sga_dhd.pbo',
    p3dMatch: 'sga_dhd.p3d',
  },
  sga_egypt_ruin_column_sand: {
    root: 'workshop',
    relDir: '1100647027',
    pboMatch: 'sga_egypt_structure_sand.pbo',
    p3dMatch: 'sga_egypt_ruin_column.p3d',
  },
  sga_egypt_ruin_wall_sand: {
    root: 'workshop',
    relDir: '1100647027',
    pboMatch: 'sga_egypt_structure_sand.pbo',
    p3dMatch: 'sga_egypt_ruin_wall.p3d',
  },
  sga_egypt_ruins_gate_sand: {
    root: 'workshop',
    relDir: '1100647027',
    pboMatch: 'sga_egypt_structure_sand.pbo',
    p3dMatch: 'sga_egypt_ruins_gate.p3d',
  },
  sga_egypt_temple_stones_sand: {
    root: 'workshop',
    relDir: '1100647027',
    pboMatch: 'sga_egypt_structure_sand.pbo',
    p3dMatch: 'sga_egypt_temple_stones.p3d',
  },
  sga_gate_orbital: {
    root: 'workshop',
    relDir: '1100647027',
    pboMatch: 'sga_dhd.pbo',
    p3dMatch: 'sga_orbital.p3d',
  },
  sga_sgc_base: {
    root: 'workshop',
    relDir: '1100647027',
    pboMatch: 'sga_area52.pbo',
    p3dMatch: 'sga_gateroom.p3d',
    // Empirically verified from src/episodes/ep00/mission.sqm on VR 5.0m ground -> Y=6.105869
    originFloorOffset: 1.106,
  },
  sga_temple_large_ruin_sand: {
    root: 'workshop',
    relDir: '1100647027',
    pboMatch: 'sga_egypt_structure_sand.pbo',
    p3dMatch: 'sga_temple_large_ruin.p3d',
  },
  wl_lowTent_Brown: {
    root: 'workshop',
    relDir: '1100647027',
    pboMatch: 'sg_map_props.pbo',
    p3dMatch: 'lowtent_brown.p3d',
  },
};

const INFANTRY_PATTERNS = [
  /^B_Soldier/i,
  /^B_soldier/i,
  /^B_engineer/i,
  /^B_medic/i,
  /^B_officer/i,
  /^C_man_/i,
  /^O_Soldier/i,
  /^I_Soldier/i,
  /^sga_jaffa_/i,
  /^sga_sgc_/i,
  /^xs_female/i,
  /^TRYK_ZARATAKI/i,
];

let cachedDefaultRegistry = null;

function round4(n) {
  return Number(Number(n).toFixed(4));
}

export function isInfantryOrNonPropClass(className) {
  if (!className || typeof className !== 'string') return true;
  if (className === 'sga_sgc_base') return false;
  return INFANTRY_PATTERNS.some((re) => re.test(className));
}

/**
 * Parses an Arma 3 ODOL binary P3D buffer (v40-v67 and v68+) to extract
 * exact bounding box extents and boundingCenter.y.
 */
export function readOdolBounds(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 64) return null;
  if (buf.toString('ascii', 0, 4) !== 'ODOL') return null;

  const ver = buf.readUInt32LE(4);
  let p = 8;
  if (ver >= 44) p += 4; // appId
  if (ver >= 58) {
    const nul = buf.indexOf(0, p);
    if (nul === -1) return null;
    p = nul + 1; // p3dPrefix
  }
  const lodCount = buf.readUInt32LE(p);
  if (lodCount > 64) return null;
  p += 4 + lodCount * 4;

  const bcOff = ver < 68 ? 72 : 104;
  if (p + bcOff + 12 > buf.length) return null;

  const bminX = buf.readFloatLE(p + 48);
  const bminY = buf.readFloatLE(p + 52);
  const bminZ = buf.readFloatLE(p + 56);
  const bmaxX = buf.readFloatLE(p + 60);
  const bmaxY = buf.readFloatLE(p + 64);
  const bmaxZ = buf.readFloatLE(p + 68);
  const bcY = buf.readFloatLE(p + bcOff + 4);

  return {
    format: `ODOLv${ver}`,
    bcY: round4(bcY),
    bminY: round4(bminY),
    bmaxY: round4(bmaxY),
    skirtDepth: round4(Math.max(0, bmaxY - bcY)),
    footprintX: round4(Math.max(0, bmaxX - bminX)),
    footprintZ: round4(Math.max(0, bmaxZ - bminZ)),
  };
}

/**
 * Parses an Arma 3 MLOD P3D buffer (P3DM LOD0 vertices) to compute bounds.
 */
export function readMlodBounds(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 40) return null;
  if (buf.toString('ascii', 0, 4) !== 'MLOD') return null;

  const off = 12;
  if (buf.toString('ascii', off, off + 4) !== 'P3DM') return null;
  const nPoints = buf.readUInt32LE(off + 12);
  let p = off + 28;
  if (nPoints <= 0 || p + nPoints * 16 > buf.length) return null;

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (let i = 0; i < nPoints; i += 1) {
    const x = buf.readFloatLE(p);
    const y = buf.readFloatLE(p + 4);
    const z = buf.readFloatLE(p + 8);
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
    p += 16;
  }

  return {
    format: 'MLOD',
    bcY: round4((minY + maxY) / 2),
    bminY: round4(minY),
    bmaxY: round4(maxY),
    skirtDepth: round4(Math.max(0, -minY)),
    footprintX: round4(Math.max(0, maxX - minX)),
    footprintZ: round4(Math.max(0, maxZ - minZ)),
  };
}

function walkPbos(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkPbos(full));
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.pbo')) {
      out.push(full);
    }
  }
  return out;
}

function readPboP3dEntry(pboPath, p3dBasenameLower) {
  const buf = fs.readFileSync(pboPath);
  let off = 0;
  const entries = [];
  while (off < buf.length) {
    const end = buf.indexOf(0, off);
    if (end === -1) break;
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
    if (name === '') break;
    entries.push({ name, dataSize });
  }

  let dataOff = off;
  for (const entry of entries) {
    const normBase = path.basename(entry.name.replace(/\\/g, '/')).toLowerCase();
    if (normBase === p3dBasenameLower) {
      return {
        p3dName: entry.name,
        data: buf.subarray(dataOff, dataOff + entry.dataSize),
      };
    }
    dataOff += entry.dataSize;
  }
  return null;
}

/**
 * Scans installed Workshop and Arma 3 PBOs and builds the complete registry object.
 */
export function scanP3dBoundsRegistry(options = {}) {
  const workshopDir = options.workshopDir ?? process.env.ARMA_WORKSHOP_DIR ?? DEFAULT_WORKSHOP_DIR;
  const armaDir = options.armaDir ?? process.env.ARMA_INSTALL_DIR ?? DEFAULT_ARMA_DIR;

  const pboListCache = new Map();
  const findPbo = (rootKey, relDir, pboMatchLower) => {
    const baseDir = path.join(rootKey === 'arma' ? armaDir : workshopDir, relDir);
    if (!pboListCache.has(baseDir)) {
      pboListCache.set(baseDir, walkPbos(baseDir));
    }
    return (
      pboListCache.get(baseDir).find((p) => path.basename(p).toLowerCase() === pboMatchLower) ?? null
    );
  };

  const classes = {};
  const sortedNames = Object.keys(CLASSNAME_TO_MODEL_HINTS).sort();
  for (const className of sortedNames) {
    const hint = CLASSNAME_TO_MODEL_HINTS[className];
    const pboPath = findPbo(hint.root, hint.relDir, hint.pboMatch.toLowerCase());
    if (!pboPath) {
      throw new Error(`Missing PBO "${hint.pboMatch}" for classname "${className}"`);
    }
    const found = readPboP3dEntry(pboPath, hint.p3dMatch.toLowerCase());
    if (!found) {
      throw new Error(
        `Missing P3D "${hint.p3dMatch}" inside "${path.basename(pboPath)}" for classname "${className}"`,
      );
    }
    const bounds = readOdolBounds(found.data) ?? readMlodBounds(found.data);
    if (!bounds) {
      throw new Error(
        `Unsupported P3D header in "${found.p3dName}" (${path.basename(pboPath)}) for classname "${className}"`,
      );
    }
    const record = {
      bcY: bounds.bcY,
      bminY: bounds.bminY,
      bmaxY: bounds.bmaxY,
      skirtDepth: bounds.skirtDepth,
      footprintX: bounds.footprintX,
      footprintZ: bounds.footprintZ,
      format: bounds.format,
      pbo: path.basename(pboPath),
      p3d: found.p3dName,
    };
    if (typeof hint.originFloorOffset === 'number') {
      record.originFloorOffset = hint.originFloorOffset;
    }
    classes[className] = record;
  }

  return {
    schemaVersion: 1,
    quarantinedClasses: { ...QUARANTINED_CLASSES },
    classes,
  };
}

export function loadP3dBoundsCache(cachePath = DEFAULT_BOUNDS_CACHE_PATH) {
  const resolved = path.resolve(cachePath);
  if (resolved === path.resolve(DEFAULT_BOUNDS_CACHE_PATH) && cachedDefaultRegistry) {
    return cachedDefaultRegistry;
  }
  const parsed = JSON.parse(fs.readFileSync(resolved, 'utf8'));
  if (resolved === path.resolve(DEFAULT_BOUNDS_CACHE_PATH)) {
    cachedDefaultRegistry = parsed;
  }
  return parsed;
}

export function getPropBounds(className, cache = loadP3dBoundsCache()) {
  return cache?.classes?.[className] ?? null;
}

/**
 * Computes Arma 3 Eden SQM PositionInfo.position[1] (getPosWorld.y) for a target ground/origin ASL.
 */
export function computeSqmWorldY(className, targetOriginAsl, cache = loadP3dBoundsCache()) {
  const bounds = getPropBounds(className, cache);
  if (!bounds) return round4(targetOriginAsl);
  return round4(targetOriginAsl + bounds.bcY + (bounds.originFloorOffset ?? 0));
}

function parseCliOptions(argv) {
  const parsed = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--out') {
      parsed.outPath = argv[i + 1];
      i += 1;
    } else if (arg.startsWith('--out=')) {
      parsed.outPath = arg.slice('--out='.length);
    } else {
      throw new Error(`Unknown CLI argument: ${arg}`);
    }
  }
  return parsed;
}

const isMainEntry =
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href;

if (isMainEntry) {
  try {
    const cli = parseCliOptions(process.argv.slice(2));
    const outPath = path.resolve(cli.outPath ?? DEFAULT_BOUNDS_CACHE_PATH);
    const registry = scanP3dBoundsRegistry();
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, `${JSON.stringify(registry, null, 2)}\n`, 'utf8');
    console.log(
      `[assets:scan-bounds] Wrote ${path.relative(process.cwd(), outPath)} ` +
        `(${Object.keys(registry.classes).length} classes, ${Object.keys(registry.quarantinedClasses).length} quarantined)`,
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[assets:scan-bounds] ERROR: ${msg}`);
    process.exit(1);
  }
}
