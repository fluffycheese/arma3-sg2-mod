/**
 * Build-time 2D Oriented Bounding Box (SAT) Collision Auditor for mission.sqm files.
 * Detects overlapping structures, tents, houses, vehicles, rocks, props, and unit spawns
 * using exact P3D footprints from docs/p3d-bounds-cache.json.
 */

import { getPropBounds, isInfantryOrNonPropClass } from './p3d-bounds.mjs';

export function getCollisionCategory(className) {
  if (!className || typeof className !== 'string') return 'prop';
  if (className === 'sga_gate_orbital') return 'structure';
  if (
    className === 'sga_egypt_ruin_wall_sand' ||
    className === 'sga_egypt_ruins_gate_sand' ||
    /_wall_|_gate_/i.test(className)
  ) {
    return 'wall';
  }
  if (
    /^Land_jbad_Boulder_/i.test(className) ||
    /^Land_jbad_stone_/i.test(className) ||
    className === 'sga_egypt_temple_stones_sand'
  ) {
    return 'rock';
  }
  if (
    className === 'Naquida_Crate_wl' ||
    className === 'Land_Laptop_unfolded_F' ||
    className === 'sga_egypt_ruin_column_sand'
  ) {
    return 'prop';
  }
  return 'structure';
}

function getObbCorners2D(o) {
  const c = Math.cos(o.yaw);
  const s = Math.sin(o.yaw);
  const local = [
    [-o.hx, -o.hz],
    [o.hx, -o.hz],
    [o.hx, o.hz],
    [-o.hx, o.hz],
  ];
  return local.map(([lx, lz]) => [o.x + lx * c + lz * s, o.z - lx * s + lz * c]);
}

/**
 * Exact 2D Separating Axis Theorem (SAT) minimum penetration depth (meters)
 * between two oriented rectangles { x, z, yaw, hx, hz }.
 */
export function computeObbPenetration2D(a, b) {
  const ca = getObbCorners2D(a);
  const cb = getObbCorners2D(b);
  const axes = [
    [Math.cos(a.yaw), -Math.sin(a.yaw)],
    [Math.sin(a.yaw), Math.cos(a.yaw)],
    [Math.cos(b.yaw), -Math.sin(b.yaw)],
    [Math.sin(b.yaw), Math.cos(b.yaw)],
  ];

  let minOverlap = Infinity;
  for (const [ax, az] of axes) {
    let minA = Infinity;
    let maxA = -Infinity;
    let minB = Infinity;
    let maxB = -Infinity;
    for (const [px, pz] of ca) {
      const p = px * ax + pz * az;
      if (p < minA) minA = p;
      if (p > maxA) maxA = p;
    }
    for (const [px, pz] of cb) {
      const p = px * ax + pz * az;
      if (p < minB) minB = p;
      if (p > maxB) maxB = p;
    }
    const ov = Math.min(maxA, maxB) - Math.max(minA, minB);
    if (ov <= 0) return 0;
    if (ov < minOverlap) minOverlap = ov;
  }

  return Number(minOverlap.toFixed(3));
}

function getMaxAllowedOverlap(catA, catB) {
  const pair = [catA, catB].sort().join('+');
  switch (pair) {
    case 'structure+structure':
      return 0.35;
    case 'structure+wall':
    case 'rock+structure':
      return 0.5;
    case 'prop+structure':
    case 'prop+prop':
      return 0.25;
    case 'prop+wall':
    case 'prop+rock':
      return 0.35;
    case 'wall+wall':
      return 3.5;
    case 'rock+wall':
      return 1.5;
    case 'rock+rock':
      return 6.0;
    default:
      return 0.35;
  }
}

