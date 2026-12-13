/**
 * Reads an Eden-edited unbinarized sgc_hub_master.VR/mission.sqm, re-centers all entities
 * around sga_sgc_base into SG2_SGC_Hub_Master/composition.sqe (+ header.sqe), updates both
 * Arma 3 Documents/compositions and build/sgc-hub/compositions, and emits sgc-prefab-manifest.json.
 */

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  DEFAULT_ARMA_DOCS_DIR,
  buildCompositionHeaderSqe,
  cloneAst,
  countEntitiesSummary,
  findEntityByType,
  getClass,
  getProp,
  makeBlock,
  parseSqmDocument,
  prop,
  reindexEntitiesAndIds,
  serializeSqmDocument,
  shiftBlockPositions,
} from './build-sgc-hub-master.mjs';
import { roundCoord } from '../src/compiler/sgc-hub-roster.ts';
import { validateSqfBracketBalance } from '../src/compiler/sqf-codegen.ts';

function collectUnitAndPatrolStats(containerBlock) {
  const units = [];
  const patrols = [];

  function walk(block) {
    for (const entry of block.entries) {
      if (entry.kind !== 'class' || !/^Item\d+$/.test(entry.name)) continue;
      const itemBlock = entry.block;
      const dt = getProp(itemBlock, 'dataType');
      if (dt === 'Group') {
        const groupEnts = getClass(itemBlock, 'Entities');
        if (!groupEnts) continue;
        let leaderName = '';
        let wpCount = 0;
        for (const ge of groupEnts.entries) {
          if (ge.kind !== 'class' || !/^Item\d+$/.test(ge.name)) continue;
          const child = ge.block;
          const childDt = getProp(child, 'dataType');
          if (childDt === 'Object') {
            const name = getProp(getClass(child, 'Attributes') ?? makeBlock([]), 'name');
            if (typeof name === 'string' && name.length > 0) {
              units.push(name);
              if (!leaderName) leaderName = name;
            }
          } else if (childDt === 'Waypoint') {
            const wpType = getProp(child, 'type');
            if (wpType !== 'Cycle') {
              wpCount += 1;
            }
          }
        }
        if (wpCount >= 2) {
          patrols.push({ unitId: leaderName || 'unknown', waypointCount: wpCount });
        }
      } else if (dt === 'Layer') {
        const sub = getClass(itemBlock, 'Entities');
        if (sub) walk(sub);
      }
    }
  }

  walk(containerBlock);
  return { units, patrols };
}

