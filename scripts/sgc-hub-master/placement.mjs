/**
 * Placement math, AST spatial traversal, entity reindexing, and furniture clearance audit.
 */

import fs from 'node:fs';
import path from 'node:path';
import { SGC_ALL_CREW, roundCoord } from '../../src/compiler/sgc-hub-roster.ts';
import {
  AUDIT_BLOCKING_PROP_RE,
  AUDIT_CHAIR_PROP_RE,
  AUDIT_IGNORED_SURFACE_RE,
  DEFAULT_HHD_MOD_DIR,
  ENTITY_DATA_TYPES,
  SUPPORTED_SEAT_CHAIRS,
  sanitizeNoEmDash,
} from './data-tables.mjs';
import {
  getClass,
  getEntityItems,
  getProp,
  parseSqmDocument,
  setEntityItems,
  setProp,
} from './sqm-ast.mjs';

export function shiftBlockPositions(block, delta) {
  for (const entry of block.entries) {
    if (entry.kind === 'prop') {
      if (typeof entry.value === 'string') {
        entry.value = sanitizeNoEmDash(entry.value);
      } else if (
        entry.isArray &&
        entry.key === 'position' &&
        Array.isArray(entry.value) &&
        entry.value.length >= 3 &&
        entry.value.every((n) => typeof n === 'number')
      ) {
        entry.value = [
          roundCoord(entry.value[0] + delta[0]),
          roundCoord(entry.value[1] + delta[1]),
          roundCoord(entry.value[2] + delta[2]),
        ];
      } else if (Array.isArray(entry.value)) {
        entry.value = entry.value.map((v) => (typeof v === 'string' ? sanitizeNoEmDash(v) : v));
      }
    } else if (entry.kind === 'class') {
      shiftBlockPositions(entry.block, delta);
    }
  }
}

export function reindexEntitiesAndIds(containerBlock, state = { nextId: 1 }) {
  const items = getEntityItems(containerBlock);
  for (const itemBlock of items) {
    const dt = getProp(itemBlock, 'dataType');
    if (typeof dt === 'string' && ENTITY_DATA_TYPES.has(dt)) {
      setProp(itemBlock, 'id', state.nextId);
      state.nextId += 1;
    }
    const subEntities = getClass(itemBlock, 'Entities');
    if (subEntities) {
      const subItems = getEntityItems(subEntities);
      if (subItems.length > 0) {
        reindexEntitiesAndIds(subEntities, state);
      } else {
        itemBlock.entries = itemBlock.entries.filter(
          (e) => !(e.kind === 'class' && e.name === 'Entities'),
        );
      }
    }
  }
  setEntityItems(containerBlock, items);
  return state.nextId - 1;
}

export function countEntitiesSummary(containerBlock) {
  const counts = {
    totalEntities: 0,
    layers: 0,
    objects: 0,
    groups: 0,
    units: 0,
    waypoints: 0,
    comments: 0,
  };

  function walk(block, inGroup = false) {
    for (const itemBlock of getEntityItems(block)) {
      const dt = getProp(itemBlock, 'dataType');
      counts.totalEntities += 1;
      if (dt === 'Layer') counts.layers += 1;
      else if (dt === 'Object') {
        counts.objects += 1;
        if (inGroup) counts.units += 1;
      } else if (dt === 'Group') counts.groups += 1;
      else if (dt === 'Waypoint') counts.waypoints += 1;
      else if (dt === 'Comment') counts.comments += 1;

      const sub = getClass(itemBlock, 'Entities');
      if (sub) {
        walk(sub, dt === 'Group');
      }
    }
  }

  walk(containerBlock, false);
  return counts;
}

export function findEntityByType(containerBlock, typeName) {
  for (const itemBlock of getEntityItems(containerBlock)) {
    const t = getProp(itemBlock, 'type');
    if (t === typeName) {
      return itemBlock;
    }
    const sub = getClass(itemBlock, 'Entities');
    if (sub) {
      const found = findEntityByType(sub, typeName);
      if (found) return found;
    }
  }
  return null;
}

// ============================================================================
// Furniture Clearance Audit (Zero Standing on Tables / Prop Collisions)
// ============================================================================

export function extractFurniturePropsFromRoomLayers(roomLayers) {
  const props = [];

  function walk(block, roomName) {
    for (const itemBlock of getEntityItems(block)) {
      const dt = getProp(itemBlock, 'dataType');
      if (dt === 'Group') {
        continue;
      }
      if (dt === 'Layer') {
        const sub = getClass(itemBlock, 'Entities');
        if (sub) walk(sub, roomName);
      } else if (dt === 'Object') {
        const type = String(getProp(itemBlock, 'type') ?? '');
        const posInfo = getClass(itemBlock, 'PositionInfo');
        const pos = posInfo ? getProp(posInfo, 'position') : null;
        if (
          pos &&
          Array.isArray(pos) &&
          pos.length >= 3 &&
          !AUDIT_IGNORED_SURFACE_RE.test(type) &&
          (AUDIT_BLOCKING_PROP_RE.test(type) || AUDIT_CHAIR_PROP_RE.test(type))
        ) {
          props.push({ roomName, type, pos });
        }
      }
    }
  }

  for (const roomLayer of roomLayers) {
    const roomName = String(getProp(roomLayer, 'name') ?? '');
    if (roomName === 'BUNKER') continue;
    const sub = getClass(roomLayer, 'Entities');
    if (sub) walk(sub, roomName);
  }

  return props;
}

