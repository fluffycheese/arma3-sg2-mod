/**
 * Builds the editable SGC Hub Master template mission (sgc_hub_master.VR) and reusable
 * Eden Composition (SG2_SGC_Hub_Master) from HHD_SGC_FULL (2978295647) architecture +
 * declarative 6 Story Crew & 40 Living SGC Ambient Staff roster (src/compiler/sgc-hub-roster.ts).
 */

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  SGC_ALL_CREW,
  SGC_AMBIENT_STAFF,
  SGC_STORY_CREW,
  VR_ANCHOR_SHIFT,
  roundCoord,
  toRelativeCompositionPosition,
  toVrPosition,
  validateSgcAmbientRoster,
} from '../src/compiler/sgc-hub-roster.ts';
import { escapeSqfString, toSqfValue, validateSqfBracketBalance } from '../src/compiler/sqf-codegen.ts';

export const DEFAULT_HHD_MOD_DIR = '/mnt/data/games/steamapps/workshop/content/107410/2978295647';
export const DEFAULT_ARMA_DOCS_DIR =
  '/mnt/data/games/steamapps/compatdata/107410/pfx/drive_c/users/steamuser/Documents/Arma 3';

const EXTRA_REQUIRED_ADDONS = [
  'rds_a2port_cman',
  'mhfh_heads',
  'TRYK_Uniform',
  'TRYK_Shemaghs',
  'maa_Uniform',
];

const FRENCH_TO_ENGLISH_LAYERS = {
  ARMURERIE: 'Armory',
  "SALLE D'EMBARQUEMENT": 'Gate Room',
  'BUREAU DU GENERAL': 'General Hammond Office',
  'SALLE DE BRIEFING': 'Briefing Room',
  'LABO SCIENTIFIQUE': 'Science Lab',
  INFIRMERIE: 'Infirmary',
  'BUREAU ARCHEOLOGIQUE': 'Archeology Office',
  'SGC BASE': 'SGC Base',
  "SALLE D'OBSERVATION": 'Observation Room',
  'SALLE DE CONTROLE': 'Control Room',
  'COULOIRS INFERIEUR': 'Level 28 Lower Corridors',
  'COULOIRS SUPERIEUR': 'Level 27 Upper Corridors',
  "SALLE D'INTERROGATOIRE": 'Interrogation Room',
  MESS: 'Mess Hall',
  'SALLE DE MAINTENANCE': 'MALP Maintenance',
  CHAMBRES: 'Quarters',
  'SALLE DE SPORT': 'Gym',
  'ZONE DE FRET': 'Cargo Area',
  BUNKER: 'Security Bunker',
  ASSENCEURS: 'Elevators',
};

const ENTITY_DATA_TYPES = new Set([
  'Layer',
  'Object',
  'Group',
  'Waypoint',
  'Comment',
  'Logic',
  'Marker',
  'Trigger',
]);

// ============================================================================
// Recursive Arma 3 SQM / SQE Parser & Serializer
// ============================================================================

const EM_DASH_ENTITY_RE = new RegExp(`&${'mdash'};`, 'gi');

export function sanitizeNoEmDash(text) {
  return String(text).replace(/\u2014/g, ' - ').replace(EM_DASH_ENTITY_RE, ' - ');
}

