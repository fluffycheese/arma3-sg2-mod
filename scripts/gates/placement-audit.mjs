/**
 * Gate 4 Safeguards: Broken-Asset Quarantine, SQM v54 Schema, P3D Bounds Registry,
 * and Terrain Pad / Outdoor Prop Placement Audit.
 */

import fs from 'node:fs';
import path from 'node:path';
import { auditMissionCollisions } from '../collision-audit.mjs';
import {
  DEFAULT_BOUNDS_CACHE_PATH,
  getPropBounds,
  isInfantryOrNonPropClass,
  loadP3dBoundsCache,
} from '../p3d-bounds.mjs';
import {
  applyTerrainPads,
  loadWrpHeightmapFromPbo,
  resolveGreatDunesPboPath,
  validateTerrainPads,
} from '../wrp-heightmap.mjs';
import { ROOT_DIR, addViolation } from './shared.mjs';

function listExistingFiles(dirs, predicate) {
  const out = [];
  for (const dir of dirs) {
    if (!fs.existsSync(dir)) continue;
    const stack = [dir];
    while (stack.length > 0) {
      const cur = stack.pop();
      for (const entry of fs.readdirSync(cur, { withFileTypes: true })) {
        const full = path.join(cur, entry.name);
        if (entry.isDirectory()) {
          stack.push(full);
        } else if (entry.isFile() && predicate(full)) {
          out.push(full);
        }
      }
    }
  }
  return out;
}

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function extractMissionObjects(sqmText) {
  const objects = [];
  const parts = sqmText.split('dataType="Object";');
  for (let i = 1; i < parts.length; i += 1) {
    const chunk = parts[i].slice(0, 1400);
    const posMatch = chunk.match(/position\[\]=\{([^}]+)\};/);
    const angMatch = chunk.match(/angles\[\]=\{([^}]+)\};/);
    const typeMatch = chunk.match(/type="([^"]+)";/);
    if (!posMatch || !typeMatch) continue;
    const coords = posMatch[1].split(',').map((n) => Number.parseFloat(n.trim()));
    if (coords.length !== 3 || coords.some((n) => !Number.isFinite(n))) continue;
    const yaw = angMatch ? Number.parseFloat((angMatch[1].split(',')[1] ?? '0').trim()) || 0 : 0;
    const nameMatch = chunk.match(/name="([^"]+)";/);
    objects.push({
      type: typeMatch[1],
      name: nameMatch ? nameMatch[1] : '',
      x: coords[0],
      y: coords[1],
      z: coords[2],
      yaw,
    });
  }
  return objects;
}

function parseSqmTerrainPads(sqfText) {
  const pads = [];
  const re = /\["([^"]+)",\s*\[\s*([-\d.]+),\s*([-\d.]+)\s*\],\s*([-\d.]+),\s*([-\d.]+),\s*([-\d.]+)\]/g;
  let m;
  while ((m = re.exec(sqfText)) !== null) {
    pads.push({
      id: m[1],
      center: [Number(m[2]), Number(m[3])],
      flatRadius: Number(m[4]),
      blendRadius: Number(m[5]),
      targetAsl: Number(m[6]),
    });
  }
  return pads;
}