export function exportSgcHubPrefab(options = {}) {
  const rootDir = options.rootDir ?? process.cwd();
  const armaDocsDir = options.armaDocsDir ?? DEFAULT_ARMA_DOCS_DIR;
  const docsMissionSqm = path.join(armaDocsDir, 'missions/sgc_hub_master.VR/mission.sqm');
  const buildMissionSqm = path.join(rootDir, 'build/sgc-hub/sgc_hub_master.VR/mission.sqm');
  const sourceSqmPath =
    options.sourceSqmPath ?? (fs.existsSync(docsMissionSqm) ? docsMissionSqm : buildMissionSqm);

  if (!fs.existsSync(sourceSqmPath)) {
    throw new Error(
      `Missing source mission.sqm at "${sourceSqmPath}". Run "npm run sgc:build-master" first.`,
    );
  }

  const rawBytes = fs.readFileSync(sourceSqmPath);
  if (rawBytes.subarray(0, 4).toString('ascii') === 'raP\x00' || rawBytes.includes(0)) {
    throw new Error(
      `${sourceSqmPath} is binarized (raP binary). Uncheck "Binarize Scenario File" in Eden Editor Attributes -> General and re-save.`,
    );
  }

  const sqmText = rawBytes.toString('utf8');
  const sqmAst = parseSqmDocument(sqmText, sourceSqmPath);
  const missionBlock = getClass(sqmAst, 'Mission');
  const missionEntities = getClass(missionBlock ?? makeBlock([]), 'Entities');
  if (!missionEntities) {
    throw new Error(`${sourceSqmPath}: missing Mission.Entities block`);
  }

  const sgaBase = findEntityByType(missionEntities, 'sga_sgc_base');
  if (!sgaBase) {
    throw new Error(`${sourceSqmPath}: missing sga_sgc_base entity for re-centering`);
  }
  const basePos = getProp(getClass(sgaBase, 'PositionInfo') ?? makeBlock([]), 'position');
  if (!Array.isArray(basePos) || basePos.length < 3) {
    throw new Error(`${sourceSqmPath}: sga_sgc_base is missing PositionInfo.position`);
  }
  const baseAtl = Number(getProp(sgaBase, 'atlOffset') ?? 0);
  const anchor = [
    roundCoord(basePos[0]),
    roundCoord(basePos[1] - baseAtl),
    roundCoord(basePos[2]),
  ];

  const addons = (getProp(sqmAst, 'addons') ?? []).map((a) => String(a));
  const compEntities = cloneAst(missionEntities);
  shiftBlockPositions(compEntities, [-anchor[0], -anchor[1], -anchor[2]]);
  const maxId = reindexEntitiesAndIds(compEntities, { nextId: 1 });

  const compSqeAst = makeBlock([
    prop('version', 54),
    prop('center', anchor, true),
    { kind: 'class', name: 'items', block: compEntities },
  ]);
  const compSqeText = `${serializeSqmDocument(compSqeAst, 0)}\n`;
  const compHeaderText = buildCompositionHeaderSqe(addons);

  const emDashEntityRe = new RegExp(`&${'mdash'};`, 'i');
  for (const [label, content] of [
    ['composition.sqe', compSqeText],
    ['header.sqe', compHeaderText],
  ]) {
    if (content.includes('\u2014') || emDashEntityRe.test(content)) {
      throw new Error(`Em-dash violation detected in exported ${label}`);
    }
    const syntaxErrors = validateSqfBracketBalance(content, label);
    if (syntaxErrors.length > 0) {
      throw new Error(`Bracket/quote balance error in ${label}:\n${syntaxErrors.join('\n')}`);
    }
  }

  const buildCompDir = path.join(rootDir, 'build/sgc-hub/compositions/SG2_SGC_Hub_Master');
  fs.mkdirSync(buildCompDir, { recursive: true });
  fs.writeFileSync(path.join(buildCompDir, 'composition.sqe'), compSqeText, 'utf8');
  fs.writeFileSync(path.join(buildCompDir, 'header.sqe'), compHeaderText, 'utf8');

  let syncedDocsComp = false;
  const docsCompParent = path.join(armaDocsDir, 'compositions');
  if ((options.syncDocs ?? true) && fs.existsSync(docsCompParent)) {
    const docsCompDir = path.join(docsCompParent, 'SG2_SGC_Hub_Master');
    fs.mkdirSync(docsCompDir, { recursive: true });
    fs.writeFileSync(path.join(docsCompDir, 'composition.sqe'), compSqeText, 'utf8');
    fs.writeFileSync(path.join(docsCompDir, 'header.sqe'), compHeaderText, 'utf8');
    syncedDocsComp = true;
  }

  const counts = countEntitiesSummary(compEntities);
  const { units, patrols } = collectUnitAndPatrolStats(compEntities);
  const manifest = {
    schemaVersion: '1.0.0',
    sourceMissionSqm: sourceSqmPath,
    sgaSgcBasePosition: basePos,
    center: anchor,
    maxEntityId: maxId,
    addonsCount: addons.length,
    addons,
    counts,
    unitCount: units.length,
    unitIds: units,
    patrolCount: patrols.length,
    patrols,
  };

  const manifestPath = path.join(rootDir, 'build/sgc-hub/sgc-prefab-manifest.json');
  fs.mkdirSync(path.dirname(manifestPath), { recursive: true });
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

  return {
    sourceSqmPath,
    buildCompDir,
    manifestPath,
    syncedDocsComp,
    manifest,
  };
}

const isMainEntry =
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href;

if (isMainEntry) {
  try {
    const result = exportSgcHubPrefab();
    const { manifest } = result;
    console.log(
      `[sgc:sync-from-eden] Exported SG2_SGC_Hub_Master from ${result.sourceSqmPath} ` +
        `(center=${JSON.stringify(manifest.center)}, units=${manifest.unitCount}, ` +
        `patrols=${manifest.patrolCount}, objects=${manifest.counts.objects}, ` +
        `docsCompSync=${result.syncedDocsComp}) -> ${path.relative(process.cwd(), result.manifestPath)}`,
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[sgc:sync-from-eden] ERROR: ${msg}`);
    process.exit(1);
  }
}