export function parseSqmDocument(sourceText, fileLabel = 'input.sqm') {
  const src = sourceText;
  const len = src.length;
  let pos = 0;

  function skipTrivia() {
    while (pos < len) {
      const ch = src[pos];
      if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') {
        pos += 1;
        continue;
      }
      if (ch === '/' && src[pos + 1] === '/') {
        pos += 2;
        while (pos < len && src[pos] !== '\n') pos += 1;
        continue;
      }
      if (ch === '/' && src[pos + 1] === '*') {
        pos += 2;
        while (pos < len && !(src[pos] === '*' && src[pos + 1] === '/')) pos += 1;
        pos = Math.min(len, pos + 2);
        continue;
      }
      break;
    }
  }

  function locationInfo() {
    const prefix = src.slice(0, pos);
    const lines = prefix.split('\n');
    return `${fileLabel}:${lines.length}:${lines[lines.length - 1].length + 1}`;
  }

  function readQuotedString() {
    if (src[pos] !== '"') {
      throw new Error(`${locationInfo()}: expected opening '"'`);
    }
    let out = '';
    pos += 1;
    while (pos < len) {
      const ch = src[pos];
      if (ch === '"') {
        if (src[pos + 1] === '"') {
          out += '"';
          pos += 2;
          continue;
        }
        pos += 1;
        const saved = pos;
        skipTrivia();
        if (src[pos] === '\\' && src[pos + 1] === 'n') {
          pos += 2;
          skipTrivia();
          if (src[pos] === '"') {
            out += '\n';
            pos += 1;
            continue;
          }
        }
        pos = saved;
        return out;
      }
      out += ch;
      pos += 1;
    }
    throw new Error(`${locationInfo()}: unclosed string literal`);
  }

  function readIdentifier() {
    skipTrivia();
    const start = pos;
    while (pos < len && /[A-Za-z0-9_.]/.test(src[pos])) {
      pos += 1;
    }
    if (pos === start) {
      throw new Error(`${locationInfo()}: expected identifier near "${src.slice(pos, pos + 24)}"`);
    }
    return src.slice(start, pos);
  }

  function readArray() {
    if (src[pos] !== '{') {
      throw new Error(`${locationInfo()}: expected '{' for array`);
    }
    pos += 1;
    const elements = [];
    while (pos < len) {
      skipTrivia();
      if (src[pos] === '}') {
        pos += 1;
        return elements;
      }
      elements.push(readValue());
      skipTrivia();
      if (src[pos] === ',') {
        pos += 1;
      } else if (src[pos] !== '}') {
        throw new Error(`${locationInfo()}: expected ',' or '}' in array near "${src.slice(pos, pos + 20)}"`);
      }
    }
    throw new Error(`${locationInfo()}: unclosed array '{'`);
  }

  function readValue() {
    skipTrivia();
    if (pos >= len) {
      throw new Error(`${locationInfo()}: unexpected EOF reading value`);
    }
    if (src[pos] === '"') {
      return readQuotedString();
    }
    if (src[pos] === '{') {
      return readArray();
    }
    const start = pos;
    while (pos < len && src[pos] !== ';' && src[pos] !== ',' && src[pos] !== '}') {
      pos += 1;
    }
    const raw = src.slice(start, pos).trim();
    if (raw.length === 0) {
      throw new Error(`${locationInfo()}: empty scalar value`);
    }
    if (/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(raw)) {
      const num = Number(raw);
      if (Number.isFinite(num)) {
        return num;
      }
    }
    return { kind: 'ident', value: raw };
  }

  function readBlock(expectCloseBrace) {
    const entries = [];
    while (pos < len) {
      skipTrivia();
      if (pos >= len) {
        if (expectCloseBrace) {
          throw new Error(`${locationInfo()}: unexpected EOF before '}'`);
        }
        break;
      }
      if (expectCloseBrace && src[pos] === '}') {
        pos += 1;
        return { kind: 'block', entries };
      }

      if (src.startsWith('class', pos) && /[\s{;]/.test(src[pos + 5] ?? '')) {
        pos += 5;
        const name = readIdentifier();
        skipTrivia();
        if (src[pos] === '{') {
          pos += 1;
          const block = readBlock(true);
          skipTrivia();
          if (src[pos] === ';') pos += 1;
          entries.push({ kind: 'class', name, block });
          continue;
        }
        if (src[pos] === ';') {
          pos += 1;
          entries.push({ kind: 'forward', name });
          continue;
        }
        throw new Error(`${locationInfo()}: expected '{' or ';' after class ${name}`);
      }

      const key = readIdentifier();
      skipTrivia();
      let isArray = false;
      if (src[pos] === '[' && src[pos + 1] === ']') {
        isArray = true;
        pos += 2;
        skipTrivia();
      }
      if (src[pos] !== '=') {
        throw new Error(`${locationInfo()}: expected '=' after property "${key}"`);
      }
      pos += 1;
      const value = readValue();
      skipTrivia();
      if (src[pos] === ';') {
        pos += 1;
      }
      entries.push({ kind: 'prop', key, isArray, value });
    }
    return { kind: 'block', entries };
  }

  return readBlock(false);
}

function serializeSqmString(text) {
  const clean = sanitizeNoEmDash(text);
  if (clean.includes('\n')) {
    return clean
      .split('\n')
      .map((part) => `"${part.replace(/"/g, '""')}"`)
      .join(' \\n ');
  }
  return `"${clean.replace(/"/g, '""')}"`;
}

function serializeSqmArray(arr, indentLevel) {
  if (arr.length === 0) {
    return '{}';
  }
  const allStrings = arr.every((el) => typeof el === 'string');
  if (allStrings) {
    const tab = '\t'.repeat(indentLevel);
    const childTab = '\t'.repeat(indentLevel + 1);
    const items = arr.map((el) => `${childTab}${serializeSqmString(el)}`);
    return `\n${tab}{\n${items.join(',\n')}\n${tab}}`;
  }
  const allPrimitives = arr.every(
    (el) => typeof el === 'number' || typeof el === 'string' || (el && el.kind === 'ident'),
  );
  if (allPrimitives) {
    const serialized = arr.map((el) => serializeSqmScalar(el));
    return `{${serialized.join(',')}}`;
  }
  const tab = '\t'.repeat(indentLevel);
  const childTab = '\t'.repeat(indentLevel + 1);
  const lines = arr.map((el) =>
    Array.isArray(el)
      ? `${childTab}${serializeSqmArray(el, indentLevel + 1)}`
      : `${childTab}${serializeSqmScalar(el)}`,
  );
  return `\n${tab}{\n${lines.join(',\n')}\n${tab}}`;
}

