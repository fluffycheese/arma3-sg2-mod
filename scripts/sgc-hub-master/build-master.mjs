/**
 * Orchestrates building sgc_hub_master.VR and SG2_SGC_Hub_Master from HHD_SGC_FULL + roster.
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  SGC_AMBIENT_STAFF,
  SGC_STORY_CREW,
  VR_ANCHOR_SHIFT,
  validateSgcAmbientRoster,
} from '../../src/compiler/sgc-hub-roster.ts';
import { validateSqfBracketBalance } from '../../src/compiler/sqf-codegen.ts';
import {
  DEFAULT_ARMA_DOCS_DIR,
  DEFAULT_HHD_MOD_DIR,
  EM_DASH_ENTITY_RE,
  EXTRA_REQUIRED_ADDONS,
  sanitizeNoEmDash,
} from './data-tables.mjs';
import {
  auditFurnitureClearance,
  countEntitiesSummary,
  findEntityByType,
  reindexEntitiesAndIds,
  shiftBlockPositions,
} from './placement.mjs';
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
} from './sqm-ast.mjs';
import {
  buildAddonsMetaDataBlock,
  buildCompositionHeaderSqe,
  buildCrewGroupBlock,
  buildLayerBlock,
  buildMasterDescriptionExt,
  buildMasterInitSqf,
  buildSgcCrewTasksSqf,
  stripGroupsAndEmptyPnjLayers,
} from './sqm-emitter.mjs';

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
  const fnInteriorRootPath = path.join(rootDir, 'src/runtime/functions/fn_interiorManager.sqf');
  const fnInteriorPath = fs.existsSync(fnInteriorRootPath)
    ? fnInteriorRootPath
    : path.join(process.cwd(), 'src/runtime/functions/fn_interiorManager.sqf');
  const fnAmbientText = fs.readFileSync(fnAmbientPath, 'utf8');
  const fnInteriorText = fs.readFileSync(fnInteriorPath, 'utf8');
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
    ['functions/fn_interiorManager.sqf', fnInteriorText],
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
  fs.writeFileSync(path.join(missionOutDir, 'functions/fn_interiorManager.sqf'), fnInteriorText, 'utf8');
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
