/**
 * Builds the standalone SG2_Combat_Squad Eden Composition (header.sqe + composition.sqe)
 * containing the 4-member playable West combat squad (sg2_mercer, sg2_hale, sg2_boone, sg2_talia)
 * with combat-ready CUP/SGA/TRYK/MHFH loadouts and allowDamage enabled for combat testing.
 */

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  DEFAULT_ARMA_DOCS_DIR,
  cls,
  makeBlock,
  prop,
  sanitizeNoEmDash,
  serializeSqmDocument,
} from './build-sgc-hub-master.mjs';
import { validateSqfBracketBalance } from '../src/compiler/sqf-codegen.ts';

export const COMPOSITION_NAME = 'SG2_Combat_Squad';
export const COMPOSITION_AUTHOR = 'Stargate SG-2';
export const COMPOSITION_CATEGORY = 'SG2_SGC_Hub';
export const DEFAULT_COMBAT_SQUAD_OUT_DIR = path.join(
  DEFAULT_ARMA_DOCS_DIR,
  'compositions',
  COMPOSITION_NAME,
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
    face: 'MHF_Female_Medrano_Bun',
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

function buildCombatUnitBlock(member) {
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
      prop('position', [...member.position], true),
      prop('angles', [0, 0, 0], true),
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

/**
 * Generates header.sqe and composition.sqe for SG2_Combat_Squad, validates bracket/quote
 * balance and zero em-dash hygiene, and writes both files to outDir.
 */
export function buildSg2CombatSquadComposition(options = {}) {
  const outDir = path.resolve(options.outDir ?? DEFAULT_COMBAT_SQUAD_OUT_DIR);
  const headerText = buildCombatSquadHeaderSqe();
  const compositionText = buildCombatSquadCompositionSqe();

  for (const [label, content] of [
    ['header.sqe', headerText],
    ['composition.sqe', compositionText],
  ]) {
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

  return {
    outDir,
    headerPath,
    compositionPath,
    unitCount: COMBAT_SQUAD_MEMBERS.length,
    addonsCount: COMBAT_SQUAD_REQUIRED_ADDONS.length,
  };
}

function parseCliOutDir(argv) {
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--out-dir') {
      const next = argv[i + 1];
      if (!next) {
        throw new Error('Missing value after --out-dir');
      }
      return next;
    }
    if (arg.startsWith('--out-dir=')) {
      const value = arg.slice('--out-dir='.length);
      if (!value) {
        throw new Error('Missing value in --out-dir=<path>');
      }
      return value;
    }
  }
  return undefined;
}

const isMainEntry =
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href;

if (isMainEntry) {
  try {
    const outDir = parseCliOutDir(process.argv.slice(2));
    const summary = buildSg2CombatSquadComposition(outDir ? { outDir } : {});
    console.log(
      `[sg2:build-squad] Built ${COMPOSITION_NAME} (${summary.unitCount} units, ` +
        `${summary.addonsCount} addons) -> ${summary.outDir}`,
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[sg2:build-squad] ERROR: ${msg}`);
    process.exit(1);
  }
}