function serializeSqmScalar(val) {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? String(val) : '0';
  }
  if (typeof val === 'string') {
    return serializeSqmString(val);
  }
  if (val && typeof val === 'object' && val.kind === 'ident') {
    return sanitizeNoEmDash(val.value);
  }
  return serializeSqmString(String(val ?? ''));
}

export function serializeSqmDocument(block, indentLevel = 0) {
  const tab = '\t'.repeat(indentLevel);
  const lines = [];

  for (const entry of block.entries) {
    if (entry.kind === 'forward') {
      lines.push(`${tab}class ${entry.name};`);
      continue;
    }
    if (entry.kind === 'class') {
      lines.push(`${tab}class ${entry.name}`);
      lines.push(`${tab}{`);
      if (entry.block.entries.length > 0) {
        lines.push(serializeSqmDocument(entry.block, indentLevel + 1));
      }
      lines.push(`${tab}};`);
      continue;
    }
    if (entry.kind === 'prop') {
      const lhs = entry.isArray ? `${entry.key}[]` : entry.key;
      const rhs = Array.isArray(entry.value)
        ? serializeSqmArray(entry.value, indentLevel)
        : serializeSqmScalar(entry.value);
      lines.push(`${tab}${lhs}=${rhs};`);
    }
  }

  return lines.join('\n');
}

// ============================================================================
// AST Helpers & Builders
// ============================================================================

export function getProp(block, key) {
  return block.entries.find((e) => e.kind === 'prop' && e.key === key)?.value;
}

export function setProp(block, key, value, isArray = false) {
  const existing = block.entries.find((e) => e.kind === 'prop' && e.key === key);
  if (existing) {
    existing.value = value;
    existing.isArray = isArray;
  } else {
    block.entries.push({ kind: 'prop', key, isArray, value });
  }
}

export function getClass(block, name) {
  return block.entries.find((e) => e.kind === 'class' && e.name === name)?.block;
}

export function setClass(block, name, childBlock) {
  const existing = block.entries.find((e) => e.kind === 'class' && e.name === name);
  if (existing) {
    existing.block = childBlock;
  } else {
    block.entries.push({ kind: 'class', name, block: childBlock });
  }
}

export function prop(key, value, isArray = false) {
  return { kind: 'prop', key, isArray, value };
}

export function cls(name, entries) {
  return { kind: 'class', name, block: { kind: 'block', entries } };
}

export function makeBlock(entries) {
  return { kind: 'block', entries };
}

function getEntityItems(containerBlock) {
  if (!containerBlock) return [];
  return containerBlock.entries
    .filter((e) => e.kind === 'class' && /^Item\d+$/.test(e.name))
    .map((e) => e.block);
}

function setEntityItems(containerBlock, itemBlocks) {
  containerBlock.entries = containerBlock.entries.filter(
    (e) =>
      !(e.kind === 'prop' && e.key === 'items') &&
      !(e.kind === 'class' && /^Item\d+$/.test(e.name)),
  );
  containerBlock.entries.unshift(prop('items', itemBlocks.length));
  itemBlocks.forEach((itemBlock, idx) => {
    containerBlock.entries.push({ kind: 'class', name: `Item${idx}`, block: itemBlock });
  });
}

export function cloneAst(node) {
  return structuredClone(node);
}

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
// Layer Stripping, Renaming & Crew Group Generation
// ============================================================================

function stripGroupsAndEmptyPnjLayers(layerBlock, isTopLevelRoom = false) {
  const dt = getProp(layerBlock, 'dataType');
  if (dt === 'Group') {
    return null;
  }

  if (dt === 'Object' && getProp(layerBlock, 'type') === 'I_HMG_02_high_F') {
    let attrsBlock = getClass(layerBlock, 'Attributes');
    if (!attrsBlock) {
      attrsBlock = makeBlock([]);
      setClass(layerBlock, 'Attributes', attrsBlock);
    }
    setProp(attrsBlock, 'disableSimulation', 1);

    let customAttrsBlock = getClass(layerBlock, 'CustomAttributes');
    if (!customAttrsBlock) {
      customAttrsBlock = makeBlock([prop('nAttributes', 0)]);
      setClass(layerBlock, 'CustomAttributes', customAttrsBlock);
    }

    const attrEntries = customAttrsBlock.entries.filter(
      (e) => e.kind === 'class' && /^Attribute\d+$/.test(e.name),
    );
    const existingAllowDamage = attrEntries.find(
      (e) => getProp(e.block, 'property') === 'allowDamage',
    );
    if (existingAllowDamage) {
      const valBlock = getClass(existingAllowDamage.block, 'Value');
      const dataBlock = valBlock ? getClass(valBlock, 'data') : null;
      if (dataBlock) {
        setProp(dataBlock, 'singleType', 'BOOL');
        setProp(dataBlock, 'value', 0);
      }
    } else {
      const nextIdx = attrEntries.length;
      const allowDamageAttr = cls(`Attribute${nextIdx}`, [
        prop('property', 'allowDamage'),
        prop('expression', '_this allowdamage _value;'),
        cls('Value', [
          cls('data', [
            prop('singleType', 'BOOL'),
            prop('value', 0),
          ]),
        ]),
      ]);
      customAttrsBlock.entries = customAttrsBlock.entries.filter(
        (e) => !(e.kind === 'prop' && e.key === 'nAttributes'),
      );
      customAttrsBlock.entries.push(allowDamageAttr);
      setProp(customAttrsBlock, 'nAttributes', nextIdx + 1);
    }
    return layerBlock;
  }

  if (dt === 'Layer') {
    const rawName = sanitizeNoEmDash(String(getProp(layerBlock, 'name') ?? ''));
    const nextName = isTopLevelRoom ? FRENCH_TO_ENGLISH_LAYERS[rawName] ?? rawName : rawName;
    setProp(layerBlock, 'name', nextName);

    const entitiesBlock = getClass(layerBlock, 'Entities');
    if (entitiesBlock) {
      const kept = [];
      for (const child of getEntityItems(entitiesBlock)) {
        const cleaned = stripGroupsAndEmptyPnjLayers(child, false);
        if (cleaned) kept.push(cleaned);
      }
      if (kept.length > 0) {
        setEntityItems(entitiesBlock, kept);
      } else {
        layerBlock.entries = layerBlock.entries.filter(
          (e) => !(e.kind === 'class' && e.name === 'Entities'),
        );
        if (/^PNJ/i.test(nextName)) {
          return null;
        }
      }
    } else if (/^PNJ/i.test(nextName)) {
      return null;
    }
  }

  return layerBlock;
}

