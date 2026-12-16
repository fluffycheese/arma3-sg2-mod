/**
 * Stamps playable 2-floor SGC Hub mission.sqm for Episode 0 (ep00.VR) from HHD_SGC_FULL + ep00 roster.
 * Usage: node scripts/build-ep00-mission.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadEpisodeManifest } from '../src/compiler/manifest-loader.ts';
import {
  EP00_BRIEFING_CHAIRS,
  EP00_BRIEFING_SG_LEADERS,
  EP00_ELEVATOR_INTERCOM_SPEC,
  EP00_STORY_CREW,
  SGC_AMBIENT_STAFF,
  VR_ANCHOR_SHIFT,
  resolveEpisodeSgcCrew,
  roundCoord,
  toVrPosition,
  validateSgcAmbientRoster,
} from '../src/compiler/sgc-hub-roster.ts';
import {
  validateMissionSqmThinContract,
  validateSqfBracketBalance,
} from '../src/compiler/sqf-codegen.ts';
import {
  DEFAULT_HHD_MOD_DIR,
  EM_DASH_ENTITY_RE,
  EXTRA_REQUIRED_ADDONS,
  sanitizeNoEmDash,
} from './sgc-hub-master/data-tables.mjs';
import {
  auditFurnitureClearance,
  countEntitiesSummary,
  findEntityByType,
  reindexEntitiesAndIds,
  shiftBlockPositions,
} from './sgc-hub-master/placement.mjs';
import {
  cloneAst,
  cls,
  getClass,
  getEntityItems,
  getProp,
  makeBlock,
  parseSqmDocument,
  prop,
  serializeSqmDocument,
  setEntityItems,
} from './sgc-hub-master/sqm-ast.mjs';
import {
  buildAddonsMetaDataBlock,
  buildCrewGroupBlock,
  buildLayerBlock,
  stripGroupsAndEmptyPnjLayers,
} from './sgc-hub-master/sqm-emitter.mjs';

const EP00_ZONE_MARKERS = [
  {
    name: 'zone_sgc_elevator',
    text: 'SGC Level 28 Elevator',
    hhdPos: [46.8, 5.01, 104.2],
    a: 4,
    b: 4,
  },
  {
    name: 'zone_sgc_armory',
    text: 'SGC Armory',
    hhdPos: [43.2, 5.01, 96.5],
    a: 4,
    b: 4,
  },
  {
    name: 'zone_sgc_controlroom',
    text: 'SGC Control Room',
    hhdPos: [32.5, 6.2, 98.0],
    a: 4,
    b: 4,
  },
  {
    name: 'zone_sgc_malpbay',
    text: 'SGC MALP Maintenance Bay',
    hhdPos: [41.5, 5.01, 89.5],
    a: 4,
    b: 4,
  },
  {
    name: 'zone_sgc_infirmary',
    text: 'SGC Infirmary',
    hhdPos: [59.0, 5.01, 90.0],
    a: 4,
    b: 4,
  },
  {
    name: 'zone_sgc_briefing',
    text: 'SGC Briefing Room',
    hhdPos: [34.77, 11.68, 99.65],
    a: 5,
    b: 5,
  },
];

function buildStaticPropBlock(spec, options = {}) {
  const pos = toVrPosition(spec.hhdPos);
  const yawRad = roundCoord((spec.yawDeg * Math.PI) / 180);
  const flags = options.flags ?? 4;
  const atlOffset = options.atlOffset ?? roundCoord(pos[1] - 5.0);

  const attrEntries = [];
  if (spec.id) {
    attrEntries.push(prop('name', spec.id));
  }
  attrEntries.push(prop('disableSimulation', 1));

  return makeBlock([
    prop('dataType', 'Object'),
    cls('PositionInfo', [
      prop('position', pos, true),
      prop('angles', [0, yawRad, 0], true),
    ]),
    prop('side', 'Empty'),
    prop('flags', flags),
    cls('Attributes', attrEntries),
    prop('id', 0),
    prop('type', spec.type),
    prop('atlOffset', atlOffset),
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
  ]);
}

function buildMarkerBlock(spec) {
  const vrPos = toVrPosition(spec.hhdPos);
  return makeBlock([
    prop('dataType', 'Marker'),
    prop('position', [vrPos[0], 0, vrPos[2]], true),
    prop('name', spec.name),
    prop('text', spec.text),
    prop('markerType', 'ELLIPSE'),
    prop('type', 'ellipse'),
    prop('colorName', 'ColorWEST'),
    prop('a', spec.a),
    prop('b', spec.b),
    prop('id', 0),
    prop('atlOffset', 0),
  ]);
}

function buildObservationFinaleTriggerBlock() {
  const vrPos = toVrPosition([31.92, 11.68, 97.4]);
  return makeBlock([
    prop('dataType', 'Trigger'),
    prop('position', vrPos, true),
    cls('Attributes', [
      prop('name', 'trig_ep00_observation_finale'),
      prop('text', 'SGC Briefing Room Observation Window'),
      prop('condition', 'missionNamespace getVariable ["sg2_ready_for_observation_finale", false]'),
      prop('onActivation', '[] call SG2_fnc_onObservationFinale;'),
      prop('expActiv', '[] call SG2_fnc_onObservationFinale;'),
      prop('sizeA', 4),
      prop('sizeB', 3),
      prop('sizeC', 2.5),
      prop('activationBy', 'NONE'),
      prop('repeating', 0),
      prop('isRectangle', 1),
    ]),
    prop('id', 0),
    prop('type', 'EmptyDetector'),
    prop('atlOffset', roundCoord(vrPos[1] - 5.0)),
  ]);
}

function replaceBriefingTableChairsInRawRoom(briefingLayerBlock) {
  function stripTableOfficeChairs(containerBlock) {
    const kept = [];
    for (const itemBlock of getEntityItems(containerBlock)) {
      const dt = getProp(itemBlock, 'dataType');
      if (dt === 'Layer') {
        const sub = getClass(itemBlock, 'Entities');
        if (sub) stripTableOfficeChairs(sub);
        kept.push(itemBlock);
      } else if (dt === 'Object' && getProp(itemBlock, 'type') === 'Land_OfficeChair_01_F') {
        const pos = getProp(getClass(itemBlock, 'PositionInfo') ?? makeBlock([]), 'position');
        const isTableChair =
          Array.isArray(pos) &&
          pos.length >= 3 &&
          Math.abs(pos[1] - 12.34) < 0.35 &&
          pos[0] > 29.0;
        if (!isTableChair) {
          kept.push(itemBlock);
        }
      } else {
        kept.push(itemBlock);
      }
    }
    setEntityItems(containerBlock, kept);
  }

  const rootEntities = getClass(briefingLayerBlock, 'Entities');
  if (!rootEntities) return;
  stripTableOfficeChairs(rootEntities);

  // Build chair blocks in HHD-local coordinates before shiftBlockPositions applies VR_ANCHOR_SHIFT.
  const chairItems = EP00_BRIEFING_CHAIRS.map((chair) => {
    const yawRad = roundCoord((chair.yawDeg * Math.PI) / 180);
    return makeBlock([
      prop('dataType', 'Object'),
      cls('PositionInfo', [
        prop('position', [...chair.hhdPos], true),
        prop('angles', [0, yawRad, 0], true),
      ]),
      prop('side', 'Empty'),
      prop('flags', 4),
      cls('Attributes', [prop('disableSimulation', 1)]),
      prop('id', 0),
      prop('type', chair.type),
      prop('atlOffset', 0.51),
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
    ]);
  });

  const chairsLayer = buildLayerBlock('EP00_Briefing_Chairs', chairItems);
  const existing = getEntityItems(rootEntities);
  setEntityItems(rootEntities, [...existing, chairsLayer]);
}

export function buildEp00MissionSqm(options = {}) {
  const rootDir = options.rootDir ?? process.cwd();
  const hhdDir = options.hhdDir ?? DEFAULT_HHD_MOD_DIR;
  const storyRepoDir = options.storyRepoDir;
  const outSqmPath = options.outSqmPath ?? path.join(rootDir, 'src/episodes/ep00/mission.sqm');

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
  for (const addon of [
    ...headerAddons,
    ...EXTRA_REQUIRED_ADDONS,
    'A3_Characters_F',
    'A3_Modules_F',
    'A3_Ui_F',
  ]) {
    const cleanAddon = sanitizeNoEmDash(String(addon));
    const lower = cleanAddon.toLowerCase();
    if (!seenAddonLower.has(lower)) {
      seenAddonLower.add(lower);
      dedupedAddons.push(cleanAddon);
    }
  }

  const outerItems = getClass(compAst, 'items');
  const l1Layer = getEntityItems(outerItems)[0];
  const l1Entities = getClass(l1Layer, 'Entities');
  const l2Layer = getEntityItems(l1Entities)[0];
  const rawRoomLayers = cloneAst(getEntityItems(getClass(l2Layer, 'Entities')));

  for (const rawRoom of rawRoomLayers) {
    if (getProp(rawRoom, 'name') === 'SALLE DE BRIEFING') {
      replaceBriefingTableChairsInRawRoom(rawRoom);
    }
  }

  const ep00Crew = resolveEpisodeSgcCrew('ep00');
  const clearanceViolations = auditFurnitureClearance({
    crew: ep00Crew,
    roomLayers: rawRoomLayers,
  });
  if (clearanceViolations.length > 0) {
    throw new Error(
      `Furniture clearance audit failed for ep00:\n${clearanceViolations.map((e) => `  - ${e}`).join('\n')}`,
    );
  }

  const englishRoomLayers = [];
  for (const rawRoom of rawRoomLayers) {
    const cleanedRoom = stripGroupsAndEmptyPnjLayers(rawRoom, true);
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
    EP00_STORY_CREW.map((m) => buildCrewGroupBlock(m)),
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

  const intercomBlock = buildStaticPropBlock(EP00_ELEVATOR_INTERCOM_SPEC, { flags: 3 });
  const stagingLayer = buildLayerBlock('EP00_Prologue_Staging', [
    ...EP00_BRIEFING_SG_LEADERS.map((m) => buildCrewGroupBlock(m)),
    intercomBlock,
  ]);

  const markerBlocks = EP00_ZONE_MARKERS.map((m) => buildMarkerBlock(m));
  const finaleTriggerBlock = buildObservationFinaleTriggerBlock();

  const missionEntities = makeBlock([]);
  setEntityItems(missionEntities, [
    archLayer,
    storyLayer,
    ambientLayer,
    stagingLayer,
    ...markerBlocks,
    finaleTriggerBlock,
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
      cls('MarkerIDProvider', [prop('nextID', EP00_ZONE_MARKERS.length + 1)]),
      cls('Camera', [
        prop('pos', [2000, 22, 1955], true),
        prop('dir', [0, -0.35, 0.9367], true),
        prop('up', [0, 0.9367, 0.35], true),
        prop('aside', [1, 0, 0], true),
      ]),
    ]),
    prop('binarizationWanted', 0),
    prop('sourceName', 'ep00'),
    prop('addons', dedupedAddons, true),
    { kind: 'class', name: 'AddonsMetaData', block: buildAddonsMetaDataBlock(dedupedAddons) },
    prop('randomSeed', 20260000),
    cls('ScenarioData', [
      prop('author', 'Stargate SG-2 Team'),
      prop('overviewText', 'Prologue: The Second Chance - SGC Hub Cheyenne Mountain'),
      cls('Header', [
        prop('gameType', 'Coop'),
        prop('minPlayers', 1),
        prop('maxPlayers', 4),
      ]),
    ]),
    cls('Mission', [
      cls('Intel', [
        prop('briefingName', 'Episode 0: Prologue - The Second Chance'),
        prop('overviewText', 'Cheyenne Mountain SGC Hub morning rounds, medical review, and briefing.'),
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

  const sqmText = `${serializeSqmDocument(missionSqmAst, 0)}\n`;

  if (sqmText.includes('\u2014') || EM_DASH_ENTITY_RE.test(sqmText)) {
    EM_DASH_ENTITY_RE.lastIndex = 0;
    throw new Error('Em-dash violation detected in generated ep00/mission.sqm');
  }
  EM_DASH_ENTITY_RE.lastIndex = 0;

  const syntaxErrors = validateSqfBracketBalance(sqmText, 'src/episodes/ep00/mission.sqm');
  if (syntaxErrors.length > 0) {
    throw new Error(`Bracket/quote balance error in ep00/mission.sqm:\n${syntaxErrors.join('\n')}`);
  }

  const ep00Manifest = loadEpisodeManifest('ep00', storyRepoDir);
  const wiringPath = path.join(rootDir, 'docs/episodes/ep00-wiring.md');
  const wiringContent = fs.existsSync(wiringPath) ? fs.readFileSync(wiringPath, 'utf8') : undefined;
  const thinErrors = validateMissionSqmThinContract(
    sqmText,
    ep00Manifest,
    wiringContent,
    'src/episodes/ep00/mission.sqm',
  );
  if (thinErrors.length > 0) {
    throw new Error(`Thin Spatial Map contract failed:\n${thinErrors.join('\n')}`);
  }

  fs.mkdirSync(path.dirname(outSqmPath), { recursive: true });
  fs.writeFileSync(outSqmPath, sqmText, 'utf8');

  const sgaBase = findEntityByType(missionEntities, 'sga_sgc_base');
  const sgaBasePos = sgaBase ? getProp(getClass(sgaBase, 'PositionInfo'), 'position') : null;
  const counts = countEntitiesSummary(missionEntities);

  return {
    outSqmPath,
    addonsCount: dedupedAddons.length,
    maxId,
    sgaBasePos,
    crewCount: ep00Crew.length,
    counts,
  };
}

const isMainEntry =
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href;

if (isMainEntry) {
  try {
    const summary = buildEp00MissionSqm();
    console.log(
      `[ep00:build-sqm] Wrote ${path.relative(process.cwd(), summary.outSqmPath)} ` +
        `(${summary.counts.units} units, ${summary.counts.objects} objects, ${summary.counts.waypoints} waypoints, ` +
        `addons=${summary.addonsCount}, sgaBase=${JSON.stringify(summary.sgaBasePos)})`,
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[ep00:build-sqm] ERROR: ${msg}`);
    process.exit(1);
  }
}
