/**
 * Builds the editable SGC Hub Master template mission (sgc_hub_master.VR) and reusable
 * Eden Composition (SG2_SGC_Hub_Master) from HHD_SGC_FULL (2978295647) architecture +
 * declarative 6 Story Crew & 40 Living SGC Ambient Staff roster (src/compiler/sgc-hub-roster.ts).
 */

import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { buildSgcHubMaster } from './sgc-hub-master/build-master.mjs';

export {
  DEFAULT_ARMA_DOCS_DIR,
  DEFAULT_HHD_MOD_DIR,
  sanitizeNoEmDash,
} from './sgc-hub-master/data-tables.mjs';
export {
  cloneAst,
  cls,
  getClass,
  getProp,
  makeBlock,
  parseSqmDocument,
  prop,
  serializeSqmDocument,
  setClass,
  setProp,
} from './sgc-hub-master/sqm-ast.mjs';
export {
  auditFurnitureClearance,
  countEntitiesSummary,
  extractFurniturePropsFromRoomLayers,
  findEntityByType,
  reindexEntitiesAndIds,
  shiftBlockPositions,
} from './sgc-hub-master/placement.mjs';
export {
  buildAddonsMetaDataBlock,
  buildCompositionHeaderSqe,
} from './sgc-hub-master/sqm-emitter.mjs';
export { buildSgcHubMaster };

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