function buildInventoryClass(inv) {
  const entries = [];

  if (inv.primaryWeapon) {
    entries.push(
      cls('primaryWeapon', [
        prop('name', inv.primaryWeapon.name),
        cls('primaryMuzzleMag', [
          prop('name', inv.primaryWeapon.magazine),
          prop('ammoLeft', inv.primaryWeapon.ammoLeft),
        ]),
      ]),
    );
  }

  if (inv.handgun) {
    entries.push(
      cls('handgun', [
        prop('name', inv.handgun.name),
        cls('primaryMuzzleMag', [
          prop('name', inv.handgun.magazine),
          prop('ammoLeft', inv.handgun.ammoLeft),
        ]),
      ]),
    );
  }

  const uniformEntries = [prop('typeName', inv.uniform), prop('isBackpack', 0)];
  if (inv.handgun && inv.handgun.magCount > 0) {
    uniformEntries.push(
      cls('MagazineCargo', [
        prop('items', 1),
        cls('Item0', [
          prop('name', inv.handgun.magazine),
          prop('count', inv.handgun.magCount),
          prop('ammoLeft', inv.handgun.ammoLeft),
        ]),
      ]),
    );
  }
  entries.push(cls('uniform', uniformEntries));

  if (inv.vest) {
    const vestEntries = [prop('typeName', inv.vest), prop('isBackpack', 0)];
    if (inv.primaryWeapon && inv.primaryWeapon.magCount > 0) {
      vestEntries.push(
        cls('MagazineCargo', [
          prop('items', 1),
          cls('Item0', [
            prop('name', inv.primaryWeapon.magazine),
            prop('count', inv.primaryWeapon.magCount),
            prop('ammoLeft', inv.primaryWeapon.ammoLeft),
          ]),
        ]),
      );
    }
    entries.push(cls('vest', vestEntries));
  }

  entries.push(prop('map', 'ItemMap'));
  entries.push(prop('compass', 'ItemCompass'));
  entries.push(prop('watch', 'ItemWatch'));
  if (inv.headgear) {
    entries.push(prop('headgear', inv.headgear));
  }
  if (inv.goggles) {
    entries.push(prop('goggles', inv.goggles));
  }

  return cls('Inventory', entries);
}

function buildWaypointBlock(wpHhd, wpType) {
  const wpVrPos = toVrPosition(wpHhd);
  const wpAtlOffset = wpVrPos[1] > 5.05 ? roundCoord(wpVrPos[1] - 5.0) : 0;
  const entries = [
    prop('dataType', 'Waypoint'),
    prop('position', wpVrPos, true),
    cls('Effects', []),
  ];
  if (wpType === 'Move') {
    entries.push(
      prop('speed', 'LIMITED'),
      prop('combat', 'SAFE'),
      prop('combatMode', 'BLUE'),
      prop('timeoutMin', 4),
      prop('timeoutMid', 6),
      prop('timeoutMax', 8),
    );
  }
  entries.push(
    prop('showWP', 'NEVER'),
    prop('id', 0),
    prop('type', wpType),
    prop('atlOffset', wpAtlOffset),
  );
  return makeBlock(entries);
}