export function auditFurnitureClearance(options = {}) {
  const hhdDir = options.hhdDir ?? DEFAULT_HHD_MOD_DIR;
  const crew = options.crew ?? SGC_ALL_CREW;

  let furnitureProps = options.furnitureProps;
  if (!furnitureProps) {
    let roomLayers = options.roomLayers;
    if (!roomLayers) {
      const hhdCompPath = path.join(hhdDir, 'composition.sqe');
      const compAst = parseSqmDocument(fs.readFileSync(hhdCompPath, 'utf8'), hhdCompPath);
      const outerItems = getClass(compAst, 'items');
      const l1Layer = getEntityItems(outerItems)[0];
      const l2Layer = getEntityItems(getClass(l1Layer, 'Entities'))[0];
      roomLayers = getEntityItems(getClass(l2Layer, 'Entities'));
    }
    furnitureProps = extractFurniturePropsFromRoomLayers(roomLayers);
  }

  const violations = [];
  const minStandDist = 0.65;
  const minSeatedTableDist = 0.70;
  const maxFloorDelta = 1.6;

  for (const member of crew) {
    const isSeated = member.taskAnim === 'SIT_AT_TABLE' || member.taskAnim === 'SIT';
    const [ux, uh, uz] = member.hhdPos;

    if (isSeated) {
      let hasChair = false;
      for (const p of furnitureProps) {
        if (Math.abs(p.pos[1] - uh) >= maxFloorDelta) continue;
        const d = Math.hypot(p.pos[0] - ux, p.pos[2] - uz);
        if (SUPPORTED_SEAT_CHAIRS.has(p.type) && d < 0.5) {
          hasChair = true;
        }
        if (AUDIT_BLOCKING_PROP_RE.test(p.type) && d < minSeatedTableDist) {
          violations.push(
            `Seated unit "${member.id}" at [${ux}, ${uh}, ${uz}] is ${d.toFixed(2)}m (< ${minSeatedTableDist}m) from ${p.type} at [${p.pos[0].toFixed(2)}, ${p.pos[1].toFixed(2)}, ${p.pos[2].toFixed(2)}]`,
          );
        }
      }
      if (!hasChair) {
        violations.push(
          `Seated unit "${member.id}" (${member.taskAnim}) at [${ux}, ${uh}, ${uz}] has no supported chair within 0.50m`,
        );
      }
    } else {
      for (const p of furnitureProps) {
        if (Math.abs(p.pos[1] - uh) >= maxFloorDelta) continue;
        if (!AUDIT_BLOCKING_PROP_RE.test(p.type) && !AUDIT_CHAIR_PROP_RE.test(p.type)) continue;
        const d = Math.hypot(p.pos[0] - ux, p.pos[2] - uz);
        if (d < minStandDist) {
          violations.push(
            `Standing unit "${member.id}" at [${ux}, ${uh}, ${uz}] is ${d.toFixed(2)}m (< ${minStandDist}m) from ${p.type} at [${p.pos[0].toFixed(2)}, ${p.pos[1].toFixed(2)}, ${p.pos[2].toFixed(2)}]`,
          );
        }
      }
    }

    if (member.waypoints && member.waypoints.length >= 2) {
      for (let wpIdx = 0; wpIdx < member.waypoints.length; wpIdx += 1) {
        const [wx, wh, wz] = member.waypoints[wpIdx];
        for (const p of furnitureProps) {
          if (Math.abs(p.pos[1] - wh) >= maxFloorDelta) continue;
          if (!AUDIT_BLOCKING_PROP_RE.test(p.type) && !AUDIT_CHAIR_PROP_RE.test(p.type)) continue;
          const d = Math.hypot(p.pos[0] - wx, p.pos[2] - wz);
          if (d < minStandDist) {
            violations.push(
              `Patrol "${member.id}" waypoint[${wpIdx}] at [${wx}, ${wh}, ${wz}] is ${d.toFixed(2)}m (< ${minStandDist}m) from ${p.type} at [${p.pos[0].toFixed(2)}, ${p.pos[1].toFixed(2)}, ${p.pos[2].toFixed(2)}]`,
            );
          }
        }
      }
    }
  }

  return violations;
}
