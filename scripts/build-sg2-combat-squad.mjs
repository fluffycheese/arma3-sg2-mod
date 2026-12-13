/**
 * Builds the standalone SG2_Combat_Squad Eden Composition (header.sqe + composition.sqe)
 * and the sg2_combat_test.Stratis live combat sandbox mission containing the 4-member playable
 * West combat squad (sg2_mercer, sg2_hale, sg2_boone, sg2_talia) and 2 hostile Jaffa patrols.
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

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_REPO_ROOT = path.resolve(SCRIPT_DIR, '..');

export const COMPOSITION_NAME = 'SG2_Combat_Squad';
export const COMPOSITION_AUTHOR = 'Stargate SG-2';
export const COMPOSITION_CATEGORY = 'SG2_SGC_Hub';
export const DEFAULT_COMBAT_SQUAD_OUT_DIR = path.join(
  DEFAULT_ARMA_DOCS_DIR,
  'compositions',
  COMPOSITION_NAME,
);

export const DEFAULT_COMBAT_TEST_MISSION_NAME = 'sg2_combat_test.Stratis';
export const DEFAULT_COMBAT_TEST_MISSION_DIR = path.join(
  DEFAULT_ARMA_DOCS_DIR,
  'missions',
  DEFAULT_COMBAT_TEST_MISSION_NAME,
);

export const COMBAT_SQUAD_REQUIRED_ADDONS = [
  'A3_Characters_F',
  'A3_Weapons_F',
  'A3_Weapons_F_Explosives',
  'sga_sgc_units',
  'mhfh_heads',
  'TRYK_Uniform',
  'TRYK_Shemaghs',
  'xs_female_xs_f_base',
  'CUP_Weapons_MP5',
  'CUP_Weapons_M9',
  'CUP_Weapons_M16',
  'CUP_Weapons_M249',
  'CUP_Weapons_Ammunition',
];

export const COMBAT_TEST_REQUIRED_ADDONS = [
  'A3_Characters_F',
  'A3_Weapons_F',
  'A3_Weapons_F_Explosives',
  'sga_sgc_units',
  'sga_jaffa',
  'mhfh_heads',
  'TRYK_Uniform',
  'TRYK_Shemaghs',
  'xs_female_xs_f_base',
  'CUP_Weapons_MP5',
  'CUP_Weapons_M9',
  'CUP_Weapons_M16',
  'CUP_Weapons_M249',
  'CUP_Weapons_Ammunition',
];

export const COMBAT_SQUAD_MEMBERS = [
  {
    id: 2,
    varName: 'sg2_mercer',
    type: 'B_Soldier_TL_F',
    side: 'West',
    flags: 7,
    isPlayer: true,
    rank: 'MAJOR',
    position: [0, 0, 0],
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
        typeName: 'SGA_SG1_Uniform',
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
    id: 3,
    varName: 'sg2_hale',
    type: 'B_engineer_F',
    side: 'West',
    flags: 5,
    isPlayable: true,
    rank: 'CAPTAIN',
    position: [-2.5, 0, -2.5],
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
        typeName: 'SGA_SG1_Uniform',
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
    id: 4,
    varName: 'sg2_boone',
    type: 'B_soldier_AR_F',
    side: 'West',
    flags: 5,
    isPlayable: true,
    rank: 'SERGEANT',
    position: [2.5, 0, -2.5],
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
        typeName: 'SGA_SG1_Uniform',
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
    id: 5,
    varName: 'sg2_talia',
    type: 'xs_female',
    side: 'West',
    flags: 5,
    isPlayable: true,
    rank: 'CORPORAL',
    position: [0, 0, -4.5],
    description: 'Talia of Abydos (SG-2 Linguist)',
    init: "this setName ['Talia of Abydos','Talia','of Abydos'];",
    face: 'xs_f_face_Nidia',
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
        typeName: 'TRYK_U_B_PCUODs',
        items: [{ name: 'FirstAidKit', count: 2 }],
        magazines: [{ name: 'CUP_15Rnd_9x19_M9', count: 2, ammoLeft: 15 }],
      },
      vest: {
        typeName: 'SGA_sgc_vest',
        magazines: [{ name: 'CUP_30Rnd_9x19_MP5', count: 5, ammoLeft: 30 }],
      },
      map: 'ItemMap',
      compass: 'ItemCompass',
      watch: 'ItemWatch',
      radio: 'ItemRadio',
      goggles: 'TRYK_Shemagh',
    },
  },
];

export const JAFFA_PATROL_SQUADS = [
  {
    squadId: 'jaffa_patrol_1',
    units: [
      {
        varName: 'jaffa_p1_leader',
        type: 'sga_jaffa_leader',
        rank: 'SERGEANT',
        position: [2060, 0, 5540],
      },
      {
        varName: 'jaffa_p1_guard',
        type: 'sga_jaffa_serpent_guard_open',
        rank: 'CORPORAL',
        position: [2057, 0, 5542],
      },
      {
        varName: 'jaffa_p1_warrior',
        type: 'sga_jaffa',
        rank: 'PRIVATE',
        position: [2063, 0, 5542],
      },
    ],
    waypoints: [
      [2060, 0, 5540],
      [2045, 0, 5540],
      [2045, 0, 5515],
      [2075, 0, 5515],
    ],
  },
  {
    squadId: 'jaffa_patrol_2',
    units: [
      {
        varName: 'jaffa_p2_leader',
        type: 'sga_jaffa_leader',
        rank: 'SERGEANT',
        position: [2110, 0, 5480],
      },
      {
        varName: 'jaffa_p2_guard',
        type: 'sga_jaffa_serpent_guard_open',
        rank: 'CORPORAL',
        position: [2107, 0, 5482],
      },
      {
        varName: 'jaffa_p2_warrior',
        type: 'sga_jaffa',
        rank: 'PRIVATE',
        position: [2113, 0, 5482],
      },
    ],
    waypoints: [
      [2110, 0, 5480],
      [2090, 0, 5480],
      [2090, 0, 5455],
      [2125, 0, 5455],
    ],
  },
];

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

function buildCombatInventoryClass(inv) {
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
  entries.push(prop('map', inv.map));
  entries.push(prop('compass', inv.compass));
  entries.push(prop('watch', inv.watch));
  entries.push(prop('radio', inv.radio));
  if (inv.goggles) {
    entries.push(prop('goggles', inv.goggles));
  }
  return cls('Inventory', entries);
}

function buildCombatUnitBlock(member, options = {}) {
  const position = options.position ?? member.position;
  const angles = options.angles ?? [0, 0, 0];

  const attrEntries = [
    prop('name', member.varName),
    prop('description', member.description),
    prop('rank', member.rank),
  ];
  if (member.isPlayer) {
    attrEntries.push(prop('isPlayer', 1));
  }
  if (member.isPlayable) {
    attrEntries.push(prop('isPlayable', 1));
  }
  attrEntries.push(prop('init', member.init));
  attrEntries.push(buildCombatInventoryClass(member.inventory));

  const customAttrs = cls('CustomAttributes', [
    cls('Attribute0', [
      prop('property', 'face'),
      prop('expression', '_this setface _value;'),
      cls('Value', [
        cls('data', [
          prop('singleType', 'STRING'),
          prop('value', member.face),
        ]),
      ]),
    ]),
    prop('nAttributes', 1),
  ]);

  return makeBlock([
    prop('dataType', 'Object'),
    cls('PositionInfo', [
      prop('position', [...position], true),
      prop('angles', [...angles], true),
    ]),
    prop('side', member.side),
    prop('flags', member.flags),
    cls('Attributes', attrEntries),
    prop('id', member.id),
    prop('type', member.type),
    prop('atlOffset', 0),
    customAttrs,
  ]);
}

function buildJaffaUnitBlock(unit) {
  return makeBlock([
    prop('dataType', 'Object'),
    cls('PositionInfo', [
      prop('position', [...unit.position], true),
      prop('angles', [0, 0, 0], true),
    ]),
    prop('side', 'East'),
    prop('flags', 5),
    cls('Attributes', [
      prop('name', unit.varName),
      prop('rank', unit.rank),
      prop('init', ''),
    ]),
    prop('id', 0),
    prop('type', unit.type),
    prop('atlOffset', 0),
  ]);
}

function buildJaffaWaypointBlock(wpPos, wpType) {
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

function buildJaffaPatrolGroupBlock(squad) {
  const groupEntities = [prop('items', squad.units.length + squad.waypoints.length + 1)];
  let entityIdx = 0;

  for (const unit of squad.units) {
    groupEntities.push({
      kind: 'class',
      name: `Item${entityIdx}`,
      block: buildJaffaUnitBlock(unit),
    });
    entityIdx += 1;
  }

  for (const wpPos of squad.waypoints) {
    groupEntities.push({
      kind: 'class',
      name: `Item${entityIdx}`,
      block: buildJaffaWaypointBlock(wpPos, 'Move'),
    });
    entityIdx += 1;
  }

  groupEntities.push({
    kind: 'class',
    name: `Item${entityIdx}`,
    block: buildJaffaWaypointBlock(squad.waypoints[0], 'Cycle'),
  });

  return makeBlock([
    prop('dataType', 'Group'),
    prop('side', 'East'),
    cls('Entities', groupEntities),
    cls('Attributes', [
      prop('combatMode', 'YELLOW'),
      prop('behaviour', 'SAFE'),
    ]),
    prop('id', 0),
    prop('atlOffset', 0),
  ]);
}

export function buildCombatSquadHeaderSqe() {
  const block = makeBlock([
    prop('version', 54),
    prop('name', COMPOSITION_NAME),
    prop('author', COMPOSITION_AUTHOR),
    prop('category', COMPOSITION_CATEGORY),
    prop('requiredAddons', [...COMBAT_SQUAD_REQUIRED_ADDONS], true),
  ]);
  return `${serializeSqmDocument(block, 0)}\n`;
}

export function buildCombatSquadCompositionSqe() {
  const groupEntities = [prop('items', COMBAT_SQUAD_MEMBERS.length)];
  COMBAT_SQUAD_MEMBERS.forEach((member, idx) => {
    groupEntities.push({
      kind: 'class',
      name: `Item${idx}`,
      block: buildCombatUnitBlock(member),
    });
  });

  const squadGroup = makeBlock([
    prop('dataType', 'Group'),
    prop('side', 'West'),
    cls('Entities', groupEntities),
    cls('Attributes', [
      prop('combatMode', 'YELLOW'),
      prop('behaviour', 'AWARE'),
    ]),
    prop('id', 1),
    prop('atlOffset', 0),
  ]);

  const itemsBlock = makeBlock([
    prop('items', 1),
    { kind: 'class', name: 'Item0', block: squadGroup },
  ]);

  const compAst = makeBlock([
    prop('version', 54),
    prop('center', [0, 0, 0], true),
    { kind: 'class', name: 'items', block: itemsBlock },
  ]);
  return `${serializeSqmDocument(compAst, 0)}\n`;
}

export function buildCombatTestMissionSqm() {
  const squadAnchor = [2060, 0, 5650];
  const squadAngles = [0, 3.141593, 0];

  const sg2GroupEntities = [prop('items', COMBAT_SQUAD_MEMBERS.length)];
  COMBAT_SQUAD_MEMBERS.forEach((member, idx) => {
    const worldPos = [
      squadAnchor[0] - member.position[0],
      0,
      squadAnchor[2] - member.position[2],
    ];
    sg2GroupEntities.push({
      kind: 'class',
      name: `Item${idx}`,
      block: buildCombatUnitBlock(member, {
        position: worldPos,
        angles: squadAngles,
      }),
    });
  });

  const sg2Group = makeBlock([
    prop('dataType', 'Group'),
    prop('side', 'West'),
    cls('Entities', sg2GroupEntities),
    cls('Attributes', [
      prop('combatMode', 'YELLOW'),
      prop('behaviour', 'AWARE'),
    ]),
    prop('id', 0),
    prop('atlOffset', 0),
  ]);

  const allGroups = [sg2Group, ...JAFFA_PATROL_SQUADS.map((sq) => buildJaffaPatrolGroupBlock(sq))];
  const missionEntities = makeBlock([
    prop('items', allGroups.length),
    ...allGroups.map((groupBlock, idx) => ({
      kind: 'class',
      name: `Item${idx}`,
      block: groupBlock,
    })),
  ]);

  const maxId = reindexEntitiesAndIds(missionEntities, { nextId: 1 });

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
        prop('pos', [2060, 22, 5675], true),
        prop('dir', [0, -0.447214, -0.894427], true),
        prop('up', [0, 0.894427, -0.447214], true),
        prop('aside', [-1, 0, 0], true),
      ]),
    ]),
    prop('binarizationWanted', 0),
    prop('sourceName', 'sg2_combat_test'),
    prop('addons', [...COMBAT_TEST_REQUIRED_ADDONS], true),
    {
      kind: 'class',
      name: 'AddonsMetaData',
      block: buildAddonsMetaDataBlock(COMBAT_TEST_REQUIRED_ADDONS),
    },
    prop('randomSeed', 20260701),
    cls('ScenarioData', [
      prop('author', 'Stargate SG-2'),
      prop('overviewText', 'SG2: Combat Feel & Squad Sandbox on Stratis'),
      cls('Header', [
        prop('gameType', 'Coop'),
        prop('minPlayers', 1),
        prop('maxPlayers', 4),
      ]),
    ]),
    cls('Mission', [
      cls('Intel', [
        prop('briefingName', 'SG2: Combat Feel & Squad Sandbox'),
        prop(
          'overviewText',
          'Live Stratis combat sandbox for testing B-007 gunplay, quick orders, survivability, and Jaffa AI.',
        ),
        prop('startWeather', 0.1),
        prop('startWind', 0),
        prop('startWaves', 0),
        prop('forecastWeather', 0.1),
        prop('forecastWind', 0),
        prop('forecastWaves', 0),
        prop('forecastLightnings', 0),
        prop('year', 1997),
        prop('month', 8),
        prop('day', 1),
        prop('hour', 14),
        prop('minute', 30),
        prop('startFogDecay', 0.014),
        prop('forecastFogDecay', 0.014),
      ]),
      { kind: 'class', name: 'Entities', block: missionEntities },
    ]),
  ]);

  return `${serializeSqmDocument(missionSqmAst, 0)}\n`;
}

export function buildCombatTestDescriptionExt() {
  return [
    '// Generated by scripts/build-sg2-combat-squad.mjs (Cattle, Not Pets)',
    '',
    'author = "Stargate SG-2";',
    'onLoadName = "SG2: Combat Feel & Squad Sandbox";',
    'briefingName = "SG2: Combat Feel & Squad Sandbox";',
    'onLoadMission = "Stratis Live Combat Sandbox (SG-2 Squad vs Jaffa Patrols)";',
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
  ].join('\n');
}

export function buildCombatTestInitSqf() {
  return [
    '// Generated by scripts/build-sg2-combat-squad.mjs (Cattle, Not Pets)',
    '',
    'call compile preprocessFileLineNumbers "functions\\fn_engagementPosture.sqf";',
    'call compile preprocessFileLineNumbers "functions\\fn_combatFeel.sqf";',
    '',
    '[] call SG2_fnc_initCombatFeel;',
    '',
  ].join('\n');
}

/**
 * Generates SG2_Combat_Squad (header.sqe + composition.sqe) and sg2_combat_test.Stratis
 * mission files, validates bracket/quote balance and zero em-dash hygiene, and writes outputs.
 */