function buildCrewGroupBlock(member) {
  const vrPos = toVrPosition(member.hhdPos);
  const yawRad = roundCoord((member.yawDeg * Math.PI) / 180);
  const unitFlags = 3;
  const unitAtlOffset = roundCoord(vrPos[1] - 5.0);

  const attrEntries = [
    prop('name', member.id),
    prop('description', member.description),
  ];
  if (member.rank) {
    attrEntries.push(prop('rank', member.rank));
  }
  if (member.isPlayer) {
    attrEntries.push(prop('isPlayer', 1));
  }
  if (member.isPlayable) {
    attrEntries.push(prop('isPlayable', 1));
  }
  attrEntries.push(prop('init', ''));
  attrEntries.push(buildInventoryClass(member.inventory));

  const customAttrs = [
    cls('Attribute0', [
      prop('property', 'allowDamage'),
      prop('expression', '_this allowdamage _value;'),
      cls('Value', [
        cls('data', [
          prop('singleType', 'BOOL'),
          prop('value', 0),
        ]),
      ]),
    ]),
  ];

  if (member.face) {
    customAttrs.push(
      cls('Attribute1', [
        prop('property', 'face'),
        prop('expression', '_this setface _value;'),
        cls('Value', [
          cls('data', [
            prop('singleType', 'STRING'),
            prop('value', member.face),
          ]),
        ]),
      ]),
    );
  }

  customAttrs.push(prop('nAttributes', member.face ? 2 : 1));

  const unitEntries = [
    prop('dataType', 'Object'),
    cls('PositionInfo', [
      prop('position', vrPos, true),
      prop('angles', [0, yawRad, 0], true),
    ]),
    prop('side', member.side),
    prop('flags', unitFlags),
    cls('Attributes', attrEntries),
    prop('id', 0),
    prop('type', member.unitClass),
    prop('atlOffset', unitAtlOffset),
    cls('CustomAttributes', customAttrs),
  ];

  const groupEntities = [makeBlock(unitEntries)];

  if (member.waypoints && member.waypoints.length >= 2) {
    for (const wpHhd of member.waypoints) {
      groupEntities.push(buildWaypointBlock(wpHhd, 'Move'));
    }
    groupEntities.push(buildWaypointBlock(member.waypoints[0], 'Cycle'));
  }

  const groupEntitiesBlock = makeBlock([]);
  setEntityItems(groupEntitiesBlock, groupEntities);

  return makeBlock([
    prop('dataType', 'Group'),
    prop('side', member.side),
    { kind: 'class', name: 'Entities', block: groupEntitiesBlock },
    cls('Attributes', [prop('combatMode', 'BLUE'), prop('behaviour', 'SAFE')]),
    prop('id', 0),
    prop('atlOffset', 0),
  ]);
}

function buildLayerBlock(layerName, childBlocks) {
  const entitiesBlock = makeBlock([]);
  setEntityItems(entitiesBlock, childBlocks);
  return makeBlock([
    prop('dataType', 'Layer'),
    prop('name', layerName),
    { kind: 'class', name: 'Entities', block: entitiesBlock },
    prop('id', 0),
    prop('atlOffset', 0),
  ]);
}

export function buildAddonsMetaDataBlock(addonsList) {
  const listEntries = [prop('items', addonsList.length)];
  addonsList.forEach((addonName, idx) => {
    listEntries.push(
      cls(`Item${idx}`, [
        prop('className', addonName),
        prop('name', addonName),
      ]),
    );
  });
  return makeBlock([cls('List', listEntries)]);
}

function buildSgcCrewTasksSqf() {
  const taskMap = {};
  for (const member of SGC_ALL_CREW) {
    const isPatrol = Boolean(member.waypoints && member.waypoints.length >= 2);
    taskMap[member.id] = [
      member.role,
      member.taskAnim,
      member.face ?? '',
      isPatrol,
      member.inventory.uniform,
      member.inventory.goggles ?? '',
      member.displayName ?? '',
      member.firstName ?? '',
      member.lastName ?? '',
      member.rank ?? '',
    ];
  }
  return [
    '// Generated by scripts/build-sgc-hub-master.mjs (Cattle, Not Pets)',
    '// Maps vehicleVarName -> [role, taskAnim, faceClass, isPatrol, uniformClass, gogglesClass, displayName, firstName, lastName, rank] for fn_sgcAmbientCrew.sqf.',
    '',
    `SG2_SGC_CREW_TASKS = ${toSqfValue(taskMap, 0)};`,
    '',
  ].join('\n');
}

function buildMasterInitSqf() {
  return [
    '// Generated by scripts/build-sgc-hub-master.mjs (Cattle, Not Pets)',
    '// Initializes Living SGC Hub ambient crew identities, station animations, indoor patrols, and ambience.',
    '',
    'call compile preprocessFileLineNumbers "functions\\fn_sgcAmbientCrew.sqf";',
    'call compile preprocessFileLineNumbers "sgc_crew_tasks.sqf";',
    '',
    'if (isServer) then {',
    '    [] call SG2_fnc_initSgcAmbientCrew;',
    '    [] spawn SG2_fnc_initSgcHibernation;',
    '};',
    '',
    'if (hasInterface) then {',
    '    [] call SG2_fnc_initPlayerMovement;',
    '    [] call SG2_fnc_initStoryCrewNameplates;',
    '    [] spawn SG2_fnc_startSgcAmbience;',
    '    [] spawn SG2_fnc_initSgcLighting;',
    '};',
    '',
  ].join('\n');
}