function parseSqmObjects(sqmText) {
  const objects = [];
  const parts = sqmText.split('dataType="Object";');
  for (let i = 1; i < parts.length; i += 1) {
    const chunk = parts[i].slice(0, 1400);
    const posM = chunk.match(/position\[\]=\{([^}]+)\};/);
    const angM = chunk.match(/angles\[\]=\{([^}]+)\};/);
    const typeM = chunk.match(/type="([^"]+)";/);
    const nameM = chunk.match(/name="([^"]+)";/);
    if (!posM || !typeM) continue;
    const coords = posM[1].split(',').map((n) => Number.parseFloat(n.trim()));
    if (coords.length !== 3 || coords.some((n) => !Number.isFinite(n))) continue;
    const yaw = angM ? Number.parseFloat((angM[1].split(',')[1] ?? '0').trim()) || 0 : 0;
    objects.push({
      idx: i,
      type: typeM[1],
      name: nameM ? nameM[1] : '',
      x: coords[0],
      y: coords[1],
      z: coords[2],
      yaw,
    });
  }
  return objects;
}

/**
 * Audits a mission.sqm string for 2D OBB prop-vs-prop and unit-vs-structure collisions.
 */
export function auditMissionCollisions(sqmText, registry, options = {}) {
  const excludeCenter = options.excludeCenter ?? [390, 170];
  const excludeRadius = options.excludeRadius ?? 65;

  const rawObjects = parseSqmObjects(sqmText);
  const solids = [];
  const units = [];

  for (const obj of rawObjects) {
    if (Math.hypot(obj.x - excludeCenter[0], obj.z - excludeCenter[1]) <= excludeRadius) {
      continue;
    }
    if (obj.type === 'SG_DeathGlider_heli' && obj.y > 220) {
      continue;
    }

    if (isInfantryOrNonPropClass(obj.type)) {
      units.push(obj);
      continue;
    }

    const bounds = getPropBounds(obj.type, registry);
    if (!bounds) continue;

    solids.push({
      ...obj,
      category: getCollisionCategory(obj.type),
      hx: bounds.footprintX / 2,
      hz: bounds.footprintZ / 2,
    });
  }

  const violations = [];

  // Pairwise solid vs solid
  for (let i = 0; i < solids.length; i += 1) {
    for (let j = i + 1; j < solids.length; j += 1) {
      const a = solids[i];
      const b = solids[j];
      const dist = Math.hypot(a.x - b.x, a.z - b.z);
      const maxReach = Math.hypot(a.hx, a.hz) + Math.hypot(b.hx, b.hz);
      if (dist > maxReach) continue;

      const pen = computeObbPenetration2D(a, b);
      if (pen <= 0) continue;

      const maxAllowedM = getMaxAllowedOverlap(a.category, b.category);
      if (pen > maxAllowedM) {
        violations.push({
          rule: `${a.category}<->${b.category}`,
          a: a.name ? `${a.type}(${a.name})` : a.type,
          b: b.name ? `${b.type}(${b.name})` : b.type,
          penetrationM: pen,
          distanceM: Number(dist.toFixed(2)),
          maxAllowedM,
        });
      }
    }
  }

  // Infantry spawn vs non-walkable wall/prop/well/house
  for (const unit of units) {
    for (const solid of solids) {
      const checkUnitInside =
        solid.category === 'wall' ||
        solid.category === 'prop' ||
        solid.type === 'Medieval_well' ||
        /^Land_jbad_House/i.test(solid.type);
      if (!checkUnitInside) continue;

      const shrunkHx = solid.hx - 0.5;
      const shrunkHz = solid.hz - 0.5;
      if (shrunkHx <= 0 || shrunkHz <= 0) continue;

      const dx = unit.x - solid.x;
      const dz = unit.z - solid.z;
      const c = Math.cos(solid.yaw);
      const s = Math.sin(solid.yaw);
      const localX = dx * c - dz * s;
      const localZ = dx * s + dz * c;
      if (Math.abs(localX) <= shrunkHx && Math.abs(localZ) <= shrunkHz) {
        const pen = Number(Math.min(shrunkHx - Math.abs(localX), shrunkHz - Math.abs(localZ)).toFixed(3));
        violations.push({
          rule: `unit<->${solid.category}`,
          a: unit.name ? `${unit.type}(${unit.name})` : unit.type,
          b: solid.name ? `${solid.type}(${solid.name})` : solid.type,
          penetrationM: pen,
          distanceM: Number(Math.hypot(dx, dz).toFixed(2)),
          maxAllowedM: 0,
        });
      }
    }
  }

  return violations;
}
