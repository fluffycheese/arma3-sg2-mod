/**
 * Layer stripping, crew group SQM AST builders, and SGC Hub Master mission file emitters.
 */

import {
  SGC_ALL_CREW,
  SGC_STORY_CREW,
  roundCoord,
  toVrPosition,
} from '../../src/compiler/sgc-hub-roster.ts';
import { escapeSqfString, toSqfValue } from '../../src/compiler/sqf-codegen.ts';
import { FRENCH_TO_ENGLISH_LAYERS, sanitizeNoEmDash } from './data-tables.mjs';
import {
  cls,
  getClass,
  getEntityItems,
  getProp,
  makeBlock,
  prop,
  serializeSqmDocument,
  setClass,
  setEntityItems,
  setProp,
} from './sqm-ast.mjs';

const STATIC_NO_SIM_PROP_TYPES = new Set([
  'I_HMG_02_high_F',
  'Land_CampingChair_V2_F',
  'Land_OfficeChair_01_F',
  'Land_TentLamp_01_suspended_F',
  'Land_FlatTV_01_F',
  'Land_Device_disassembled_F',
]);

export function stripGroupsAndEmptyPnjLayers(layerBlock, isTopLevelRoom = false) {
  const dt = getProp(layerBlock, 'dataType');
  if (dt === 'Group') {
    return null;
  }

  if (dt === 'Object' && STATIC_NO_SIM_PROP_TYPES.has(getProp(layerBlock, 'type'))) {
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

export function buildCrewGroupBlock(member) {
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

export function buildLayerBlock(layerName, childBlocks) {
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

export function buildSgcCrewTasksSqf() {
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

export function buildMasterInitSqf() {
  return [
    '// Generated by scripts/build-sgc-hub-master.mjs (Cattle, Not Pets)',
    '// Initializes Living SGC Hub ambient crew identities, station animations, indoor patrols, and ambience.',
    '',
    'call compile preprocessFileLineNumbers "functions\\fn_interiorManager.sqf";',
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

export function buildMasterDescriptionExt() {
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
