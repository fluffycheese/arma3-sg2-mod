/**
 * Builds the standalone playable Abydos Prototype Sandbox mission at
 * build/missions/abydos_sandbox.jsp_dunes/ (and syncs to Proton Eden missions/ if present).
 *
 * Usage: node scripts/build-abydos-sandbox.mjs [--out-dir <path>] [--no-docs]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  DEFAULT_ARMA_DOCS_DIR,
  buildAddonsMetaDataBlock,
  cls,
  makeBlock,
  prop,
  reindexEntitiesAndIds,
  sanitizeNoEmDash,
  serializeSqmDocument,
} from './build-sgc-hub-master.mjs';
import { validateSqfBracketBalance } from '../src/compiler/sqf-codegen.ts';
import {
  applyTerrainPads,
  createFlatFallbackHeightmap,
  loadWrpHeightmapFromPbo,
  resolveGreatDunesPboPath,
  validateTerrainPads,
} from './wrp-heightmap.mjs';
import {
  getPropBounds,
  isInfantryOrNonPropClass,
  loadP3dBoundsCache,
} from './p3d-bounds.mjs';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_REPO_ROOT = path.resolve(SCRIPT_DIR, '..');

export const SANDBOX_MISSION_NAME = 'abydos_sandbox.jsp_dunes';

export const SANDBOX_REQUIRED_ADDONS = [
  'A3_Characters_F',
  'A3_Weapons_F',
  'A3_Structures_F_Items_Electronics',
  'A3_Modules_F',
  'A3_Ui_F',
  'jsp_dunes',
  'sga_sgc_base',
  'sga_dhd',
  'sga_sgc_units',
  'sga_jaffa',
  'KN7_Common',
  'Medieval_mod_props',
  'WL_MAP_PROPS',
  'stargateProps_wl',
  'SGA_EGYPT_STRUCTURE_SAND',
  'SG_DeathGlider_pat',
  'jbad_Rocks',
  'Jbad_afghan_houses',
  'TRYK_Uniform',
  'TRYK_Shemaghs',
  'xs_female_xs_f_base',
  'CUP_Weapons_MP5',
  'CUP_Weapons_M9',
  'CUP_Weapons_M16',
  'CUP_Weapons_M249',
];

// Coordinates in Arma 3 SQM format: [X_east, localY_atl, Z_north]
// Build step stamps exact jsp_dunes.wrp ASL elevations + atlOffsets onto every entity.
const SGC_BASE_POS = [390, 0, 170];
const SGC_GATE_POS = [SGC_BASE_POS[0] - 11.91, 0.01, SGC_BASE_POS[2] - 11.09];
const SGC_CONSOLE_POS = [SGC_BASE_POS[0] - 9.5, 0.05, SGC_BASE_POS[2] - 3.5];

// Flat SE desert basin cluster on Great Dunes (span 1.8m..6.3m instead of 18 deg dunes)
const PYRAMID_POS = [7040, 0, 410];
const OFFWORLD_GATE_POS = [PYRAMID_POS[0], 0, PYRAMID_POS[2] + 135];
const ABYDOS_DHD_POS = [OFFWORLD_GATE_POS[0] + 4, 0, OFFWORLD_GATE_POS[2] + 9];

const CAMP_CENTER = [7100, 0, 710];
const NAGADA_CENTER = [7220, 0, 1070];
const QUARRY_CENTER = [6740, 0, 530];

// Declarative cosine-feathered Terrain Pads (setTerrainHeight) for flat compound POIs.
// Max height delta against raw jsp_dunes.wrp terrain is strictly <= 4.0m.
export const ABYDOS_SANDBOX_TERRAIN_PADS = [
  { id: 'pad_sgc_hub', center: [390, 170], flatRadius: 48, blendRadius: 20, targetAsl: 79.0 },
  { id: 'pad_pyramid_gate', center: [7040, 475], flatRadius: 112, blendRadius: 28, targetAsl: 167.5 },
  { id: 'pad_camp', center: [7100, 710], flatRadius: 34, blendRadius: 18, targetAsl: 170.35 },
  { id: 'pad_nagada', center: [7220, 1070], flatRadius: 56, blendRadius: 24, targetAsl: 177.7 },
  { id: 'pad_quarry_vault', center: [6755, 530], flatRadius: 42, blendRadius: 22, targetAsl: 169.2 },
];

// Per-classname footprint seating and terrain-normal alignment profiles.
// Build step always adds exact P3D boundingCenter.y (+ originFloorOffset) so PositionInfo.position[1]
// matches Arma 3 Eden getPosWorld.y. Sinks are modest to avoid burying doorways or low props.
const PROP_ANCHOR_PROFILES = {
  Land_KN7_Abydos_Pyramid: { mode: 'ground', sink: 0.25 },
  sga_temple_large_ruin_sand: { mode: 'ground', sink: 0.15 },
  sga_egypt_ruins_gate_sand: { mode: 'ground', sink: 0.1 },
  sga_egypt_ruin_wall_sand: { mode: 'ground', sink: 0.1 },
  Land_jbad_House_1: { mode: 'ground', sink: 0.08 },
  Land_jbad_House3: { mode: 'ground', sink: 0.08 },
  Land_jbad_House5: { mode: 'ground', sink: 0.08 },
  Land_jbad_House6: { mode: 'ground', sink: 0.08 },
  Land_jbad_Boulder_06_Cave: { mode: 'minRect', r: 6, sink: 0.35 },
  Land_jbad_Boulder_01: { mode: 'minRect', r: 4.5, sink: 0.3 },
  WL_BigTent_Brown: { mode: 'ground', sink: 0.05 },
  wl_lowTent_Brown: { mode: 'ground', sink: 0.05 },
  Tent_carpet1: { mode: 'ground', sink: 0.01 },
  Naquida_Crate_wl: { mode: 'align', sink: 0.01 },
  Land_jbad_stone_05: { mode: 'align', sink: 0.05 },
  sga_egypt_temple_stones_sand: { mode: 'align', sink: 0.04 },
  SG_DeathGlider_heli: { mode: 'align', sink: 0.0 },
  sga_egypt_ruin_column_sand: { mode: 'ground', sink: 0.08 },
  Land_jbad_Boulder_01B: { mode: 'ground', sink: 0.1 },
  Land_jbad_Boulder_01C: { mode: 'ground', sink: 0.1 },
  Medieval_well: { mode: 'ground', sink: 0.02 },
  sga_gate_orbital: { mode: 'ground', sink: 0.05 },
  sga_dhd_simple: { mode: 'ground', sink: 0.02 },
};

function round4(n) {
  return Number(n.toFixed(4));
}

function getBlockProp(block, key) {
  return block.entries.find((e) => e.kind === 'prop' && e.key === key) ?? null;
}

function getBlockClass(block, name) {
  return block.entries.find((e) => e.kind === 'class' && e.name === name)?.block ?? null;
}

function stampTerrainHeightsOnBlock(
  block,
  getTargetAsl,
  heightmap,
  boundsCache,
  useProfiles = true,
) {
  if (!block || !Array.isArray(block.entries)) return;

  const dataTypeProp = getBlockProp(block, 'dataType');
  const dataType = dataTypeProp ? dataTypeProp.value : null;

  if (dataType === 'Object') {
    const posInfo = getBlockClass(block, 'PositionInfo');
    const posProp = posInfo ? getBlockProp(posInfo, 'position') : null;
    if (posProp && Array.isArray(posProp.value) && posProp.value.length === 3) {
      const [x, localY, z] = posProp.value;
      const typeProp = getBlockProp(block, 'type');
      const className = typeProp ? typeProp.value : '';
      const profile = useProfiles && className ? PROP_ANCHOR_PROFILES[className] : null;
      const groundAsl = heightmap.getHeight(x, z);
      let targetOriginAsl;

      if (profile && profile.mode === 'minRect') {
        targetOriginAsl = round4(heightmap.getMinHeightInRect(x, z, profile.r, 3) - profile.sink + localY);
      } else if (profile && profile.mode === 'align') {
        targetOriginAsl = round4(groundAsl - profile.sink + localY);
        const anglesProp = getBlockProp(posInfo, 'angles');
        if (anglesProp && Array.isArray(anglesProp.value) && anglesProp.value.length === 3) {
          anglesProp.value = heightmap.getSurfacePitchRoll(x, z, anglesProp.value[1], 2);
        }
      } else if (profile && profile.mode === 'ground') {
        targetOriginAsl = round4(groundAsl - profile.sink + localY);
      } else {
        targetOriginAsl = round4(getTargetAsl(x, localY, z));
      }

      const bounds =
        className && !isInfantryOrNonPropClass(className)
          ? getPropBounds(className, boundsCache)
          : null;
      const worldOffset = bounds ? bounds.bcY + (bounds.originFloorOffset ?? 0) : 0;
      const worldY = round4(targetOriginAsl + worldOffset);
      const atlY = round4(targetOriginAsl - groundAsl);

      posProp.value = [x, worldY, z];
      const atlProp = getBlockProp(block, 'atlOffset');
      if (atlProp) atlProp.value = atlY;
    }
    return;
  }

  if (dataType === 'Trigger' || dataType === 'Waypoint' || dataType === 'Marker') {
    const posProp = getBlockProp(block, 'position');
    if (posProp && Array.isArray(posProp.value) && posProp.value.length === 3) {
      const [x, localY, z] = posProp.value;
      const groundAsl = heightmap.getHeight(x, z);
      const aslY = round4(getTargetAsl(x, localY, z));
      const atlY = round4(aslY - groundAsl);
      posProp.value = [x, aslY, z];
      const atlProp = getBlockProp(block, 'atlOffset');
      if (atlProp) atlProp.value = atlY;
    }
    return;
  }

  for (const entry of block.entries) {
    if (entry.kind === 'class') {
      stampTerrainHeightsOnBlock(entry.block, getTargetAsl, heightmap, boundsCache, useProfiles);
    }
  }
}

function buildWeaponClass(slotName, spec) {
  return cls(slotName, [
    prop('name', spec.name),
    cls('primaryMuzzleMag', [
      prop('name', spec.magazine),
      prop('ammoLeft', spec.ammoLeft),
    ]),
  ]);
}

function buildCargoList(className, entries, includeAmmoLeft) {
  if (!entries || entries.length === 0) {
    return null;
  }
  const children = [prop('items', entries.length)];
  entries.forEach((entry, idx) => {
    const itemProps = [prop('name', entry.name), prop('count', entry.count)];
    if (includeAmmoLeft) {
      itemProps.push(prop('ammoLeft', entry.ammoLeft));
    }
    children.push(cls(`Item${idx}`, itemProps));
  });
  return cls(className, children);
}

function buildContainerClass(slotName, spec) {
  const entries = [
    prop('typeName', spec.typeName),
    prop('isBackpack', spec.isBackpack ? 1 : 0),
  ];
  const itemCargo = buildCargoList('ItemCargo', spec.items, false);
  if (itemCargo) {
    entries.push(itemCargo);
  }
  const magCargo = buildCargoList('MagazineCargo', spec.magazines, true);
  if (magCargo) {
    entries.push(magCargo);
  }
  return cls(slotName, entries);
}

function buildInventoryClass(inv) {
  const entries = [];
  if (inv.primaryWeapon) {
    entries.push(buildWeaponClass('primaryWeapon', inv.primaryWeapon));
  }
  if (inv.handgun) {
    entries.push(buildWeaponClass('handgun', inv.handgun));
  }
  if (inv.uniform) {
    entries.push(buildContainerClass('uniform', inv.uniform));
  }
  if (inv.vest) {
    entries.push(buildContainerClass('vest', inv.vest));
  }
  if (inv.backpack) {
    entries.push(buildContainerClass('backpack', inv.backpack));
  }
  if (inv.map) entries.push(prop('map', inv.map));
  if (inv.compass) entries.push(prop('compass', inv.compass));
  if (inv.watch) entries.push(prop('watch', inv.watch));
  if (inv.radio) entries.push(prop('radio', inv.radio));
  if (inv.headgear) entries.push(prop('headgear', inv.headgear));
  if (inv.goggles) entries.push(prop('goggles', inv.goggles));
  return cls('Inventory', entries);
}

function buildUnitBlock(spec) {
  const attrEntries = [
    prop('name', spec.varName),
    prop('rank', spec.rank ?? 'PRIVATE'),
  ];
  if (spec.description) {
    attrEntries.push(prop('description', spec.description));
  }
  if (spec.isPlayer) {
    attrEntries.push(prop('isPlayer', 1));
  }
  if (spec.isPlayable) {
    attrEntries.push(prop('isPlayable', 1));
  }
  attrEntries.push(prop('init', spec.init ?? ''));
  if (spec.inventory) {
    attrEntries.push(buildInventoryClass(spec.inventory));
  }

  const blockEntries = [
    prop('dataType', 'Object'),
    cls('PositionInfo', [
      prop('position', [...spec.position], true),
      prop('angles', [...(spec.angles ?? [0, 0, 0])], true),
    ]),
    prop('side', spec.side),
    prop('flags', spec.flags ?? 5),
    cls('Attributes', attrEntries),
    prop('id', 0),
    prop('type', spec.type),
    prop('atlOffset', spec.atlOffset ?? 0),
  ];

  if (spec.face) {
    blockEntries.push(
      cls('CustomAttributes', [
        cls('Attribute0', [
          prop('property', 'face'),
          prop('expression', '_this setface _value;'),
          cls('Value', [
            cls('data', [
              prop('singleType', 'STRING'),
              prop('value', spec.face),
            ]),
          ]),
        ]),
        prop('nAttributes', 1),
      ]),
    );
  }

  return makeBlock(blockEntries);
}

function buildPropBlock(spec) {
  const attrEntries = [];
  if (spec.name) {
    attrEntries.push(prop('name', spec.name));
  }
  if (spec.disableSimulation) {
    attrEntries.push(prop('disableSimulation', 1));
  }
  if (spec.init) {
    attrEntries.push(prop('init', spec.init));
  }

  const blockEntries = [
    prop('dataType', 'Object'),
    cls('PositionInfo', [
      prop('position', [...spec.position], true),
      prop('angles', [...(spec.angles ?? [0, 0, 0])], true),
    ]),
    prop('side', spec.side ?? 'Empty'),
    prop('flags', spec.flags ?? 5),
  ];
  if (spec.special) {
    blockEntries.push(prop('special', spec.special));
  }
  blockEntries.push(
    cls('Attributes', attrEntries),
    prop('id', 0),
    prop('type', spec.type),
    prop('atlOffset', spec.atlOffset ?? 0),
  );

  if (spec.allowDamageZero) {
    blockEntries.push(
      cls('CustomAttributes', [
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
        prop('nAttributes', 1),
      ]),
    );
  }

  return makeBlock(blockEntries);
}

function buildWaypointBlock(wpPos, wpType) {
  const entries = [
    prop('dataType', 'Waypoint'),
    prop('position', [...wpPos], true),
    cls('Effects', []),
  ];
  if (wpType === 'Move') {
    entries.push(
      prop('speed', 'LIMITED'),
      prop('combat', 'SAFE'),
      prop('combatMode', 'YELLOW'),
      prop('timeoutMin', 2),
      prop('timeoutMid', 4),
      prop('timeoutMax', 6),
    );
  }
  entries.push(
    prop('showWP', 'NEVER'),
    prop('id', 0),
    prop('type', wpType),
    prop('atlOffset', 0),
  );
  return makeBlock(entries);
}

function buildGroupBlock(side, units, waypoints = [], behaviour = 'AWARE', combatMode = 'YELLOW') {
  const groupEntities = [prop('items', units.length + (waypoints.length > 0 ? waypoints.length + 1 : 0))];
  let entityIdx = 0;

  for (const unit of units) {
    groupEntities.push({
      kind: 'class',
      name: `Item${entityIdx}`,
      block: buildUnitBlock({ ...unit, side }),
    });
    entityIdx += 1;
  }

  if (waypoints.length > 0) {
    for (const wpPos of waypoints) {
      groupEntities.push({
        kind: 'class',
        name: `Item${entityIdx}`,
        block: buildWaypointBlock(wpPos, 'Move'),
      });
      entityIdx += 1;
    }
    groupEntities.push({
      kind: 'class',
      name: `Item${entityIdx}`,
      block: buildWaypointBlock(waypoints[0], 'Cycle'),
    });
  }

  return makeBlock([
    prop('dataType', 'Group'),
    prop('side', side),
    cls('Entities', groupEntities),
    cls('Attributes', [
      prop('combatMode', combatMode),
      prop('behaviour', behaviour),
    ]),
    prop('id', 0),
    prop('atlOffset', 0),
  ]);
}

function buildTriggerBlock(spec) {
  return makeBlock([
    prop('dataType', 'Trigger'),
    prop('position', [...spec.position], true),
    cls('Attributes', [
      prop('name', spec.name),
      prop('text', spec.text ?? spec.name),
      prop('condition', spec.condition ?? 'this'),
      prop('onActivation', spec.onActivation),
      prop('sizeA', spec.a),
      prop('sizeB', spec.b),
      prop('sizeC', spec.c ?? 5),
      prop('repeatable', spec.repeatable ? 1 : 0),
      prop('activationBy', spec.activationBy ?? 'ANYPLAYER'),
    ]),
    prop('id', 0),
    prop('type', 'EmptyDetector'),
    prop('atlOffset', 0),
  ]);
}

function buildMarkerBlock(spec, markerId) {
  const isArea = spec.markerType === 'ELLIPSE' || spec.markerType === 'RECTANGLE';
  const entries = [
    prop('dataType', 'Marker'),
    prop('position', [...spec.position], true),
    prop('name', spec.name),
  ];
  if (spec.text) {
    entries.push(prop('text', spec.text));
  }
  if (isArea) {
    entries.push(
      prop('markerType', spec.markerType),
      prop('type', spec.markerType === 'RECTANGLE' ? 'rectangle' : 'ellipse'),
    );
    if (spec.colorName) {
      entries.push(prop('colorName', spec.colorName));
    }
    entries.push(
      prop('a', spec.a ?? 8),
      prop('b', spec.b ?? 8),
    );
  } else {
    entries.push(prop('type', spec.iconType ?? 'Empty'));
    if (spec.colorName) {
      entries.push(prop('colorName', spec.colorName));
    }
  }
  entries.push(
    prop('id', markerId),
    prop('atlOffset', 0),
  );
  return makeBlock(entries);
}

function buildLayerBlock(name, blocks) {
  const entitiesEntries = [prop('items', blocks.length)];
  blocks.forEach((b, idx) => {
    entitiesEntries.push({ kind: 'class', name: `Item${idx}`, block: b });
  });
  return makeBlock([
    prop('dataType', 'Layer'),
    prop('name', name),
    cls('Entities', entitiesEntries),
    prop('id', 0),
    prop('atlOffset', 0),
  ]);
}

const SG2_SANDBOX_SQUAD = [
  {
    varName: 'sg2_mercer',
    type: 'B_Soldier_TL_F',
    flags: 7,
    isPlayer: true,
    rank: 'MAJOR',
    position: [SGC_BASE_POS[0] - 11.91, 0.05, SGC_BASE_POS[2] - 3.5],
    angles: [0, 3.141593, 0],
    description: 'Major Callum Mercer (SG-2 Leader)',
    init: "this setName ['Maj. Callum Mercer','Callum','Mercer'];",
    face: 'Miller',
    inventory: {
      primaryWeapon: {
        name: 'CUP_smg_MP5A5',
        magazine: 'CUP_30Rnd_9x19_MP5',
        ammoLeft: 30,
      },
      handgun: {
        name: 'CUP_hgun_M9',
        magazine: 'CUP_15Rnd_9x19_M9',
        ammoLeft: 15,
      },
      uniform: {
        typeName: 'SGA_SGC_BLUE',
        items: [{ name: 'FirstAidKit', count: 2 }],
        magazines: [{ name: 'CUP_15Rnd_9x19_M9', count: 3, ammoLeft: 15 }],
      },
      vest: {
        typeName: 'SGA_sgc_vest',
        magazines: [
          { name: 'CUP_30Rnd_9x19_MP5', count: 6, ammoLeft: 30 },
          { name: 'HandGrenade', count: 2, ammoLeft: 1 },
        ],
      },
      map: 'ItemMap',
      compass: 'ItemCompass',
      watch: 'ItemWatch',
      radio: 'ItemRadio',
      goggles: 'TRYK_headset_glasses',
    },
  },
  {
    varName: 'sg2_boone',
    type: 'B_soldier_AR_F',
    flags: 5,
    isPlayable: true,
    rank: 'SERGEANT',
    position: [SGC_BASE_POS[0] - 13.5, 0.05, SGC_BASE_POS[2] - 2.0],
    angles: [0, 3.141593, 0],
    description: 'Master Chief Marcus Boone (SG-2 Heavy Recon)',
    init: "this setName ['MCPO Marcus Boone','Marcus','Boone'];",
    face: 'WhiteHead_17',
    inventory: {
      primaryWeapon: {
        name: 'CUP_lmg_M249_E2',
        magazine: 'CUP_200Rnd_TE4_Red_Tracer_556x45_M249',
        ammoLeft: 200,
      },
      handgun: {
        name: 'CUP_hgun_M9',
        magazine: 'CUP_15Rnd_9x19_M9',
        ammoLeft: 15,
      },
      uniform: {
        typeName: 'SGA_SGC_BLUE',
        items: [{ name: 'FirstAidKit', count: 2 }],
        magazines: [{ name: 'CUP_15Rnd_9x19_M9', count: 2, ammoLeft: 15 }],
      },
      vest: {
        typeName: 'SGA_sgc_vest',
        magazines: [{ name: 'CUP_200Rnd_TE4_Red_Tracer_556x45_M249', count: 1, ammoLeft: 200 }],
      },
      backpack: {
        typeName: 'B_AssaultPack_rgr',
        isBackpack: true,
        magazines: [{ name: 'CUP_200Rnd_TE4_Red_Tracer_556x45_M249', count: 2, ammoLeft: 200 }],
      },
      map: 'ItemMap',
      compass: 'ItemCompass',
      watch: 'ItemWatch',
      radio: 'ItemRadio',
      goggles: 'TRYK_Beard_Gr2',
    },
  },
  {
    varName: 'sg2_hale',
    type: 'B_engineer_F',
    flags: 5,
    isPlayable: true,
    rank: 'CAPTAIN',
    position: [SGC_BASE_POS[0] - 10.3, 0.05, SGC_BASE_POS[2] - 2.0],
    angles: [0, 3.141593, 0],
    description: 'Captain Simon Hale (SG-2 Combat Engineer)',
    init: "this setName ['Capt. Simon Hale','Simon','Hale'];",
    face: 'Kerry_A_F',
    inventory: {
      primaryWeapon: {
        name: 'CUP_arifle_M4A1',
        magazine: 'CUP_30Rnd_556x45_Stanag',
        ammoLeft: 30,
      },
      handgun: {
        name: 'CUP_hgun_M9',
        magazine: 'CUP_15Rnd_9x19_M9',
        ammoLeft: 15,
      },
      uniform: {
        typeName: 'SGA_SGC_BLUE',
        items: [{ name: 'FirstAidKit', count: 2 }],
        magazines: [{ name: 'CUP_15Rnd_9x19_M9', count: 2, ammoLeft: 15 }],
      },
      vest: {
        typeName: 'SGA_sgc_vest',
        magazines: [{ name: 'CUP_30Rnd_556x45_Stanag', count: 6, ammoLeft: 30 }],
      },
      backpack: {
        typeName: 'B_AssaultPack_rgr',
        isBackpack: true,
        items: [{ name: 'ToolKit', count: 1 }],
        magazines: [{ name: 'DemoCharge_Remote_Mag', count: 2, ammoLeft: 1 }],
      },
      map: 'ItemMap',
      compass: 'ItemCompass',
      watch: 'ItemWatch',
      radio: 'ItemRadio',
    },
  },
  {
    varName: 'sg2_sterling',
    type: 'B_Soldier_F',
    flags: 5,
    isPlayable: true,
    rank: 'PRIVATE',
    position: [SGC_BASE_POS[0] - 11.91, 0.05, SGC_BASE_POS[2] - 0.5],
    angles: [0, 3.141593, 0],
    description: 'Dr. Julian Sterling (SG-2 Slot 4 Linguist)',
    init: "this setName ['Dr. Julian Sterling','Julian','Sterling'];",
    face: 'WhiteHead_09',
    inventory: {
      handgun: {
        name: 'CUP_hgun_M9',
        magazine: 'CUP_15Rnd_9x19_M9',
        ammoLeft: 15,
      },
      uniform: {
        typeName: 'SGA_SGC_BLUE',
        items: [{ name: 'FirstAidKit', count: 2 }],
        magazines: [{ name: 'CUP_15Rnd_9x19_M9', count: 2, ammoLeft: 15 }],
      },
      vest: {
        typeName: 'SGA_sgc_vest',
      },
      map: 'ItemMap',
      compass: 'ItemCompass',
      watch: 'ItemWatch',
      radio: 'ItemRadio',
      goggles: 'G_Spectacles',
    },
  },
];

export function buildAbydosSandboxMissionSqm() {
  // 1. Isolated SGC Hub corner ([250, 250, 0])
  const sgcHubLayer = buildLayerBlock('SGC_Hub_Corner', [
    buildPropBlock({
      name: 'sg2_sgc_base_pad',
      type: 'sga_sgc_base',
      position: SGC_BASE_POS,
      flags: 5,
      allowDamageZero: true,
    }),
    buildPropBlock({
      name: 'sg2_gate_sgc',
      type: 'sga_gate_orbital',
      position: SGC_GATE_POS,
      angles: [0, 3.1384337, 0],
      flags: 5,
      allowDamageZero: true,
    }),
    buildPropBlock({
      name: 'sg2_sgc_armory_console',
      type: 'Land_Laptop_unfolded_F',
      position: SGC_CONSOLE_POS,
      angles: [0, 0.78, 0],
      flags: 5,
      disableSimulation: true,
      allowDamageZero: true,
    }),
    buildGroupBlock('West', SG2_SANDBOX_SQUAD, [], 'AWARE', 'YELLOW'),
    buildTriggerBlock({
      name: 'trig_gate_transit_abydos',
      text: 'SGC Outbound Stargate Transit',
      position: SGC_GATE_POS,
      a: 3.8,
      b: 3.8,
      c: 5,
      repeatable: true,
      onActivation: '[] call SG2_fnc_onGateTransit;',
    }),
  ]);

  // 2. Abydos Pyramid & Gate Arrival (~[3800, 3800, 0])
  const pyramidLayer = buildLayerBlock('Abydos_Pyramid_Gate', [
    buildPropBlock({
      name: 'sg2_abydos_pyramid',
      type: 'Land_KN7_Abydos_Pyramid',
      position: PYRAMID_POS,
      angles: [0, 0, 0],
      flags: 5,
      allowDamageZero: true,
    }),
    buildPropBlock({
      name: 'sg2_gate_offworld',
      type: 'sga_gate_orbital',
      position: OFFWORLD_GATE_POS,
      angles: [0, 0, 0],
      flags: 5,
      allowDamageZero: true,
    }),
    buildPropBlock({
      name: 'sg2_abydos_dhd',
      type: 'sga_dhd_simple',
      position: ABYDOS_DHD_POS,
      angles: [0, 3.6, 0],
      flags: 5,
      disableSimulation: true,
      allowDamageZero: true,
    }),
    buildGroupBlock(
      'East',
      [
        {
          varName: 'npc_baken',
          type: 'sga_jaffa_red_leader',
          rank: 'LIEUTENANT',
          position: [ABYDOS_DHD_POS[0] + 5, 0, ABYDOS_DHD_POS[2] + 1],
          angles: [0, 4.4, 0],
          init: "this setName ['Baken','Baken','']; this setCaptive true; this allowDamage false; this disableAI 'MOVE'; this disableAI 'TARGET'; this disableAI 'AUTOTARGET';",
        },
      ],
      [],
      'SAFE',
      'BLUE',
    ),
    buildTriggerBlock({
      name: 'trig_gate_transit_return',
      text: 'Abydos Return Gate Transit',
      position: OFFWORLD_GATE_POS,
      a: 3.8,
      b: 3.8,
      c: 5,
      repeatable: true,
      onActivation: '[] call SG2_fnc_onGateTransit;',
    }),
    buildTriggerBlock({
      name: 'trig_sterling_dhd_preview',
      text: 'Sterling DHD 2D POV Preview',
      position: [ABYDOS_DHD_POS[0] + 4, 0, ABYDOS_DHD_POS[2]],
      a: 4.5,
      b: 4.5,
      c: 4,
      repeatable: false,
      onActivation: "['sandbox_sterling_dhd'] call SG2_fnc_openDialogueNode;",
    }),
  ]);

  // 3. POI #1 Canopy Mine Camp (~175m NNE of Gate on flat SE basin)
  const [cx, , cz] = CAMP_CENTER;
  const campLayer = buildLayerBlock('POI1_Canopy_Mine_Camp', [
    buildPropBlock({ type: 'WL_BigTent_Brown', position: [cx, 0, cz + 11], angles: [0, 0.0, 0], disableSimulation: true }),
    buildPropBlock({ type: 'Tent_carpet1', position: [cx - 14, 0, cz + 4], angles: [0, 0.5, 0], disableSimulation: true }),
    buildPropBlock({ type: 'Tent_carpet1', position: [cx + 14, 0, cz + 4], angles: [0, 5.8, 0], disableSimulation: true }),
    buildPropBlock({ type: 'wl_lowTent_Brown', position: [cx - 12, 0, cz - 11], angles: [0, 2.4, 0], disableSimulation: true }),
    buildPropBlock({ type: 'wl_lowTent_Brown', position: [cx + 12, 0, cz - 11], angles: [0, 3.9, 0], disableSimulation: true }),
    buildPropBlock({ type: 'Medieval_well', position: [cx, 0, cz - 3], angles: [0, 0.2, 0], disableSimulation: true }),
    buildPropBlock({ type: 'Naquida_Crate_wl', position: [cx + 4, 0, cz - 1], angles: [0, 0.8, 0], disableSimulation: true }),
    buildPropBlock({ type: 'Naquida_Crate_wl', position: [cx + 6, 0, cz - 1], angles: [0, 1.4, 0], disableSimulation: true }),
    buildPropBlock({ type: 'Naquida_Crate_wl', position: [cx + 4, 0, cz + 1.5], angles: [0, 0.2, 0], disableSimulation: true }),
    buildPropBlock({ type: 'Naquida_Crate_wl', position: [cx + 6, 0, cz + 1.5], angles: [0, 1.1, 0], disableSimulation: true }),
    buildGroupBlock(
      'Civilian',
      [
        {
          varName: 'npc_abydos_greeter',
          type: 'C_man_1',
          rank: 'PRIVATE',
          position: [cx - 3, 0, cz - 2],
          angles: [0, 3.8, 0],
          init: "this setName ['Abydonian Elder','Elder','']; this setCaptive true; this allowDamage false; this disableAI 'MOVE';",
          inventory: {
            uniform: { typeName: 'TRYK_U_taki_COY' },
          },
        },
      ],
      [],
      'CARELESS',
      'BLUE',
    ),
  ]);

  // 4. Inter-POI Dune Corridor Hard Cover (rocks + sandstone pillars for patrol cover & EMR vaulting)
  const corridorCoverSpecs = [
    // Gate <-> Camp corridor
    { type: 'Land_jbad_Boulder_01', position: [7058, 0, 595], angles: [0, 0.5, 0] },
    { type: 'sga_egypt_ruin_column_sand', position: [7070, 0, 622], angles: [0, 1.1, 0] },
    { type: 'Land_jbad_Boulder_01B', position: [7082, 0, 650], angles: [0, 2.3, 0] },
    { type: 'Land_jbad_stone_05', position: [7092, 0, 675], angles: [0, 0.9, 0] },
    // Camp <-> Nagada corridor
    { type: 'Land_jbad_Boulder_01C', position: [7130, 0, 795], angles: [0, 1.7, 0] },
    { type: 'sga_egypt_temple_stones_sand', position: [7155, 0, 865], angles: [0, 0.4, 0] },
    { type: 'Land_jbad_Boulder_01', position: [7180, 0, 935], angles: [0, 2.8, 0] },
    { type: 'sga_egypt_ruin_column_sand', position: [7200, 0, 995], angles: [0, 1.3, 0] },
    // Gate <-> Quarry corridor
    { type: 'Land_jbad_Boulder_01B', position: [6970, 0, 540], angles: [0, 0.7, 0] },
    { type: 'Land_jbad_stone_05', position: [6915, 0, 536], angles: [0, 2.1, 0] },
    { type: 'sga_egypt_temple_stones_sand', position: [6860, 0, 532], angles: [0, 3.0, 0] },
    // Camp <-> Quarry corridor
    { type: 'Land_jbad_Boulder_01', position: [7020, 0, 670], angles: [0, 0.8, 0] },
    { type: 'sga_egypt_ruin_column_sand', position: [6950, 0, 635], angles: [0, 1.9, 0] },
    { type: 'Land_jbad_Boulder_01C', position: [6890, 0, 605], angles: [0, 2.5, 0] },
    { type: 'Land_jbad_stone_05', position: [6835, 0, 575], angles: [0, 1.2, 0] },
    { type: 'Land_jbad_Boulder_01B', position: [6795, 0, 555], angles: [0, 3.4, 0] },
  ];
  const corridorLayer = buildLayerBlock(
    'Inter_POI_Corridor_Cover',
    corridorCoverSpecs.map((spec) => buildPropBlock({ ...spec, disableSimulation: true })),
  );

  // 5. Nagada Walled Village Block (flat SE basin)
  const [nx, , nz] = NAGADA_CENTER;
  const nagadaLayer = buildLayerBlock('Nagada_Walled_Village', [
    // Perimeter ring of sga_egypt_ruin_wall_sand + South entry sga_egypt_ruins_gate_sand
    buildPropBlock({ type: 'sga_egypt_ruins_gate_sand', position: [nx, 0, nz - 40], angles: [0, 0, 0], disableSimulation: true }),
    buildPropBlock({ type: 'sga_egypt_ruin_wall_sand', position: [nx - 18, 0, nz - 35], angles: [0, 0, 0], disableSimulation: true }),
    buildPropBlock({ type: 'sga_egypt_ruin_wall_sand', position: [nx + 18, 0, nz - 35], angles: [0, 0, 0], disableSimulation: true }),
    buildPropBlock({ type: 'sga_egypt_ruin_wall_sand', position: [nx - 18, 0, nz + 35], angles: [0, 3.14159, 0], disableSimulation: true }),
    buildPropBlock({ type: 'sga_egypt_ruin_wall_sand', position: [nx, 0, nz + 35], angles: [0, 3.14159, 0], disableSimulation: true }),
    buildPropBlock({ type: 'sga_egypt_ruin_wall_sand', position: [nx + 18, 0, nz + 35], angles: [0, 3.14159, 0], disableSimulation: true }),
    buildPropBlock({ type: 'sga_egypt_ruin_wall_sand', position: [nx - 34, 0, nz - 18], angles: [0, 1.5708, 0], disableSimulation: true }),
    buildPropBlock({ type: 'sga_egypt_ruin_wall_sand', position: [nx - 34, 0, nz], angles: [0, 1.5708, 0], disableSimulation: true }),
    buildPropBlock({ type: 'sga_egypt_ruin_wall_sand', position: [nx - 34, 0, nz + 18], angles: [0, 1.5708, 0], disableSimulation: true }),
    buildPropBlock({ type: 'sga_egypt_ruin_wall_sand', position: [nx + 34, 0, nz - 18], angles: [0, 4.7124, 0], disableSimulation: true }),
    buildPropBlock({ type: 'sga_egypt_ruin_wall_sand', position: [nx + 34, 0, nz], angles: [0, 4.7124, 0], disableSimulation: true }),
    buildPropBlock({ type: 'sga_egypt_ruin_wall_sand', position: [nx + 34, 0, nz + 18], angles: [0, 4.7124, 0], disableSimulation: true }),
    // JBAD Mudbrick Houses (clear of perimeter walls and south gate)
    buildPropBlock({ type: 'Land_jbad_House_1', position: [nx - 17, 0, nz + 14], angles: [0, 1.57, 0], disableSimulation: true }),
    buildPropBlock({ type: 'Land_jbad_House3', position: [nx + 16, 0, nz + 14], angles: [0, 3.14, 0], disableSimulation: true }),
    buildPropBlock({ type: 'Land_jbad_House5', position: [nx - 16, 0, nz - 7], angles: [0, 0, 0], disableSimulation: true }),
    buildPropBlock({ type: 'Land_jbad_House6', position: [nx + 16, 0, nz - 7], angles: [0, 4.71, 0], disableSimulation: true }),
    buildPropBlock({ type: 'Medieval_well', position: [nx, 0, nz + 2], angles: [0, 0, 0], disableSimulation: true }),
    // Villagers (TRYK_U_taki_*)
    buildGroupBlock(
      'Civilian',
      [
        {
          varName: 'npc_nagada_villager_1',
          type: 'C_man_1',
          position: [nx - 3, 0, nz - 1],
          angles: [0, 1.2, 0],
          init: "this setCaptive true; this allowDamage false; this disableAI 'MOVE';",
          inventory: { uniform: { typeName: 'TRYK_U_taki_BL' } },
        },
        {
          varName: 'npc_nagada_villager_2',
          type: 'C_man_1',
          position: [nx + 4, 0, nz - 1],
          angles: [0, 4.2, 0],
          init: "this setCaptive true; this allowDamage false; this disableAI 'MOVE';",
          inventory: { uniform: { typeName: 'TRYK_U_taki_BLK' } },
        },
        {
          varName: 'npc_nagada_villager_3',
          type: 'C_man_1',
          position: [nx - 4, 0, nz + 5],
          angles: [0, 2.4, 0],
          init: "this setCaptive true; this allowDamage false; this disableAI 'MOVE';",
          inventory: { uniform: { typeName: 'TRYK_U_taki_wh' } },
        },
      ],
      [],
      'CARELESS',
      'BLUE',
    ),
    // TRYK_ZARATAKI villager (C_man_1 wearing uniform; never place CfgWeapons class directly as unit type)
    buildGroupBlock(
      'Civilian',
      [
        {
          varName: 'npc_nagada_villager_4',
          type: 'C_man_1',
          position: [nx + 4, 0, nz + 5],
          angles: [0, 3.6, 0],
          init: "this setCaptive true; this allowDamage false; this disableAI 'MOVE';",
          inventory: {
            uniform: { typeName: 'TRYK_ZARATAKI' },
          },
        },
      ],
      [],
      'CARELESS',
      'BLUE',
    ),
    buildGroupBlock(
      'Civilian',
      [
        {
          varName: 'sg2_talia',
          type: 'xs_female',
          rank: 'CORPORAL',
          position: [nx, 0, nz + 6],
          angles: [0, 3.14, 0],
          description: 'Talia of Abydos (SG-2 Linguist)',
          init: "this setName ['Talia of Abydos','Talia','of Abydos']; this setCaptive true; this disableAI 'MOVE';",
          face: 'xs_f_face_Nidia',
          inventory: {
            uniform: {
              typeName: 'TRYK_U_B_PCUODs',
              items: [{ name: 'FirstAidKit', count: 2 }],
            },
            vest: {
              typeName: 'SGA_sgc_vest',
            },
            map: 'ItemMap',
            compass: 'ItemCompass',
            watch: 'ItemWatch',
            radio: 'ItemRadio',
            goggles: 'TRYK_Shemagh',
          },
        },
      ],
      [],
      'SAFE',
      'BLUE',
    ),
  ]);

  // 6. Quarry Box-Canyon & Inner Vault (canyon ring at r=45..52m clear of 74.6x46.7m temple ruin)
  const [qx, , qz] = QUARRY_CENTER;
  const quarryLayer = buildLayerBlock('Quarry_Box_Canyon_Vault', [
    buildPropBlock({
      name: 'sg2_quarry_vault',
      type: 'sga_temple_large_ruin_sand',
      position: [qx + 15, 0, qz],
      angles: [0, 4.7124, 0],
      flags: 5,
      disableSimulation: true,
    }),
    // Canyon walls framing box canyon around QUARRY_CENTER clear of 74.6x46.7m temple ruin
    buildPropBlock({ type: 'Land_jbad_Boulder_06_Cave', position: [qx - 10, 0, qz + 52], angles: [0, 0.2, 0], disableSimulation: true }),
    buildPropBlock({ type: 'Land_jbad_Boulder_06_Cave', position: [qx + 38, 0, qz + 54], angles: [0, 5.8, 0], disableSimulation: true }),
    buildPropBlock({ type: 'Land_jbad_Boulder_06_Cave', position: [qx + 58, 0, qz], angles: [0, 4.7, 0], disableSimulation: true }),
    buildPropBlock({ type: 'Land_jbad_Boulder_06_Cave', position: [qx + 38, 0, qz - 52], angles: [0, 3.2, 0], disableSimulation: true }),
    buildPropBlock({ type: 'Land_jbad_Boulder_01', position: [qx - 12, 0, qz - 46], angles: [0, 1.4, 0], disableSimulation: true }),
    buildPropBlock({ type: 'Land_jbad_Boulder_01B', position: [qx - 38, 0, qz - 28], angles: [0, 0.8, 0], disableSimulation: true }),
    buildPropBlock({ type: 'Land_jbad_Boulder_01C', position: [qx - 38, 0, qz + 28], angles: [0, 2.2, 0], disableSimulation: true }),
    // EMR-climbable Stealth Fissure stepped ledge along South-West rim (seated within skirtDepth)
    buildPropBlock({ type: 'Land_jbad_stone_05', position: [qx - 44, 0, qz - 16], angles: [0, 0.5, 0], disableSimulation: true }),
    buildPropBlock({ type: 'Land_jbad_stone_05', position: [qx - 38, 0.35, qz - 18], angles: [0, 0.9, 0], disableSimulation: true }),
    buildPropBlock({ type: 'Land_jbad_Boulder_01C', position: [qx - 32, 0.55, qz - 20], angles: [0, 1.4, 0], disableSimulation: true }),
    buildPropBlock({ type: 'Land_jbad_stone_05', position: [qx - 26, 0.35, qz - 20], angles: [0, 2.0, 0], disableSimulation: true }),
    // Pre-placed hidden rockfall boulders (revealed by SG2_fnc_triggerQuarryRockfall)
    buildPropBlock({
      name: 'sg2_rockfall_1',
      type: 'Land_jbad_Boulder_01',
      position: [qx - 34, 0, qz],
      angles: [0, 0.4, 0],
      disableSimulation: true,
      init: 'if (isServer) then { this hideObjectGlobal true; };',
    }),
    buildPropBlock({
      name: 'sg2_rockfall_2',
      type: 'Land_jbad_Boulder_01B',
      position: [qx - 32, 0, qz + 4],
      angles: [0, 1.9, 0],
      disableSimulation: true,
      init: 'if (isServer) then { this hideObjectGlobal true; };',
    }),
    buildPropBlock({
      name: 'sg2_rockfall_3',
      type: 'Land_jbad_Boulder_01C',
      position: [qx - 35, 0, qz - 4],
      angles: [0, 2.7, 0],
      disableSimulation: true,
      init: 'if (isServer) then { this hideObjectGlobal true; };',
    }),
    buildPropBlock({
      name: 'sg2_quarry_console',
      type: 'Naquida_Crate_wl',
      position: [qx - 18, 0, qz - 4],
      angles: [0, 1.5, 0],
      disableSimulation: true,
      allowDamageZero: true,
    }),
  ]);

  // 7. Combat & FX Test Bench
  const combatFxLayer = buildLayerBlock('Combat_FX_Test_Bench', [
    // Standard Jaffa Patrol (Command Disruption test via SG2_fnc_registerPatrolLeader)
    buildGroupBlock(
      'East',
      [
        {
          varName: 'sg2_patrol_1_leader',
          type: 'sga_jaffa_red_leader',
          rank: 'SERGEANT',
          position: [7035, 0, 665],
          init: "this setName ['Jaffa Patrol Leader','Patrol','Leader'];",
        },
        { varName: 'sg2_patrol_1_a', type: 'sga_jaffa_red', rank: 'PRIVATE', position: [7031, 0, 668] },
        { varName: 'sg2_patrol_1_b', type: 'sga_jaffa_red', rank: 'PRIVATE', position: [7039, 0, 668] },
        { varName: 'sg2_patrol_1_c', type: 'sga_jaffa_red', rank: 'PRIVATE', position: [7035, 0, 671] },
      ],
      [
        [7035, 0, 665],
        [7135, 0, 775],
        [7090, 0, 825],
        [6985, 0, 710],
      ],
      'SAFE',
      'YELLOW',
    ),
    // Forward Camp Patrol (Yielded State + interrogation test via SG2_fnc_registerYieldedLeader)
    buildGroupBlock(
      'East',
      [
        {
          varName: 'npc_sandbox_yield_leader',
          type: 'sga_jaffa_red_leader',
          rank: 'SERGEANT',
          position: [6905, 0, 565],
          init: "this setName ['Ram-Guard Sergeant','Ram-Guard','Sergeant'];",
        },
        { varName: 'sg2_yield_escort_1', type: 'sga_jaffa_red', rank: 'PRIVATE', position: [6901, 0, 568] },
        { varName: 'sg2_yield_escort_2', type: 'sga_jaffa_red', rank: 'PRIVATE', position: [6909, 0, 568] },
        { varName: 'sg2_yield_escort_3', type: 'sga_jaffa_red', rank: 'PRIVATE', position: [6905, 0, 571] },
      ],
      [
        [6905, 0, 565],
        [6945, 0, 595],
      ],
      'SAFE',
      'YELLOW',
    ),
    // Parked Death Glider + Field Banter proximity trigger (circling glider spawns on demand via addAction)
    buildPropBlock({
      name: 'sg2_parked_glider',
      type: 'SG_DeathGlider_heli',
      side: 'Empty',
      position: [OFFWORLD_GATE_POS[0] + 90, 0, OFFWORLD_GATE_POS[2] + 15],
      angles: [0, 2.3, 0],
      allowDamageZero: true,
    }),
    buildTriggerBlock({
      name: 'trig_parked_glider',
      text: 'Parked Death Glider Banter',
      position: [OFFWORLD_GATE_POS[0] + 90, 0, OFFWORLD_GATE_POS[2] + 15],
      a: 24,
      b: 24,
      c: 10,
      repeatable: false,
      onActivation: "['banter_parked_glider'] call SG2_fnc_playFieldBanter;",
    }),
  ]);

  // 8. Map Markers & Anchors
  const markersSpec = [
    { name: 'zone_sgc_hub', text: 'SGC Hub (Isolated Corner)', position: SGC_BASE_POS, markerType: 'ELLIPSE', colorName: 'ColorBLUFOR', a: 25, b: 25 },
    { name: 'zone_abydos_gate', text: 'Abydos Pyramid & Stargate', position: OFFWORLD_GATE_POS, markerType: 'ELLIPSE', colorName: 'ColorBLUFOR', a: 25, b: 25 },
    { name: 'zone_abydos_camp', text: 'POI #1: Canopy Mine Camp', position: CAMP_CENTER, markerType: 'ELLIPSE', colorName: 'ColorCIV', a: 25, b: 25 },
    { name: 'zone_abydos_nagada', text: 'POI #2: Nagada Walled Village', position: NAGADA_CENTER, markerType: 'ELLIPSE', colorName: 'ColorCIV', a: 35, b: 35 },
    { name: 'zone_abydos_quarry', text: 'POI #3: Quarry Box-Canyon & Vault', position: QUARRY_CENTER, markerType: 'ELLIPSE', colorName: 'ColorOPFOR', a: 35, b: 35 },
    { name: 'sg2_sterling_dhd_anchor', text: '', position: [ABYDOS_DHD_POS[0] - 1, 0, ABYDOS_DHD_POS[2] - 1], iconType: 'Empty' },
    { name: 'sg2_talia_swap_anchor', text: '', position: [qx - 14, 0, qz - 2], iconType: 'Empty' },
  ];
  const markerBlocks = markersSpec.map((m, idx) => buildMarkerBlock(m, idx + 1));

  const greatDunesPbo = resolveGreatDunesPboPath();
  const rawHeightmap = greatDunesPbo
    ? loadWrpHeightmapFromPbo(greatDunesPbo)
    : createFlatFallbackHeightmap(100);
  const padErrors = validateTerrainPads(rawHeightmap, ABYDOS_SANDBOX_TERRAIN_PADS);
  if (padErrors.length > 0) {
    throw new Error(`Invalid ABYDOS_SANDBOX_TERRAIN_PADS:\n${padErrors.join('\n')}`);
  }
  const heightmap = applyTerrainPads(rawHeightmap, ABYDOS_SANDBOX_TERRAIN_PADS);
  const boundsCache = loadP3dBoundsCache();
  const sgcPad = ABYDOS_SANDBOX_TERRAIN_PADS.find((p) => p.id === 'pad_sgc_hub');
  const sgcFloorAsl = Number(((sgcPad ? sgcPad.targetAsl : 100) + 0.5).toFixed(3));

  stampTerrainHeightsOnBlock(
    sgcHubLayer,
    (_x, localY, _z) => sgcFloorAsl + localY,
    heightmap,
    boundsCache,
    false,
  );
  for (const abydosBlock of [
    pyramidLayer,
    campLayer,
    corridorLayer,
    nagadaLayer,
    quarryLayer,
    combatFxLayer,
    ...markerBlocks,
  ]) {
    stampTerrainHeightsOnBlock(
      abydosBlock,
      (x, localY, z) => heightmap.getHeight(x, z) + localY,
      heightmap,
      boundsCache,
      true,
    );
  }

  const allTopEntities = [
    sgcHubLayer,
    pyramidLayer,
    campLayer,
    corridorLayer,
    nagadaLayer,
    quarryLayer,
    combatFxLayer,
    ...markerBlocks,
  ];
  const missionEntities = makeBlock([
    prop('items', allTopEntities.length),
    ...allTopEntities.map((b, idx) => ({ kind: 'class', name: `Item${idx}`, block: b })),
  ]);

  const maxId = reindexEntitiesAndIds(missionEntities, { nextId: 1 });
  const cameraX = OFFWORLD_GATE_POS[0];
  const cameraZ = OFFWORLD_GATE_POS[2] + 55;
  const cameraAslY = Number((heightmap.getHeight(cameraX, cameraZ) + 45).toFixed(3));

  const missionSqmAst = makeBlock([
    prop('version', 54),
    cls('EditorData', [
      prop('moveGridStep', 1),
      prop('angleGridStep', 0.2617994),
      prop('scaleGridStep', 1),
      prop('autoGroupingDist', 10),
      prop('toggles', 1),
      cls('ItemIDProvider', [prop('nextID', maxId + 1)]),
      cls('MarkerIDProvider', [prop('nextID', markerBlocks.length + 1)]),
      cls('Camera', [
        prop('pos', [cameraX, cameraAslY, cameraZ], true),
        prop('dir', [0, -0.447214, -0.894427], true),
        prop('up', [0, 0.894427, -0.447214], true),
        prop('aside', [-1, 0, 0], true),
      ]),
    ]),
    prop('binarizationWanted', 0),
    prop('sourceName', 'abydos_sandbox'),
    prop('addons', [...SANDBOX_REQUIRED_ADDONS], true),
    {
      kind: 'class',
      name: 'AddonsMetaData',
      block: buildAddonsMetaDataBlock(SANDBOX_REQUIRED_ADDONS),
    },
    prop('randomSeed', 20261220),
    cls('ScenarioData', [
      prop('author', 'Stargate SG-2'),
      prop('overviewText', 'SG2: Abydos Prototype Sandbox on Great Dunes (jsp_dunes)'),
      cls('Header', [
        prop('gameType', 'Coop'),
        prop('minPlayers', 1),
        prop('maxPlayers', 4),
      ]),
    ]),
    cls('Mission', [
      cls('Intel', [
        prop('briefingName', 'SG2: Abydos Prototype Sandbox'),
        prop(
          'overviewText',
          'Standalone Abydos test bench on Great Dunes: SGC Gate Transit, Armory B-004, Pyramid, Camp, Nagada, Quarry Rockfall, Yielded Jaffa, Death Gliders, and Sandstorm FX.',
        ),
        prop('startWeather', 0.05),
        prop('startWind', 0.1),
        prop('startWaves', 0),
        prop('forecastWeather', 0.05),
        prop('forecastWind', 0.1),
        prop('forecastWaves', 0),
        prop('forecastLightnings', 0),
        prop('year', 1997),
        prop('month', 8),
        prop('day', 15),
        prop('hour', 11),
        prop('minute', 30),
        prop('startFogDecay', 0.014),
        prop('forecastFogDecay', 0.014),
      ]),
      { kind: 'class', name: 'Entities', block: missionEntities },
    ]),
  ]);

  return `${serializeSqmDocument(missionSqmAst, 0)}\n`;
}

export function buildAbydosSandboxDescriptionExt() {
  return [
    '// Generated by scripts/build-abydos-sandbox.mjs (Cattle, Not Pets)',
    '',
    'author = "Stargate SG-2";',
    'onLoadName = "Abydos Prototype Sandbox";',
    'briefingName = "SG2: Abydos Prototype Sandbox";',
    'onLoadMission = "Great Dunes (jsp_dunes) - Abydos Prototype Sandbox";',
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
    '    class sg2_id_mercer',
    '    {',
    '        name = "Maj. Callum Mercer";',
    '        face = "Miller";',
    '        glasses = "TRYK_headset_glasses";',
    '        speaker = "Male01ENG";',
    '        pitch = 1.0;',
    '    };',
    '    class sg2_id_boone',
    '    {',
    '        name = "MCPO Marcus Boone";',
    '        face = "WhiteHead_17";',
    '        glasses = "TRYK_Beard_Gr2";',
    '        speaker = "Male01ENG";',
    '        pitch = 1.0;',
    '    };',
    '    class sg2_id_hale',
    '    {',
    '        name = "Capt. Simon Hale";',
    '        face = "Kerry_A_F";',
    '        glasses = "None";',
    '        speaker = "Male01ENG";',
    '        pitch = 1.0;',
    '    };',
    '    class sg2_id_sterling',
    '    {',
    '        name = "Dr. Julian Sterling";',
    '        face = "WhiteHead_09";',
    '        glasses = "G_Spectacles";',
    '        speaker = "Male01ENG";',
    '        pitch = 1.0;',
    '    };',
    '    class sg2_id_talia',
    '    {',
    '        name = "Talia of Abydos";',
    '        face = "xs_f_face_Nidia";',
    '        glasses = "TRYK_Shemagh";',
    '        speaker = "NoVoice";',
    '        pitch = 1.0;',
    '    };',
    '};',
    '',
    '#include "ui\\portrait_dialogue.hpp"',
    '#include "ui\\recap_selector.hpp"',
    '#include "ui\\opening_credits.hpp"',
    '#include "ui\\armory_selector.hpp"',
    '',
    'class RscTitles',
    '{',
    '#include "ui\\field_banter.hpp"',
    '};',
    '',
    'class CfgSounds',
    '{',
    '    sounds[] = {};',
    '};',
    '',
  ].join('\n');
}

export function buildAbydosSandboxDataSqf() {
  return [
    '// Generated by scripts/build-abydos-sandbox.mjs (Cattle, Not Pets)',
    '// Minimal Episode 1 Abydos Prototype Sandbox data and interactive test wiring.',
    '',
    'sg2_episode_biome = "desert";',
    '',
    'SG2_EP_MANIFEST_META = createHashMapFromArray [',
    '    ["schemaVersion", "1.0"],',
    '    ["episodeId", "ep01_sandbox"],',
    '    ["title", "Abydos Prototype Sandbox"],',
    '    ["destination", "Abydos (P3X-888)"],',
    '    ["protagonistUnitId", "sg2_mercer"],',
    '    ["commitTrigger", "episode_debrief"],',
    '    ["entryNodeId", "sandbox_sterling_dhd"]',
    '];',
    '',
    'SG2_EP_SQUAD_ROSTER = [',
    '    ["Boone", "sg2_boone"],',
    '    ["Hale", "sg2_hale"],',
    '    ["Sterling", "sg2_sterling"]',
    '];',
    '',
    'SG2_EP_VOICE_PROFILES = createHashMapFromArray [',
    '    ["sg2_mercer", createHashMapFromArray [["unitId", "sg2_mercer"], ["characterName", "Major Callum Mercer"]]],',
    '    ["sg2_boone", createHashMapFromArray [["unitId", "sg2_boone"], ["characterName", "MCPO Marcus Boone"]]],',
    '    ["sg2_hale", createHashMapFromArray [["unitId", "sg2_hale"], ["characterName", "Capt. Simon Hale"]]],',
    '    ["sg2_sterling", createHashMapFromArray [["unitId", "sg2_sterling"], ["characterName", "Dr. Julian Sterling"]]],',
    '    ["sg2_talia", createHashMapFromArray [["unitId", "sg2_talia"], ["characterName", "Talia of Abydos"]]],',
    '    ["npc_baken", createHashMapFromArray [["unitId", "npc_baken"], ["characterName", "Baken (Ram-Guard Commander)"]]],',
    '    ["npc_sandbox_yield_leader", createHashMapFromArray [["unitId", "npc_sandbox_yield_leader"], ["characterName", "Ram-Guard Sergeant"]]]',
    '];',
    '',
    'SG2_EP_PORTRAIT_GAZE = createHashMapFromArray [',
    '    ["portrait_mercer", "right"],',
    '    ["portrait_sterling", "right"],',
    '    ["portrait_talia", "left"],',
    '    ["portrait_baken", "left"],',
    '    ["portrait_jaffa_leader", "left"]',
    '];',
    '',
    'SG2_EP_DEFAULT_LISTENER_TILES = createHashMapFromArray [',
    '    ["zone_abydos_gate", ["portrait_mercer", "", false, "portrait_mercer"]],',
    '    ["zone_abydos_camp", ["portrait_mercer", "", false, "portrait_mercer"]]',
    '];',
    '',
    'SG2_EP_WORLD_STATE_FLAGS = createHashMapFromArray [',
    '    ["sandbox_jaffa_spared", createHashMapFromArray [["defaultValue", false]]],',
    '    ["sandbox_sterling_dhd_inspected", createHashMapFromArray [["defaultValue", false]]]',
    '];',
    '',
    'SG2_EP_SPATIAL_ENTITIES = createHashMapFromArray [',
    '    ["units", ["sg2_mercer", "sg2_boone", "sg2_hale", "sg2_sterling", "sg2_talia", "npc_baken", "npc_sandbox_yield_leader"]],',
    '    ["zones", ["zone_abydos_gate", "zone_abydos_camp", "zone_abydos_nagada", "zone_abydos_quarry"]],',
    '    ["triggers", ["trig_gate_transit_abydos", "trig_gate_transit_return", "trig_parked_glider", "trig_sterling_dhd_preview"]]',
    '];',
    '',
    'SG2_EP_RECAP_SELECTOR = createHashMap;',
    'SG2_EP_RECAP_DEFAULTS = createHashMap;',
    'SG2_SGC_CREW_TASKS = createHashMap;',
    'SG2_EP_OPENING_CREDITS = createHashMap;',
    '',
    'SG2_EP_DIALOGUE_NODES = createHashMapFromArray [',
    '    ["sandbox_yield_interrogation", createHashMapFromArray [',
    '        ["id", "sandbox_yield_interrogation"],',
    '        ["sceneId", "scene_sandbox_yield"],',
    '        ["zoneId", "zone_abydos_camp"],',
    '        ["triggerId", ""],',
    '        ["kind", "encounter"],',
    '        ["speaker", "npc_sandbox_yield_leader"],',
    '        ["speakerUnitId", "npc_sandbox_yield_leader"],',
    '        ["povUnitId", ""],',
    '        ["portraitId", "portrait_jaffa_leader"],',
    '        ["backdropId", ""],',
    '        ["backdropFlip", false],',
    '        ["engagementPosture", "Covert"],',
    '        ["isTerminal", true],',
    '        ["commitsSeasonDossier", false],',
    '        ["lines", [',
    '            createHashMapFromArray [',
    '                ["id", "sb_yield_l1"],',
    '                ["voiceProfile", "npc_sandbox_yield_leader"],',
    '                ["speakerName", "Ram-Guard Sergeant"],',
    '                ["text", "Hold your fire, Tau-ri! My escort is down. Ask what you will of the quarry vault."],',
    '                ["durationSec", 4.5]',
    '            ],',
    '            createHashMapFromArray [',
    '                ["id", "sb_yield_l2"],',
    '                ["voiceProfile", "sg2_mercer"],',
    '                ["speakerName", "Major Callum Mercer"],',
    '                ["text", "Drop the staff weapon and tell us how Baken seals the box-canyon choke."],',
    '                ["durationSec", 4.0]',
    '            ]',
    '        ]],',
    '        ["choices", [',
    '            createHashMapFromArray [',
    '                ["id", "sb_yield_spare"],',
    '                ["label", "[Diplomatic] Spare him and extract Quarry fissure intel"],',
    '                ["lane", "diplomatic"],',
    '                ["specialist", ""],',
    '                ["requiresConsciousNearby", []],',
    '                ["fallback", false],',
    '                ["requiresFlags", createHashMap],',
    '                ["setFlags", createHashMapFromArray [["sandbox_jaffa_spared", true]]],',
    '                ["attachSquadmates", []],',
    '                ["nextNodeId", ""]',
    '            ],',
    '            createHashMapFromArray [',
    '                ["id", "sb_yield_detain"],',
    '                ["label", "[Tactical] Secure prisoner and move to Quarry rim"],',
    '                ["lane", "tactical"],',
    '                ["specialist", ""],',
    '                ["requiresConsciousNearby", []],',
    '                ["fallback", true],',
    '                ["requiresFlags", createHashMap],',
    '                ["setFlags", createHashMapFromArray [["sandbox_jaffa_spared", false]]],',
    '                ["attachSquadmates", []],',
    '                ["nextNodeId", ""]',
    '            ]',
    '        ]]',
    '    ]],',
    '    ["sandbox_sterling_dhd", createHashMapFromArray [',
    '        ["id", "sandbox_sterling_dhd"],',
    '        ["sceneId", "scene_sandbox_dhd"],',
    '        ["zoneId", "zone_abydos_gate"],',
    '        ["triggerId", "trig_sterling_dhd_preview"],',
    '        ["kind", "vignette"],',
    '        ["speaker", "sg2_sterling"],',
    '        ["speakerUnitId", "sg2_sterling"],',
    '        ["povUnitId", "sg2_sterling"],',
    '        ["povPortraitId", "portrait_sterling"],',
    '        ["portraitId", "portrait_sterling"],',
    '        ["backdropId", ""],',
    '        ["backdropFlip", false],',
    '        ["engagementPosture", "First Contact"],',
    '        ["isTerminal", true],',
    '        ["commitsSeasonDossier", false],',
    '        ["lines", [',
    '            createHashMapFromArray [',
    '                ["id", "sb_dhd_l1"],',
    '                ["voiceProfile", "sg2_sterling"],',
    '                ["speakerName", "Dr. Julian Sterling"],',
    '                ["text", "Look at the Abydos DHD pedestal. The seventh chevron return glyph matches Carter\'s cartouche notes."],',
    '                ["durationSec", 4.5]',
    '            ],',
    '            createHashMapFromArray [',
    '                ["id", "sb_dhd_l2"],',
    '                ["voiceProfile", "npc_baken"],',
    '                ["speakerName", "Baken (Ram-Guard Commander)"],',
    '                ["text", "Do not touch the stone of the Chappa\'ai without Khnum\'s seal, stranger."],',
    '                ["durationSec", 4.0]',
    '            ]',
    '        ]],',
    '        ["choices", [',
    '            createHashMapFromArray [',
    '                ["id", "sb_dhd_log"],',
    '                ["label", "Log Earth return sequence and return to Mercer"],',
    '                ["lane", "science"],',
    '                ["specialist", "sg2_sterling"],',
    '                ["requiresConsciousNearby", []],',
    '                ["fallback", false],',
    '                ["requiresFlags", createHashMap],',
    '                ["setFlags", createHashMapFromArray [["sandbox_sterling_dhd_inspected", true]]],',
    '                ["attachSquadmates", []],',
    '                ["nextNodeId", ""]',
    '            ],',
    '            createHashMapFromArray [',
    '                ["id", "sb_dhd_close"],',
    '                ["label", "Step back from the DHD"],',
    '                ["lane", "tactical"],',
    '                ["specialist", ""],',
    '                ["requiresConsciousNearby", []],',
    '                ["fallback", true],',
    '                ["requiresFlags", createHashMap],',
    '                ["setFlags", createHashMap],',
    '                ["attachSquadmates", []],',
    '                ["nextNodeId", ""]',
    '            ]',
    '        ]]',
    '    ]]',
    '];',
    '',
    'SG2_EP_FIELD_BANTER = createHashMapFromArray [',
    '    ["banter_ramp_mismatch", createHashMapFromArray [',
    '        ["id", "banter_ramp_mismatch"],',
    '        ["triggerId", "trig_gate_transit_abydos"],',
    '        ["playOnce", false],',
    '        ["cooldownSeconds", 2],',
    '        ["requiresConscious", []],',
    '        ["fallbackBanterId", ""],',
    '        ["requiresFlags", createHashMap],',
    '        ["forbiddenFlags", createHashMap],',
    '        ["lines", [',
    '            createHashMapFromArray [',
    '                ["id", "sb_banter_ramp_1"],',
    '                ["voiceProfile", "sg2_boone"],',
    '                ["speakerName", "MCPO Marcus Boone"],',
    '                ["portraitId", "portrait_boone"],',
    '                ["text", "Boss, we stepped onto Abydos in On-Base Blue. Next time hit the SGC Armory before dialing."],',
    '                ["durationSec", 4.0]',
    '            ]',
    '        ]]',
    '    ]],',
    '    ["banter_parked_glider", createHashMapFromArray [',
    '        ["id", "banter_parked_glider"],',
    '        ["triggerId", "trig_parked_glider"],',
    '        ["playOnce", false],',
    '        ["cooldownSeconds", 2],',
    '        ["requiresConscious", []],',
    '        ["fallbackBanterId", ""],',
    '        ["requiresFlags", createHashMap],',
    '        ["forbiddenFlags", createHashMap],',
    '        ["lines", [',
    '            createHashMapFromArray [',
    '                ["id", "sb_banter_glider_1"],',
    '                ["voiceProfile", "sg2_hale"],',
    '                ["speakerName", "Capt. Simon Hale"],',
    '                ["portraitId", "portrait_hale"],',
    '                ["text", "Eyes east - parked Death Glider on the ridge. Either Khnum\'s scouts landed or it is a forward picket."],',
    '                ["durationSec", 4.2]',
    '            ]',
    '        ]]',
    '    ]],',
    '    ["banter_sandstorm", createHashMapFromArray [',
    '        ["id", "banter_sandstorm"],',
    '        ["triggerId", "trig_sandstorm"],',
    '        ["playOnce", false],',
    '        ["cooldownSeconds", 2],',
    '        ["requiresConscious", []],',
    '        ["fallbackBanterId", ""],',
    '        ["requiresFlags", createHashMap],',
    '        ["forbiddenFlags", createHashMap],',
    '        ["lines", [',
    '            createHashMapFromArray [',
    '                ["id", "sb_banter_storm_1"],',
    '                ["voiceProfile", "sg2_mercer"],',
    '                ["speakerName", "Major Callum Mercer"],',
    '                ["portraitId", "portrait_mercer"],',
    '                ["text", "Sandstorm rolling in across the dunes. Visibility is dropping fast - stay tight on my six."],',
    '                ["durationSec", 4.0]',
    '            ]',
    '        ]]',
    '    ]]',
    '];',
    '',
    'SG2_fnc_initSandboxGliderPatrol = {',
    '    params [["_glider", objNull, [objNull]]];',
    '    if (!isServer || {isNull _glider}) exitWith {false};',
    '    if (_glider getVariable ["sg2_glider_patrol_init", false]) exitWith {true};',
    '    _glider setVariable ["sg2_glider_patrol_init", true, true];',
    '',
    '    private _grp = createVehicleCrew _glider;',
    '    if (!isNull _grp) then {',
    '        _glider flyInHeight 90;',
    '        _grp setBehaviour "SAFE";',
    '        _grp setSpeedMode "LIMITED";',
    '        _grp setCombatMode "YELLOW";',
    '        {',
    '            private _wp = _grp addWaypoint [_x, 0];',
    '            _wp setWaypointType "MOVE";',
    '            _wp setWaypointSpeed "LIMITED";',
    '        } forEach [',
    '            [3800, 3800, 90],',
    '            [3980, 3980, 90],',
    '            [4580, 4140, 90],',
    '            [3620, 4320, 90]',
    '        ];',
    '        private _cycleWp = _grp addWaypoint [[3800, 3800, 90], 0];',
    '        _cycleWp setWaypointType "CYCLE";',
    '    };',
    '    true',
    '};',
    '',
    'SG2_fnc_teleportSquadToAbydos = {',
    '    private _targetPos = [3800, 3848, 0];',
    '    private _gate = missionNamespace getVariable ["sg2_gate_offworld", objNull];',
    '    if (!isNull _gate) then {',
    '        private _dir = getDir _gate;',
    '        _targetPos = (ASLToAGL (getPosASL _gate)) vectorAdd [sin _dir * 5, cos _dir * 5, 0];',
    '    };',
    '    [_targetPos, 0] call SG2_fnc_executeGateTransit;',
    '    if (!isNil "SG2_fnc_clearSgcWalkMode") then { [] call SG2_fnc_clearSgcWalkMode; };',
    '    if (!isNil "SG2_fnc_restoreExteriorRenderState") then { [] call SG2_fnc_restoreExteriorRenderState; };',
    '    missionNamespace setVariable ["sg2_player_offworld", true];',
    '    if (hasInterface) then { hintSilent "Teleported SG-2 to Abydos Pyramid Arrival."; };',
    '    true',
    '};',
    '',
    'SG2_fnc_cycleSandboxBanter = {',
    '    private _ids = ["banter_ramp_mismatch", "banter_parked_glider", "banter_sandstorm"];',
    '    private _idx = missionNamespace getVariable ["sg2_sandbox_banter_idx", 0];',
    '    private _chosen = _ids select (_idx mod (count _ids));',
    '    missionNamespace setVariable ["sg2_sandbox_banter_idx", _idx + 1];',
    '    if (!isNil "SG2_fnc_playFieldBanter") then {',
    '        [_chosen] call SG2_fnc_playFieldBanter;',
    '    };',
    '    true',
    '};',
    '',
    'SG2_fnc_spawnCirclingDeathGlider = {',
    '    if (!isServer) exitWith {false};',
    '    private _existing = missionNamespace getVariable ["sg2_circling_glider", objNull];',
    '    if (!isNull _existing && {alive _existing}) exitWith {',
    '        if (hasInterface) then { hintSilent "Circling Death Glider is already airborne."; };',
    '        true',
    '    };',
    '    private _glider = createVehicle ["SG_DeathGlider_heli", [3950, 4050, 90], [], 0, "FLY"];',
    '    _glider allowDamage false;',
    '    missionNamespace setVariable ["sg2_circling_glider", _glider, true];',
    '    createVehicleCrew _glider;',
    '    [_glider] call SG2_fnc_initSandboxGliderPatrol;',
    '    if (hasInterface) then { hintSilent "Spawned circling Death Glider over Abydos."; };',
    '    true',
    '};',
    '',
    'SG2_fnc_initAbydosSandbox = {',
    '    if (isServer) then {',
    '        if (isNull (nearestObject [[250, 250, 0], "sga_sgc_base"])) then {',
    '            private _pad = createVehicle ["Land_HelipadSquare_F", [238.09, 244.0, 0], [], 0, "CAN_COLLIDE"];',
    '            _pad allowDamage false;',
    '        };',
    '        {',
    '            private _rock = missionNamespace getVariable [_x, objNull];',
    '            if (!isNull _rock) then { _rock hideObjectGlobal true; };',
    '        } forEach ["sg2_rockfall_1", "sg2_rockfall_2", "sg2_rockfall_3"];',
    '',
    '        private _p1 = missionNamespace getVariable ["sg2_patrol_1_leader", objNull];',
    '        if (!isNull _p1 && {!isNil "SG2_fnc_registerPatrolLeader"}) then {',
    '            [_p1] call SG2_fnc_registerPatrolLeader;',
    '        };',
    '',
    '        private _yieldLeader = missionNamespace getVariable ["npc_sandbox_yield_leader", objNull];',
    '        if (!isNull _yieldLeader && {!isNil "SG2_fnc_registerYieldedLeader"}) then {',
    '            [_yieldLeader, "sandbox_yield_interrogation", group _yieldLeader] call SG2_fnc_registerYieldedLeader;',
    '        };',
    '    };',
    '',
    '    if (hasInterface) then {',
    '        private _armoryTargets = [',
    '            missionNamespace getVariable ["sg2_sterling", objNull],',
    '            missionNamespace getVariable ["sg2_sgc_armory_console", objNull]',
    '        ];',
    '        {',
    '            if (!isNull _x) then {',
    '                _x addAction [',
    '                    "Open SG-2 Armory (B-004)",',
    '                    { [] call SG2_fnc_openArmoryDialog; },',
    '                    nil, 6, true, true, "", "true", 6',
    '                ];',
    '            };',
    '        } forEach _armoryTargets;',
    '',
    '        private _dhd = missionNamespace getVariable ["sg2_abydos_dhd", objNull];',
    '        if (!isNull _dhd) then {',
    '            _dhd addAction [',
    '                "Dial Earth & Transmit SG-2 GDO",',
    '                { [6, "sg2_gate_offworld"] call SG2_fnc_startOffworldReturnDial; },',
    '                nil, 6, true, true, "", "true", 6',
    '            ];',
    '        };',
    '',
    '        private _baken = missionNamespace getVariable ["npc_baken", objNull];',
    '        if (!isNull _baken) then {',
    '            _baken addAction [',
    '                "Preview Sterling DHD POV Vignette",',
    '                { ["sandbox_sterling_dhd"] call SG2_fnc_openDialogueNode; },',
    '                nil, 6, true, true, "", "true", 6',
    '            ];',
    '        };',
    '',
    '        private _quarryConsole = missionNamespace getVariable ["sg2_quarry_console", objNull];',
    '        if (!isNull _quarryConsole) then {',
    '            _quarryConsole addAction [',
    '                "Trigger Quarry Rockfall",',
    '                { [["sg2_rockfall_1", "sg2_rockfall_2", "sg2_rockfall_3"], "sg2_rockfall_1"] call SG2_fnc_triggerQuarryRockfall; },',
    '                nil, 6, true, true, "", "true", 6',
    '            ];',
    '            _quarryConsole addAction [',
    '                "Swap Slot 4 -> Talia",',
    '                { ["sg2_sterling_dhd_anchor", "sg2_talia_swap_anchor"] call SG2_fnc_swapSlot4SterlingToTalia; },',
    '                nil, 5.5, true, true, "", "true", 6',
    '            ];',
    '        };',
    '',
    '        if (!isNull player) then {',
    '            player addAction ["[Sandbox] Open Armory (B-004)", { [] call SG2_fnc_openArmoryDialog; }, nil, 1.5, false, true];',
    '            player addAction ["[Sandbox] Toggle Sandstorm", { [!(missionNamespace getVariable ["sg2_sandstorm_active", false]), 2] call SG2_fnc_setSandstormActive; }, nil, 1.4, false, true];',
    '            player addAction ["[Sandbox] Play Field Banter", { [] call SG2_fnc_cycleSandboxBanter; }, nil, 1.3, false, true];',
    '            player addAction ["[Sandbox] Trigger Quarry Rockfall", { [["sg2_rockfall_1", "sg2_rockfall_2", "sg2_rockfall_3"], "sg2_rockfall_1"] call SG2_fnc_triggerQuarryRockfall; }, nil, 1.2, false, true];',
    '            player addAction ["[Sandbox] Swap Slot 4 -> Talia", { ["sg2_sterling_dhd_anchor", "sg2_talia_swap_anchor"] call SG2_fnc_swapSlot4SterlingToTalia; }, nil, 1.1, false, true];',
    '            player addAction ["[Sandbox] Preview Sterling 2D POV Dialogue", { ["sandbox_sterling_dhd"] call SG2_fnc_openDialogueNode; }, nil, 1.0, false, true];',
    '            player addAction ["[Sandbox] Spawn Circling Death Glider", { [] call SG2_fnc_spawnCirclingDeathGlider; }, nil, 0.95, false, true];',
    '            player addAction ["[Sandbox] Teleport to Abydos Pyramid", { [] call SG2_fnc_teleportSquadToAbydos; }, nil, 0.9, false, true];',
    '            player addAction ["[Sandbox] Audit Prop Placement", { [] call SG2_fnc_auditPlacement; }, nil, 0.85, false, true];',
    '        };',
    '    };',
    '',
    '    true',
    '};',
    '',
  ].join('\n');
}

export function buildAbydosSandboxTerrainPadsSqf() {
  const padLines = ABYDOS_SANDBOX_TERRAIN_PADS.map(
    (p, idx) =>
      `    ["${p.id}", [${p.center[0]}, ${p.center[1]}], ${p.flatRadius}, ${p.blendRadius}, ${p.targetAsl}]${
        idx < ABYDOS_SANDBOX_TERRAIN_PADS.length - 1 ? ',' : ''
      }`,
  );
  return [
    '// Generated by scripts/build-abydos-sandbox.mjs (Cattle, Not Pets)',
    '// Declarative cosine-feathered Terrain Pads (setTerrainHeight) shared by Eden and runtime.',
    '',
    'SG2_TERRAIN_PADS = [',
    ...padLines,
    '];',
    '',
  ].join('\n');
}

export function buildAbydosSandboxInitSqf() {
  return [
    '// Generated by scripts/build-abydos-sandbox.mjs (Cattle, Not Pets)',
    '',
    'call compile preprocessFileLineNumbers "functions\\fn_terrainPads.sqf";',
    'call compile preprocessFileLineNumbers "terrain_pads.sqf";',
    'if (!isNil "SG2_TERRAIN_PADS") then {',
    '    [SG2_TERRAIN_PADS] call SG2_fnc_applyTerrainPads;',
    '};',
    '[] call SG2_fnc_registerTerrainPadSaveHandler;',
    '',
    'call compile preprocessFileLineNumbers "functions\\fn_stagedState.sqf";',
    'call compile preprocessFileLineNumbers "functions\\fn_portraitDialogue.sqf";',
    'call compile preprocessFileLineNumbers "functions\\fn_engagementPosture.sqf";',
    'call compile preprocessFileLineNumbers "functions\\fn_gateTransit.sqf";',
    'call compile preprocessFileLineNumbers "functions\\fn_sgcHub.sqf";',
    'call compile preprocessFileLineNumbers "functions\\fn_combatFeel.sqf";',
    'call compile preprocessFileLineNumbers "functions\\fn_interiorManager.sqf";',
    'call compile preprocessFileLineNumbers "functions\\fn_sgcAmbientCrew.sqf";',
    'call compile preprocessFileLineNumbers "functions\\fn_openingCredits.sqf";',
    'call compile preprocessFileLineNumbers "functions\\fn_armory.sqf";',
    'call compile preprocessFileLineNumbers "functions\\fn_fieldBanter.sqf";',
    'call compile preprocessFileLineNumbers "functions\\fn_ep01WorldFx.sqf";',
    '',
    'call compile preprocessFileLineNumbers "sandbox_data.sqf";',
    '',
    '[] call SG2_fnc_initStagedState;',
    '[] call SG2_fnc_initCombatFeel;',
    '',
    '{',
    '    private _u = missionNamespace getVariable [_x, objNull];',
    '    if (!isNull _u) then {',
    '        [_u] call SG2_fnc_handleSquadmateDamage;',
    '    };',
    '} forEach ["sg2_mercer", "sg2_boone", "sg2_hale", "sg2_sterling", "sg2_talia"];',
    '',
    '[] call SG2_fnc_initAbydosSandbox;',
    '',
  ].join('\n');
}

function copyRuntimeDir(srcDir, destDir, extension) {
  fs.mkdirSync(destDir, { recursive: true });
  const copied = [];
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith(extension)) continue;
    const content = fs.readFileSync(path.join(srcDir, entry.name), 'utf8');
    if (sanitizeNoEmDash(content) !== content) {
      throw new Error(`Em-dash violation detected in runtime file ${entry.name}`);
    }
    fs.writeFileSync(path.join(destDir, entry.name), content, 'utf8');
    copied.push(entry.name);
  }
  return copied.sort();
}

export function buildAbydosSandbox(options = {}) {
  const rootDir = path.resolve(options.rootDir ?? DEFAULT_REPO_ROOT);
  const outDir = path.resolve(
    options.outDir ?? path.join(rootDir, 'build', 'missions', SANDBOX_MISSION_NAME),
  );
  const armaDocsDir = options.armaDocsDir ?? DEFAULT_ARMA_DOCS_DIR;
  const syncDocs = options.syncDocs ?? true;

  const missionSqmText = buildAbydosSandboxMissionSqm();
  const descriptionExtText = buildAbydosSandboxDescriptionExt();
  const initSqfText = buildAbydosSandboxInitSqf();
  const sandboxDataText = buildAbydosSandboxDataSqf();
  const terrainPadsSqfText = buildAbydosSandboxTerrainPadsSqf();

  const generatedFiles = [
    ['mission.sqm', missionSqmText],
    ['description.ext', descriptionExtText],
    ['init.sqf', initSqfText],
    ['sandbox_data.sqf', sandboxDataText],
    ['terrain_pads.sqf', terrainPadsSqfText],
  ];

  for (const [label, content] of generatedFiles) {
    if (sanitizeNoEmDash(content) !== content) {
      throw new Error(`Em-dash violation detected in generated ${label}`);
    }
    if (content.includes('SGA_SGC_OLIVE')) {
      throw new Error(`Forbidden uniform classname SGA_SGC_OLIVE found in ${label}`);
    }
    const syntaxErrors = validateSqfBracketBalance(content, label);
    if (syntaxErrors.length > 0) {
      throw new Error(`Bracket/quote balance failure in ${label}:\n${syntaxErrors.join('\n')}`);
    }
  }

  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });

  fs.writeFileSync(path.join(outDir, 'mission.sqm'), missionSqmText, 'utf8');
  fs.writeFileSync(path.join(outDir, 'description.ext'), descriptionExtText, 'utf8');
  fs.writeFileSync(path.join(outDir, 'init.sqf'), initSqfText, 'utf8');
  fs.writeFileSync(path.join(outDir, 'sandbox_data.sqf'), sandboxDataText, 'utf8');
  fs.writeFileSync(path.join(outDir, 'terrain_pads.sqf'), terrainPadsSqfText, 'utf8');

  const uiCopied = copyRuntimeDir(
    path.join(rootDir, 'src', 'runtime', 'ui'),
    path.join(outDir, 'ui'),
    '.hpp',
  );
  const functionsCopied = copyRuntimeDir(
    path.join(rootDir, 'src', 'runtime', 'functions'),
    path.join(outDir, 'functions'),
    '.sqf',
  );

  let copiedToDocs = false;
  let docsTargetDir = null;
  if (syncDocs) {
    const docsMissionsParent = path.join(armaDocsDir, 'missions');
    if (fs.existsSync(docsMissionsParent)) {
      docsTargetDir = path.join(docsMissionsParent, SANDBOX_MISSION_NAME);
      fs.rmSync(docsTargetDir, { recursive: true, force: true });
      fs.cpSync(outDir, docsTargetDir, { recursive: true });
      copiedToDocs = true;
    }
  }

  return {
    outDir,
    docsTargetDir,
    copiedToDocs,
    uiFilesCount: uiCopied.length,
    functionFilesCount: functionsCopied.length,
    addonsCount: SANDBOX_REQUIRED_ADDONS.length,
  };
}

function parseCliOptions(argv) {
  const parsed = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--out-dir') {
      const next = argv[i + 1];
      if (!next) throw new Error('Missing value after --out-dir');
      parsed.outDir = next;
      i += 1;
    } else if (arg.startsWith('--out-dir=')) {
      const value = arg.slice('--out-dir='.length);
      if (!value) throw new Error('Missing value in --out-dir=<path>');
      parsed.outDir = value;
    } else if (arg === '--no-docs') {
      parsed.syncDocs = false;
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
    const summary = buildAbydosSandbox(cli);
    console.log(
      `[abydos:build-sandbox] Built ${SANDBOX_MISSION_NAME} at ${path.relative(process.cwd(), summary.outDir)} ` +
        `(ui=${summary.uiFilesCount}, functions=${summary.functionFilesCount}, addons=${summary.addonsCount}, ` +
        `docsSync=${summary.copiedToDocs})`,
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[abydos:build-sandbox] ERROR: ${msg}`);
    process.exit(1);
  }
}