export function runPlacementAndQuarantineSafeguards() {
  // 1. Validate committed P3D bounds registry
  if (!fs.existsSync(DEFAULT_BOUNDS_CACHE_PATH)) {
    addViolation(
      'Gate 4',
      'P3D Bounds Registry',
      'docs/p3d-bounds-cache.json',
      'Missing docs/p3d-bounds-cache.json; run "npm run assets:scan-bounds"',
    );
    return;
  }

  const registry = loadP3dBoundsCache(DEFAULT_BOUNDS_CACHE_PATH);
  const quarantined = registry.quarantinedClasses ?? {};
  const quarantinedNames = Object.keys(quarantined);

  // 2. Broken-asset quarantine scan across missions, runtime SQF, and build scripts
  const LEGACY_ALLOWED = new Map([
    // Pre-existing HHD_SGC_FULL indoor lab props placed by Eden in ep00.VR (do not use in ep01+)
    ['src/episodes/ep00/mission.sqm', new Set(['Single_block_nq_wl'])],
    ['build/missions/ep00.VR/mission.sqm', new Set(['Single_block_nq_wl'])],
  ]);

  const quarantineFiles = [
    ...listExistingFiles(
      [path.join(ROOT_DIR, 'src', 'episodes'), path.join(ROOT_DIR, 'build', 'missions')],
      (f) => f.endsWith('mission.sqm'),
    ),
    ...listExistingFiles([path.join(ROOT_DIR, 'src', 'runtime')], (f) => f.endsWith('.sqf')),
    ...listExistingFiles([path.join(ROOT_DIR, 'scripts')], (f) => path.basename(f).startsWith('build-') && f.endsWith('.mjs')),
  ];

  for (const filePath of quarantineFiles) {
    const rel = path.relative(ROOT_DIR, filePath);
    const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
    const legacySet = LEGACY_ALLOWED.get(rel);
    for (const badClass of quarantinedNames) {
      if (legacySet?.has(badClass)) continue;
      const re = new RegExp(`\\b${escapeRegex(badClass)}\\b`);
      const hitLine = lines.find((line) => {
        if (!re.test(line)) return false;
        // Allow defensive self-check guards in generator scripts
        if (rel.endsWith('.mjs') && (line.includes('.includes(') || line.includes('throw new Error'))) {
          return false;
        }
        return true;
      });
      if (hitLine) {
        addViolation(
          'Gate 4',
          'Quarantined Classname',
          rel,
          `References quarantined classname "${badClass}": ${quarantined[badClass].reason}`,
        );
      }
    }
  }

  // 3. SQM v54 Trigger/Marker schema check across all src & built missions
  const sqmFiles = listExistingFiles(
    [path.join(ROOT_DIR, 'src', 'episodes'), path.join(ROOT_DIR, 'build', 'missions')],
    (f) => f.endsWith('mission.sqm'),
  );
  for (const sqmPath of sqmFiles) {
    const rel = path.relative(ROOT_DIR, sqmPath);
    const content = fs.readFileSync(sqmPath, 'utf8');
    const trigParts = content.split('dataType="Trigger";');
    for (let i = 1; i < trigParts.length; i += 1) {
      const nextBoundary = trigParts[i].search(/dataType="/);
      const chunk = nextBoundary >= 0 ? trigParts[i].slice(0, nextBoundary) : trigParts[i];
      if (chunk.includes('class PositionInfo')) {
        addViolation(
          'Gate 4',
          'SQM v54 Trigger Schema',
          rel,
          'dataType="Trigger" must use direct root position[] and never class PositionInfo',
        );
        break;
      }
    }
    if (/markerType\s*=\s*"ICON"/i.test(content)) {
      addViolation(
        'Gate 4',
        'SQM v54 Marker Schema',
        rel,
        'markerType="ICON" is invalid in Eden SQM v54; omit markerType on icon markers',
      );
    }
  }

  // 4. Bounds coverage + Terrain Pad & Outdoor Prop Placement check for abydos_sandbox.jsp_dunes
  const sandboxDir = path.join(ROOT_DIR, 'build', 'missions', 'abydos_sandbox.jsp_dunes');
  const sandboxSqmPath = path.join(sandboxDir, 'mission.sqm');
  if (fs.existsSync(sandboxSqmPath)) {
    const sandboxRel = path.relative(ROOT_DIR, sandboxSqmPath);
    const sqmText = fs.readFileSync(sandboxSqmPath, 'utf8');
    const objects = extractMissionObjects(sqmText);

    const missingBounds = new Set();
    for (const obj of objects) {
      if (isInfantryOrNonPropClass(obj.type)) continue;
      if (!getPropBounds(obj.type, registry)) {
        missingBounds.add(obj.type);
      }
    }
    for (const clsName of missingBounds) {
      addViolation(
        'Gate 4',
        'P3D Bounds Coverage',
        sandboxRel,
        `Non-infantry class "${clsName}" missing from docs/p3d-bounds-cache.json`,
      );
    }

    const collisionViolations = auditMissionCollisions(sqmText, registry);
    for (const cv of collisionViolations) {
      addViolation(
        'Gate 4',
        'Prop Collision',
        sandboxRel,
        `[${cv.rule}] ${cv.a} <-> ${cv.b} overlap=${cv.penetrationM.toFixed(2)}m (max=${cv.maxAllowedM.toFixed(2)}m, dist=${cv.distanceM.toFixed(1)}m)`,
      );
    }

    const padsPath = path.join(sandboxDir, 'terrain_pads.sqf');
    const greatDunesPbo = resolveGreatDunesPboPath();
    if (fs.existsSync(padsPath) && greatDunesPbo) {
      const pads = parseSqmTerrainPads(fs.readFileSync(padsPath, 'utf8'));
      const rawHm = loadWrpHeightmapFromPbo(greatDunesPbo);
      const padErrors = validateTerrainPads(rawHm, pads);
      for (const err of padErrors) {
        addViolation('Gate 4', 'Terrain Pad Validation', path.relative(ROOT_DIR, padsPath), err);
      }

      const paddedHm = applyTerrainPads(rawHm, pads);
      for (const obj of objects) {
        if (isInfantryOrNonPropClass(obj.type)) continue;
        // Skip SGC Hub interior objects (elevated on floor datum inside SW box)
        if (Math.hypot(obj.x - 390, obj.z - 170) <= 65) continue;
        // Skip airborne circling Death Glider if placed above 15m ATL
        const groundAsl = paddedHm.getHeight(obj.x, obj.z);
        const bounds = getPropBounds(obj.type, registry);
        if (!bounds) continue;
        const originAsl = obj.y - bounds.bcY - (bounds.originFloorOffset ?? 0);
        const delta = originAsl - groundAsl;
        if (obj.type === 'SG_DeathGlider_heli' && delta > 15) continue;
        if (delta < -2.0 || delta > 1.75) {
          addViolation(
            'Gate 4',
            'Outdoor Prop Placement',
            sandboxRel,
            `${obj.type}${obj.name ? ` (${obj.name})` : ''} originAsl=${originAsl.toFixed(2)}m vs terrain=${groundAsl.toFixed(2)}m (delta=${delta.toFixed(2)}m outside [-2.0, +1.75])`,
          );
        }

        // 4-corner floating-gap check against padded terrain
        const hx = bounds.footprintX / 2;
        const hz = bounds.footprintZ / 2;
        const cosY = Math.cos(obj.yaw);
        const sinY = Math.sin(obj.yaw);
        const corners = [
          [-hx, -hz],
          [hx, -hz],
          [hx, hz],
          [-hx, hz],
        ];
        let maxCornerGap = -Infinity;
        for (const [lx, lz] of corners) {
          const cx = obj.x + lx * cosY + lz * sinY;
          const cz = obj.z - lx * sinY + lz * cosY;
          const gap = originAsl - paddedHm.getHeight(cx, cz);
          if (gap > maxCornerGap) maxCornerGap = gap;
        }
        const maxAllowedGap = bounds.skirtDepth + 0.25;
        if (maxCornerGap > maxAllowedGap) {
          addViolation(
            'Gate 4',
            'Corner Floating Gap',
            sandboxRel,
            `${obj.type}${obj.name ? ` (${obj.name})` : ''} maxCornerGap=${maxCornerGap.toFixed(2)}m exceeds skirtDepth+0.25m (${maxAllowedGap.toFixed(2)}m)`,
          );
        }
      }
    }
  }
}