function buildMasterDescriptionExt() {
  const identityClasses = SGC_STORY_CREW.map((member) => {
    const idSuffix = member.id.replace(/^(?:sg2_|npc_)/, '');
    const className = `sg2_id_${idSuffix}`;
    const displayName = sanitizeNoEmDash(member.displayName ?? member.description);
    const face = sanitizeNoEmDash(member.face ?? 'Default');
    const glasses = sanitizeNoEmDash(member.inventory.goggles ?? 'None');
    const speaker = member.gender === 'female' ? 'NoVoice' : 'Male01ENG';
    return [
      `    class ${className}`,
      '    {',
      `        name = ${escapeSqfString(displayName)};`,
      `        face = ${escapeSqfString(face)};`,
      `        glasses = ${escapeSqfString(glasses)};`,
      `        speaker = ${escapeSqfString(speaker)};`,
      '        pitch = 1.0;',
      '    };',
    ].join('\n');
  });

  return [
    '// Generated by scripts/build-sgc-hub-master.mjs (Cattle, Not Pets)',
    '',
    'author = "Stargate SG-2";',
    'onLoadName = "SGC Hub Master Template";',
    'briefingName = "SG2: SGC Hub Master";',
    'onLoadMission = "Cheyenne Mountain Complex (Levels 27 & 28)";',
    '',
    'class Header',
    '{',
    '    gameType = Coop;',
    '    minPlayers = 1;',
    '    maxPlayers = 4;',
    '};',
    '',
    'respawn = 3;',
    'respawnDelay = 5;',
    'disabledAI = 0;',
    'enableDebugConsole = 1;',
    '',
    'class CfgIdentities',
    '{',
    ...identityClasses,
    '};',
    '',
  ].join('\n');
}

export function buildCompositionHeaderSqe(addonsList) {
  const block = makeBlock([
    prop('version', 54),
    prop('name', 'SG2_SGC_Hub_Master'),
    prop('author', 'Stargate SG-2'),
    prop('category', 'SG2_SGC_Hub'),
    prop('requiredAddons', [...addonsList], true),
  ]);
  return `${serializeSqmDocument(block, 0)}\n`;
}

// ============================================================================
// Furniture Clearance Audit (Zero Standing on Tables / Prop Collisions)
// ============================================================================

const AUDIT_BLOCKING_PROP_RE =
  /(?:table|desk|crate|cabinet|server|rack|console|computer|box|workbench)/i;
const AUDIT_CHAIR_PROP_RE = /chair/i;
const AUDIT_IGNORED_SURFACE_RE = /(?:tableware|waterpurificationtablets|tablet_02)/i;
const SUPPORTED_SEAT_CHAIRS = new Set([
  'Land_CampingChair_V2_F',
  'Land_ChairPlastic_F',
  'Land_ChairWood_F',
]);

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

// ============================================================================
// Main Master Builder
// ============================================================================

