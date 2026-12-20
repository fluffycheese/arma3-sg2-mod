import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  ABYDOS_SANDBOX_TERRAIN_PADS,
  buildAbydosSandboxInitSqf,
  buildAbydosSandboxMissionSqm,
  buildAbydosSandboxTerrainPadsSqf,
} from '../scripts/build-abydos-sandbox.mjs';
import {
  auditMissionCollisions,
  computeObbPenetration2D,
} from '../scripts/collision-audit.mjs';
import {
  DEFAULT_BOUNDS_CACHE_PATH,
  getPropBounds,
  loadP3dBoundsCache,
} from '../scripts/p3d-bounds.mjs';
import {
  applyTerrainPads,
  loadWrpHeightmapFromPbo,
  resolveGreatDunesPboPath,
  validateTerrainPads,
} from '../scripts/wrp-heightmap.mjs';
import {
  generateEdenToolsConfigCpp,
  generateInitEdenToolsSqf,
} from '../src/compiler/core-addon/eden-tools-templates.ts';
import { validateSqfBracketBalance } from '../src/compiler/sqf-codegen.ts';

function extractObjectWorldY(sqm: string, className: string): number[] {
  const ys: number[] = [];
  const parts = sqm.split('dataType="Object";');
  for (let i = 1; i < parts.length; i += 1) {
    const chunk = parts[i].slice(0, 1200);
    if (!chunk.includes(`type="${className}";`)) continue;
    const posMatch = chunk.match(/position\[\]=\{([^,]+),([^,]+),([^}]+)\};/);
    if (posMatch) ys.push(Number(posMatch[2]));
  }
  return ys;
}

test('docs/p3d-bounds-cache.json has schema v1, quarantined classes, and exact known bcY values', () => {
  assert.ok(fs.existsSync(DEFAULT_BOUNDS_CACHE_PATH));
  const registry = loadP3dBoundsCache(DEFAULT_BOUNDS_CACHE_PATH);
  assert.equal(registry.schemaVersion, 1);

  for (const bad of ['SGA_SGC_OLIVE', 'Single_block_nq_wl', 'sga_dhd_static']) {
    assert.ok(registry.quarantinedClasses[bad]?.reason, `missing quarantine entry for ${bad}`);
  }

  assert.ok(Math.abs(getPropBounds('Land_KN7_Abydos_Pyramid', registry).bcY - 36.1443) < 0.01);
  assert.ok(Math.abs(getPropBounds('sga_gate_orbital', registry).bcY - 3.4771) < 0.01);
  assert.ok(Math.abs(getPropBounds('sga_dhd_simple', registry).bcY - 0.6605) < 0.01);
  assert.ok(Math.abs(getPropBounds('sga_egypt_ruin_wall_sand', registry).bcY - 3.5341) < 0.01);
  assert.ok(Math.abs(getPropBounds('Land_jbad_House6', registry).bcY - 2.1807) < 0.01);
  assert.ok(Math.abs(getPropBounds('Land_jbad_Boulder_06_Cave', registry).bcY - -4.0626) < 0.01);
  assert.ok(Math.abs(getPropBounds('WL_BigTent_Brown', registry).bcY - 1.8523) < 0.01);
  assert.equal(getPropBounds('sga_sgc_base', registry).originFloorOffset, 1.106);
});

test('applyTerrainPads flattens pad center smoothly and validateTerrainPads enforces caps', () => {
  const pboPath = resolveGreatDunesPboPath();
  if (pboPath) {
    const raw = loadWrpHeightmapFromPbo(pboPath);
    assert.deepEqual(validateTerrainPads(raw, ABYDOS_SANDBOX_TERRAIN_PADS), []);

    const padded = applyTerrainPads(raw, ABYDOS_SANDBOX_TERRAIN_PADS);
    const campPad = ABYDOS_SANDBOX_TERRAIN_PADS.find((p) => p.id === 'pad_camp')!;
    const centerH = padded.getHeight(campPad.center[0], campPad.center[1]);
    assert.ok(Math.abs(centerH - campPad.targetAsl) < 0.05, `centerH=${centerH} vs ${campPad.targetAsl}`);

    const edgeH = padded.getHeight(campPad.center[0] + campPad.flatRadius - 6, campPad.center[1]);
    assert.ok(Math.abs(edgeH - campPad.targetAsl) < 0.05, `edgeH=${edgeH} vs ${campPad.targetAsl}`);

    const badDelta = validateTerrainPads(raw, [
      { id: 'bad_delta', center: [7100, 710], flatRadius: 20, blendRadius: 16, targetAsl: 195 },
    ]);
    assert.ok(badDelta.some((e) => e.includes('exceeds 4.00m cap')));
  }

  const badBlend = validateTerrainPads(null, [
    { id: 'bad_blend', center: [0, 0], flatRadius: 20, blendRadius: 5, targetAsl: 100 },
  ]);
  assert.ok(badBlend.some((e) => e.includes('blendRadius')));
});