export function buildSg2CombatSquadComposition(options = {}) {
  const rootDir = path.resolve(options.rootDir ?? DEFAULT_REPO_ROOT);
  const outDir = path.resolve(options.outDir ?? DEFAULT_COMBAT_SQUAD_OUT_DIR);
  const missionDir = path.resolve(
    options.missionDir ??
      (options.outDir
        ? path.join(path.dirname(outDir), DEFAULT_COMBAT_TEST_MISSION_NAME)
        : DEFAULT_COMBAT_TEST_MISSION_DIR),
  );

  const headerText = buildCombatSquadHeaderSqe();
  const compositionText = buildCombatSquadCompositionSqe();
  const missionSqmText = buildCombatTestMissionSqm();
  const descriptionExtText = buildCombatTestDescriptionExt();
  const initSqfText = buildCombatTestInitSqf();

  const runtimeFunctionsDir = path.join(rootDir, 'src', 'runtime', 'functions');
  const fnEngagementText = fs.readFileSync(
    path.join(runtimeFunctionsDir, 'fn_engagementPosture.sqf'),
    'utf8',
  );
  const fnCombatFeelText = fs.readFileSync(
    path.join(runtimeFunctionsDir, 'fn_combatFeel.sqf'),
    'utf8',
  );

  const outputsToValidate = [
    ['header.sqe', headerText],
    ['composition.sqe', compositionText],
    ['mission.sqm', missionSqmText],
    ['description.ext', descriptionExtText],
    ['init.sqf', initSqfText],
    ['functions/fn_engagementPosture.sqf', fnEngagementText],
    ['functions/fn_combatFeel.sqf', fnCombatFeelText],
  ];

  for (const [label, content] of outputsToValidate) {
    if (sanitizeNoEmDash(content) !== content) {
      throw new Error(`Em-dash violation detected in generated ${label}`);
    }
    const syntaxErrors = validateSqfBracketBalance(content, label);
    if (syntaxErrors.length > 0) {
      throw new Error(`Bracket/quote balance failure in ${label}:\n${syntaxErrors.join('\n')}`);
    }
  }

  fs.mkdirSync(outDir, { recursive: true });
  const headerPath = path.join(outDir, 'header.sqe');
  const compositionPath = path.join(outDir, 'composition.sqe');
  fs.writeFileSync(headerPath, headerText, 'utf8');
  fs.writeFileSync(compositionPath, compositionText, 'utf8');

  const missionFunctionsDir = path.join(missionDir, 'functions');
  fs.mkdirSync(missionFunctionsDir, { recursive: true });
  const missionSqmPath = path.join(missionDir, 'mission.sqm');
  const descriptionExtPath = path.join(missionDir, 'description.ext');
  const initSqfPath = path.join(missionDir, 'init.sqf');
  const missionFnEngagementPath = path.join(missionFunctionsDir, 'fn_engagementPosture.sqf');
  const missionFnCombatFeelPath = path.join(missionFunctionsDir, 'fn_combatFeel.sqf');

  fs.writeFileSync(missionSqmPath, missionSqmText, 'utf8');
  fs.writeFileSync(descriptionExtPath, descriptionExtText, 'utf8');
  fs.writeFileSync(initSqfPath, initSqfText, 'utf8');
  fs.writeFileSync(missionFnEngagementPath, fnEngagementText, 'utf8');
  fs.writeFileSync(missionFnCombatFeelPath, fnCombatFeelText, 'utf8');

  const enemyUnitCount = JAFFA_PATROL_SQUADS.reduce((sum, sq) => sum + sq.units.length, 0);

  return {
    outDir,
    headerPath,
    compositionPath,
    missionDir,
    missionSqmPath,
    descriptionExtPath,
    initSqfPath,
    functionFiles: ['functions/fn_engagementPosture.sqf', 'functions/fn_combatFeel.sqf'],
    unitCount: COMBAT_SQUAD_MEMBERS.length,
    enemyUnitCount,
    addonsCount: COMBAT_SQUAD_REQUIRED_ADDONS.length,
    missionAddonsCount: COMBAT_TEST_REQUIRED_ADDONS.length,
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
    } else if (arg === '--mission-dir') {
      const next = argv[i + 1];
      if (!next) throw new Error('Missing value after --mission-dir');
      parsed.missionDir = next;
      i += 1;
    } else if (arg.startsWith('--mission-dir=')) {
      const value = arg.slice('--mission-dir='.length);
      if (!value) throw new Error('Missing value in --mission-dir=<path>');
      parsed.missionDir = value;
    }
  }
  return parsed;
}

const isMainEntry =
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href;

if (isMainEntry) {
  try {
    const cliOptions = parseCliOptions(process.argv.slice(2));
    const summary = buildSg2CombatSquadComposition(cliOptions);
    console.log(
      `[sg2:build-squad] Built ${COMPOSITION_NAME} (${summary.unitCount} units, ` +
        `${summary.addonsCount} addons) -> ${summary.outDir}\n` +
        `[sg2:build-squad] Built ${DEFAULT_COMBAT_TEST_MISSION_NAME} (${summary.unitCount} SG-2 + ` +
        `${summary.enemyUnitCount} Jaffa, ${summary.missionAddonsCount} addons) -> ${summary.missionDir}`,
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[sg2:build-squad] ERROR: ${msg}`);
    process.exit(1);
  }
}