export function buildSgcHubMaster(options = {}) {
  const rootDir = options.rootDir ?? process.cwd();
  const hhdDir = options.hhdDir ?? DEFAULT_HHD_MOD_DIR;
  const armaDocsDir = options.armaDocsDir ?? DEFAULT_ARMA_DOCS_DIR;
  const syncDocs = options.syncDocs ?? true;

  const rosterErrors = validateSgcAmbientRoster();
  if (rosterErrors.length > 0) {
    throw new Error(`Roster validation failed:\n${rosterErrors.map((e) => `  - ${e}`).join('\n')}`);
  }

  const hhdHeaderPath = path.join(hhdDir, 'header.sqe');
  const hhdCompPath = path.join(hhdDir, 'composition.sqe');
  const headerAst = parseSqmDocument(fs.readFileSync(hhdHeaderPath, 'utf8'), hhdHeaderPath);
  const compAst = parseSqmDocument(fs.readFileSync(hhdCompPath, 'utf8'), hhdCompPath);

  const headerAddons = getProp(headerAst, 'requiredAddons') ?? [];
  const dedupedAddons = [];
  const seenAddonLower = new Set();
  for (const addon of [...headerAddons, ...EXTRA_REQUIRED_ADDONS]) {
    const cleanAddon = sanitizeNoEmDash(String(addon));
    const lower = cleanAddon.toLowerCase();
    if (!seenAddonLower.has(lower)) {
      seenAddonLower.add(lower);
      dedupedAddons.push(cleanAddon);
    }
  }

  // Extract HHD's 20 room layers from nested SCG_FULL_V0.1 wrappers
  const outerItems = getClass(compAst, 'items');
  const l1Layer = getEntityItems(outerItems)[0];
  const l1Entities = getClass(l1Layer, 'Entities');
  const l2Layer = getEntityItems(l1Entities)[0];
  const rawRoomLayers = getEntityItems(getClass(l2Layer, 'Entities'));

  const clearanceViolations = auditFurnitureClearance({ roomLayers: rawRoomLayers });
  if (clearanceViolations.length > 0) {
    throw new Error(
      `Furniture clearance audit failed:\n${clearanceViolations.map((e) => `  - ${e}`).join('\n')}`,
    );
  }

  const englishRoomLayers = [];
  for (const rawRoom of rawRoomLayers) {
    const cleanedRoom = stripGroupsAndEmptyPnjLayers(cloneAst(rawRoom), true);
    if (cleanedRoom) {
      shiftBlockPositions(cleanedRoom, [
        VR_ANCHOR_SHIFT.dx,
        VR_ANCHOR_SHIFT.dy,
        VR_ANCHOR_SHIFT.dz,
      ]);
      englishRoomLayers.push(cleanedRoom);
    }
  }

  const archLayer = buildLayerBlock('SGC_Hub_Architecture', englishRoomLayers);
  const storyLayer = buildLayerBlock(
    'SG2_Story_Crew',
    SGC_STORY_CREW.map((m) => buildCrewGroupBlock(m)),
  );

  const subLayerOrder = [
    'Military_Station',
    'Military_Patrols',
    'Scientists_LabCoat',
    'Civilians_SmartCasual',
  ];
  const ambientSubLayers = subLayerOrder.map((subName) =>
    buildLayerBlock(
      subName,
      SGC_AMBIENT_STAFF.filter((m) => m.subLayer === subName).map((m) => buildCrewGroupBlock(m)),
    ),
  );
  const ambientLayer = buildLayerBlock('SG2_Ambient_Staff', ambientSubLayers);

  const missionEntities = makeBlock([]);
  setEntityItems(missionEntities, [archLayer, storyLayer, ambientLayer]);

  const idState = { nextId: 1 };
  const maxId = reindexEntitiesAndIds(missionEntities, idState);

  const missionSqmAst = makeBlock([
    prop('version', 54),
    cls('EditorData', [
      prop('moveGridStep', 1),
      prop('angleGridStep', 0.2617994),
      prop('scaleGridStep', 1),
      prop('autoGroupingDist', 10),
      prop('toggles', 1),
      cls('ItemIDProvider', [prop('nextID', maxId + 1)]),
      cls('MarkerIDProvider', [prop('nextID', 1)]),
      cls('Camera', [
        prop('pos', [2000, 22, 1955], true),
        prop('dir', [0, -0.35, 0.9367], true),
        prop('up', [0, 0.9367, 0.35], true),
        prop('aside', [1, 0, 0], true),
      ]),
    ]),
    prop('binarizationWanted', 0),
    prop('sourceName', 'sgc_hub_master'),
    prop('addons', dedupedAddons, true),
    { kind: 'class', name: 'AddonsMetaData', block: buildAddonsMetaDataBlock(dedupedAddons) },
    prop('randomSeed', 20260001),
    cls('ScenarioData', [
      prop('author', 'Stargate SG-2'),
      prop('overviewText', 'SGC Hub Master Template - Cheyenne Mountain Complex'),
      cls('Header', [
        prop('gameType', 'Coop'),
        prop('minPlayers', 1),
        prop('maxPlayers', 4),
      ]),
    ]),
    cls('Mission', [
      cls('Intel', [
        prop('briefingName', 'SG2: SGC Hub Master'),
        prop('overviewText', 'Editable SGC Hub Master Template with Living Base Crew'),
        prop('startWeather', 0.5),
        prop('startWind', 0),
        prop('startWaves', 0),
        prop('forecastWeather', 0.5),
        prop('forecastWind', 0),
        prop('forecastWaves', 0),
        prop('forecastLightnings', 0),
        prop('year', 1997),
        prop('month', 8),
        prop('day', 1),
        prop('hour', 22),
        prop('minute', 0),
        prop('startFogDecay', 0.014),
        prop('forecastFogDecay', 0.014),
      ]),
      { kind: 'class', name: 'Entities', block: missionEntities },
    ]),
  ]);

  const missionSqmText = `${serializeSqmDocument(missionSqmAst, 0)}\n`;

  // Build relative-offset composition.sqe centered around center[] = {2000, 5, 2000}
  const compCenter = [2000, 5, 2000];
  const compEntities = cloneAst(missionEntities);
  shiftBlockPositions(compEntities, [-compCenter[0], -compCenter[1], -compCenter[2]]);
  reindexEntitiesAndIds(compEntities, { nextId: 1 });

  const compSqeAst = makeBlock([
    prop('version', 54),
    prop('center', compCenter, true),
    { kind: 'class', name: 'items', block: compEntities },
  ]);
  const compSqeText = `${serializeSqmDocument(compSqeAst, 0)}\n`;
  const compHeaderText = buildCompositionHeaderSqe(dedupedAddons);

  const fnAmbientPath = path.join(rootDir, 'src/runtime/functions/fn_sgcAmbientCrew.sqf');
  const fnAmbientText = fs.readFileSync(fnAmbientPath, 'utf8');
  const crewTasksSqfText = buildSgcCrewTasksSqf();
  const initSqfText = buildMasterInitSqf();
  const descriptionExtText = buildMasterDescriptionExt();

  const filesToCheck = [
    ['mission.sqm', missionSqmText],
    ['composition.sqe', compSqeText],
    ['header.sqe', compHeaderText],
    ['init.sqf', initSqfText],
    ['description.ext', descriptionExtText],
    ['sgc_crew_tasks.sqf', crewTasksSqfText],
    ['functions/fn_sgcAmbientCrew.sqf', fnAmbientText],
  ];

  for (const [label, content] of filesToCheck) {
    if (content.includes('\u2014') || EM_DASH_ENTITY_RE.test(content)) {
      EM_DASH_ENTITY_RE.lastIndex = 0;
      throw new Error(`Em-dash violation detected in generated ${label}`);
    }
    EM_DASH_ENTITY_RE.lastIndex = 0;
    const syntaxErrors = validateSqfBracketBalance(content, label);
    if (syntaxErrors.length > 0) {
      throw new Error(`Bracket/quote balance failure in ${label}:\n${syntaxErrors.join('\n')}`);
    }
  }

  const missionOutDir = path.join(rootDir, 'build/sgc-hub/sgc_hub_master.VR');
  const compOutDir = path.join(rootDir, 'build/sgc-hub/compositions/SG2_SGC_Hub_Master');

  fs.rmSync(missionOutDir, { recursive: true, force: true });
  fs.mkdirSync(path.join(missionOutDir, 'functions'), { recursive: true });
  fs.writeFileSync(path.join(missionOutDir, 'mission.sqm'), missionSqmText, 'utf8');
  fs.writeFileSync(path.join(missionOutDir, 'init.sqf'), initSqfText, 'utf8');
  fs.writeFileSync(path.join(missionOutDir, 'description.ext'), descriptionExtText, 'utf8');
  fs.writeFileSync(path.join(missionOutDir, 'sgc_crew_tasks.sqf'), crewTasksSqfText, 'utf8');
  fs.writeFileSync(path.join(missionOutDir, 'functions/fn_sgcAmbientCrew.sqf'), fnAmbientText, 'utf8');

  fs.rmSync(compOutDir, { recursive: true, force: true });
  fs.mkdirSync(compOutDir, { recursive: true });
  fs.writeFileSync(path.join(compOutDir, 'composition.sqe'), compSqeText, 'utf8');
  fs.writeFileSync(path.join(compOutDir, 'header.sqe'), compHeaderText, 'utf8');

  let copiedMissionToDocs = false;
  let copiedCompToDocs = false;
  if (syncDocs) {
    const docsMissionsParent = path.join(armaDocsDir, 'missions');
    if (fs.existsSync(docsMissionsParent)) {
      const docsMissionTarget = path.join(docsMissionsParent, 'sgc_hub_master.VR');
      fs.rmSync(docsMissionTarget, { recursive: true, force: true });
      fs.cpSync(missionOutDir, docsMissionTarget, { recursive: true });
      copiedMissionToDocs = true;
    }

    const docsCompsParent = path.join(armaDocsDir, 'compositions');
    if (fs.existsSync(docsCompsParent)) {
      const docsCompTarget = path.join(docsCompsParent, 'SG2_SGC_Hub_Master');
      fs.rmSync(docsCompTarget, { recursive: true, force: true });
      fs.cpSync(compOutDir, docsCompTarget, { recursive: true });
      copiedCompToDocs = true;
    }
  }

  const sgaBase = findEntityByType(missionEntities, 'sga_sgc_base');
  const sgaBasePos = sgaBase ? getProp(getClass(sgaBase, 'PositionInfo'), 'position') : null;
  const counts = countEntitiesSummary(missionEntities);

  return {
    missionOutDir,
    compOutDir,
    copiedMissionToDocs,
    copiedCompToDocs,
    addonsCount: dedupedAddons.length,
    maxId,
    nextId: maxId + 1,
    sgaBasePos,
    roomLayerCount: englishRoomLayers.length,
    storyCrewCount: SGC_STORY_CREW.length,
    ambientStaffCount: SGC_AMBIENT_STAFF.length,
    counts,
  };
}

const isMainEntry =
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href;

if (isMainEntry) {
  try {
    const summary = buildSgcHubMaster();
    console.log(
      `[sgc:build-master] Built sgc_hub_master.VR (${summary.roomLayerCount} room layers, ` +
        `${summary.storyCrewCount} story crew, ${summary.ambientStaffCount} ambient NPCs, ` +
        `${summary.counts.objects} total objects, ${summary.counts.waypoints} waypoints, ` +
        `maxId=${summary.maxId}, addons=${summary.addonsCount}, ` +
        `sga_sgc_base=${JSON.stringify(summary.sgaBasePos)}, ` +
        `docsSync={mission:${summary.copiedMissionToDocs}, comp:${summary.copiedCompToDocs}})`,
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[sgc:build-master] ERROR: ${msg}`);
    process.exit(1);
  }
}