test('abydos sandbox SQM stamps exact worldY = targetOriginAsl + bcY onto props', () => {
  const sqm = buildAbydosSandboxMissionSqm();
  const pboPath = resolveGreatDunesPboPath();
  const pyrPad = ABYDOS_SANDBOX_TERRAIN_PADS.find((p) => p.id === 'pad_pyramid_gate')!;
  const campPad = ABYDOS_SANDBOX_TERRAIN_PADS.find((p) => p.id === 'pad_camp')!;
  const nagPad = ABYDOS_SANDBOX_TERRAIN_PADS.find((p) => p.id === 'pad_nagada')!;
  const basePyr = pboPath ? pyrPad.targetAsl : 100;
  const baseCamp = pboPath ? campPad.targetAsl : 100;
  const baseNag = pboPath ? nagPad.targetAsl : 100;

  // Pyramid: ground - 0.25 + 36.1443
  const pyrYs = extractObjectWorldY(sqm, 'Land_KN7_Abydos_Pyramid');
  assert.equal(pyrYs.length, 1);
  assert.ok(Math.abs(pyrYs[0] - (basePyr - 0.25 + 36.1443)) < 0.2, `pyrY=${pyrYs[0]}`);

  // Offworld Stargate: second sga_gate_orbital (first is SGC)
  const gateYs = extractObjectWorldY(sqm, 'sga_gate_orbital');
  assert.equal(gateYs.length, 2);
  assert.ok(Math.abs(gateYs[1] - (basePyr - 0.05 + 3.4771)) < 0.2, `gateY=${gateYs[1]}`);

  // DHD: ground - 0.02 + 0.6605
  const dhdYs = extractObjectWorldY(sqm, 'sga_dhd_simple');
  assert.equal(dhdYs.length, 1);
  assert.ok(Math.abs(dhdYs[0] - (basePyr - 0.02 + 0.6605)) < 0.2, `dhdY=${dhdYs[0]}`);

  // Nagada walls: ground - 0.1 + 3.5341
  const wallYs = extractObjectWorldY(sqm, 'sga_egypt_ruin_wall_sand');
  assert.ok(wallYs.length >= 1);
  assert.ok(Math.abs(wallYs[0] - (baseNag - 0.1 + 3.5341)) < 0.2, `wallY=${wallYs[0]}`);

  // JBAD House6: ground - 0.08 + 2.1807
  const h6Ys = extractObjectWorldY(sqm, 'Land_jbad_House6');
  assert.ok(h6Ys.length >= 1);
  assert.ok(Math.abs(h6Ys[0] - (baseNag - 0.08 + 2.1807)) < 0.2, `h6Y=${h6Ys[0]}`);

  // WL_BigTent_Brown: ground - 0.05 + 1.8523
  const tentYs = extractObjectWorldY(sqm, 'WL_BigTent_Brown');
  assert.equal(tentYs.length, 1);
  assert.ok(Math.abs(tentYs[0] - (baseCamp - 0.05 + 1.8523)) < 0.2, `tentY=${tentYs[0]}`);

  // Quarry cave boulder has negative bcY (-4.0626), must sit BELOW ground ASL
  const caveYs = extractObjectWorldY(sqm, 'Land_jbad_Boulder_06_Cave');
  assert.ok(caveYs.length >= 1);
  if (pboPath) {
    assert.ok(caveYs[0] < 168, `expected negative-bcY cave boulder below terrain, got ${caveYs[0]}`);
  }
});

test('fn_terrainPads.sqf, terrain_pads.sqf, init.sqf, and sg2_eden_tools templates are clean and valid', () => {
  const fnPath = path.resolve('src/runtime/functions/fn_terrainPads.sqf');
  const fnText = fs.readFileSync(fnPath, 'utf8');
  assert.equal(fnText.includes('\u2014'), false);
  assert.deepEqual(validateSqfBracketBalance(fnText, 'fn_terrainPads.sqf'), []);
  assert.match(fnText, /setTerrainHeight\s*\[\s*_edits\s*,\s*false\s*\]/);
  assert.match(fnText, /cos\s*\(\s*_t\s*\*\s*180\s*\)/);
  assert.match(fnText, /addMissionEventHandler\s*\[\s*"Loaded"/);
  assert.match(fnText, /SG2_fnc_auditPlacement\s*=/);
  assert.match(fnText, /\[SG2_AUDIT\] OVERLAP/);
  assert.match(fnText, /\[SG2_AUDIT\] NPC_FLOATING/);
  assert.match(fnText, /\[SG2_AUDIT\] WP_UNSUPPORTED/);
  assert.match(fnText, /\[SG2_AUDIT\] WP_BLOCKED/);
  assert.match(fnText, /lineIntersectsSurfaces/);
  assert.match(fnText, /SG2_fnc_edenOnMissionLoad\s*=/);
  assert.match(fnText, /private _padsRel = "terrain_pads\.sqf";/);
  assert.match(fnText, /fileExists _padsRel/);
  assert.doesNotMatch(fnText, /getMissionPath/);
  assert.match(fnText, /SG2_fnc_edenLevelUnderSelected\s*=/);

  const padsSqf = buildAbydosSandboxTerrainPadsSqf();
  assert.deepEqual(validateSqfBracketBalance(padsSqf, 'terrain_pads.sqf'), []);
  assert.match(padsSqf, /SG2_TERRAIN_PADS\s*=/);

  const initSqf = buildAbydosSandboxInitSqf();
  assert.match(initSqf, /fn_terrainPads\.sqf/);
  assert.match(initSqf, /terrain_pads\.sqf/);
  assert.match(initSqf, /SG2_fnc_applyTerrainPads/);
  assert.match(initSqf, /SG2_fnc_registerTerrainPadSaveHandler/);

  const edenCfg = generateEdenToolsConfigCpp();
  const edenInit = generateInitEdenToolsSqf();
  assert.equal(edenCfg.includes('\u2014'), false);
  assert.equal(edenInit.includes('\u2014'), false);
  assert.deepEqual(validateSqfBracketBalance(edenCfg, 'sg2_eden_tools/config.cpp'), []);
  assert.deepEqual(validateSqfBracketBalance(edenInit, 'fn_initEdenTools.sqf'), []);
  assert.match(edenCfg, /Init\s*=\s*"call compile preprocessFileLineNumbers/);
  assert.match(edenCfg, /OnMissionLoad\s*=\s*"\[\] spawn \{ uiSleep 0\.1;/);
  assert.match(edenCfg, /OnMissionPreviewEnd\s*=\s*"\[\] spawn \{ uiSleep 0\.15;/);
  assert.match(edenCfg, /SG2_Tool_ApplyTerrainPads/);
  assert.match(edenCfg, /SG2_Tool_ResetTerrainPads/);
  assert.match(edenCfg, /SG2_Tool_LevelUnderSelected/);
  assert.match(edenCfg, /SG2_Tool_AuditPlacement/);
});

test('2D OBB collision detector catches overlaps, allows wall seams, and passes on abydos sandbox', () => {
  const registry = loadP3dBoundsCache(DEFAULT_BOUNDS_CACHE_PATH);

  // Separated vs overlapping oriented boxes
  assert.equal(
    computeObbPenetration2D(
      { x: 0, z: 0, yaw: 0, hx: 2, hz: 2 },
      { x: 10, z: 0, yaw: 0, hx: 2, hz: 2 },
    ),
    0,
  );
  const pen = computeObbPenetration2D(
    { x: 0, z: 0, yaw: 0.4, hx: 3, hz: 3 },
    { x: 3, z: 0, yaw: 0.1, hx: 3, hz: 3 },
  );
  assert.ok(pen > 2.5, `expected substantial overlap, got ${pen}`);

  // Synthetic overlapping tents must fail
  const badSqm = `
    dataType="Object";
    class PositionInfo { position[]={7100,170,710}; angles[]={0,0,0}; };
    type="WL_BigTent_Brown";
    dataType="Object";
    class PositionInfo { position[]={7100,170,711}; angles[]={0,0,0}; };
    type="Tent_carpet1";
  `;
  const badHits = auditMissionCollisions(badSqm, registry);
  assert.ok(badHits.some((v) => v.rule === 'structure<->structure'), 'expected tent overlap');

  // Adjacent perimeter walls within 3.5m seam tolerance must pass
  const wallSqm = `
    dataType="Object";
    class PositionInfo { position[]={7200,177,1105}; angles[]={0,0,0}; };
    type="sga_egypt_ruin_wall_sand";
    dataType="Object";
    class PositionInfo { position[]={7218,177,1105}; angles[]={0,0,0}; };
    type="sga_egypt_ruin_wall_sand";
  `;
  assert.deepEqual(auditMissionCollisions(wallSqm, registry), []);

  // Rebuilt Abydos sandbox must have zero violations
  const sandboxSqm = buildAbydosSandboxMissionSqm();
  assert.deepEqual(auditMissionCollisions(sandboxSqm, registry), []);
});
