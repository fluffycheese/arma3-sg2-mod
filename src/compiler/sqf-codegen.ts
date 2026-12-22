/**
 * Deterministic Arma 3 SQF, HPP, and description.ext Compiler + Syntax/Contract Validators.
 * Compatible with Node.js v26 native TypeScript type-stripping.
 */

import fs from 'node:fs';
import path from 'node:path';
import { probeOggDurationSec } from '../tts/audio-transcode.ts';
import {
  DEFAULT_PROTAGONIST_ZONE_BACKDROPS,
  collectRequiredPortraitIds,
  computeCompositeTileId,
  isWidescreenSceneBackdrop,
  resolveEffectiveLineBackdrop,
  resolvePortraitGaze,
  resolveProtagonistPortraitId,
} from './gaze-layout.ts';
import {
  collectManifestLines,
  type EpisodeManifest,
  type VoiceProfileSpec,
} from './manifest-loader.ts';
import {
  buildEpisodeOpeningCreditsPlan,
  loadModCatalogForCredits,
} from './opening-credits.ts';
import { SGC_STORY_CREW, resolveEpisodeSgcCrew } from './sgc-hub-roster.ts';

export interface CompileEpisodeOptions {
  cacheDir?: string;
  catalogPath?: string;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Derives a clean short display label for a squadmate from their VoiceProfileSpec
 * or falls back to capitalizing the unitId suffix (e.g. sg2_sterling -> Sterling, gd_carter -> Carter).
 */
export function deriveSquadMemberLabel(
  unitId: string,
  voiceProfiles: Record<string, VoiceProfileSpec>,
): string {
  const vp = Object.values(voiceProfiles).find((profile) => profile.unitId === unitId);
  if (vp?.characterName) {
    const cleaned = vp.characterName
      .replace(/\([^)]*\)/g, ' ')
      .replace(/(?:^|\s)["'][^"']*["'](?=\s|$)/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const parts = cleaned.split(' ').filter(Boolean);
    if (parts.length > 0) {
      return parts[parts.length - 1];
    }
  }
  const suffix = unitId.includes('_') ? unitId.split('_').pop() ?? unitId : unitId;
  if (suffix.length === 0) {
    return unitId;
  }
  return `${suffix.charAt(0).toUpperCase()}${suffix.slice(1)}`;
}

/**
 * Derives [label, unitId] pairs for non-protagonist squad units excluding npc_* entities.
 */
export function deriveSquadRoster(manifest: EpisodeManifest): Array<[string, string]> {
  const protagonistUnitId = manifest.protagonistUnitId ?? 'sg2_mercer';
  return manifest.spatialEntities.units
    .filter((unitId) => unitId !== protagonistUnitId && !unitId.startsWith('npc_'))
    .map((unitId) => [deriveSquadMemberLabel(unitId, manifest.voiceProfiles), unitId]);
}

function resolveSquadDamageUnitIds(manifest: EpisodeManifest): string[] {
  const protagonistUnitId = manifest.protagonistUnitId ?? 'sg2_mercer';
  const referencedUnits = new Set<string>();
  for (const node of Object.values(manifest.dialogueGraph.nodes)) {
    for (const choice of node.choices ?? []) {
      for (const unitId of choice.requiresConsciousNearby ?? []) {
        referencedUnits.add(unitId);
      }
      for (const unitId of choice.attachSquadmates ?? []) {
        referencedUnits.add(unitId);
      }
    }
  }

  return manifest.spatialEntities.units.filter(
    (unitId) =>
      unitId === protagonistUnitId ||
      !unitId.startsWith('npc_') ||
      unitId.startsWith('sg2_') ||
      referencedUnits.has(unitId),
  );
}

/**
 * Escapes a string literal for Arma 3 SQF and Config (.hpp / .ext) syntax.
 * Double quotes are escaped by doubling (`""`); backslashes remain literal.
 */
export function escapeSqfString(value: string): string {
  const normalized = value.replace(/\r?\n/g, ' ').replace(/"/g, '""');
  return `"${normalized}"`;
}

/**
 * Serializes a JSON-compatible JS value into formatted Arma 3 SQF syntax.
 */
export function toSqfValue(value: unknown, indentLevel = 0): string {
  if (typeof value === 'boolean') {
    return value ? 'true' : 'false';
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '0';
  }
  if (typeof value === 'string') {
    return escapeSqfString(value);
  }
  if (value === null || value === undefined) {
    return '""';
  }

  const indent = '    '.repeat(indentLevel);
  const childIndent = '    '.repeat(indentLevel + 1);

  if (Array.isArray(value)) {
    if (value.length === 0) {
      return '[]';
    }
    const primitivesOnly = value.every(
      (item) => typeof item === 'string' || typeof item === 'number' || typeof item === 'boolean',
    );
    if (primitivesOnly && value.length <= 4) {
      return `[${value.map((item) => toSqfValue(item, 0)).join(', ')}]`;
    }
    const lines = value.map((item) => `${childIndent}${toSqfValue(item, indentLevel + 1)}`);
    return `[\n${lines.join(',\n')}\n${indent}]`;
  }

  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>);
    if (entries.length === 0) {
      return 'createHashMap';
    }
    const pairIndent = '    '.repeat(indentLevel + 2);
    const pairLines = entries.map(
      ([k, v]) => `${pairIndent}[${escapeSqfString(k)}, ${toSqfValue(v, indentLevel + 2)}]`,
    );
    return `createHashMapFromArray [\n${pairLines.join(',\n')}\n${childIndent}]`;
  }

  return escapeSqfString(String(value));
}

function probeCachedLineDuration(
  cacheDir: string,
  ttsCacheKey: string,
  memo: Map<string, number>,
): number {
  if (memo.has(ttsCacheKey)) {
    return memo.get(ttsCacheKey) ?? 0;
  }
  const oggPath = path.join(cacheDir, `${ttsCacheKey}.ogg`);
  let duration = 0;
  if (fs.existsSync(oggPath) && fs.statSync(oggPath).isFile()) {
    duration = probeOggDurationSec(fs.readFileSync(oggPath));
  }
  memo.set(ttsCacheKey, duration);
  return duration;
}

function resolveVoiceProfilePortraitId(
  voiceProfileId: string,
  manifest: EpisodeManifest,
): string {
  for (const node of Object.values(manifest.dialogueGraph.nodes)) {
    if (node.speaker === voiceProfileId && node.portraitId) {
      return node.portraitId;
    }
  }
  const unitId = manifest.voiceProfiles[voiceProfileId]?.unitId;
  if (unitId) {
    const suffix = unitId.includes('_') ? (unitId.split('_').pop() ?? unitId) : unitId;
    return `portrait_${suffix}`;
  }
  const vpSuffix = voiceProfileId.includes('_')
    ? (voiceProfileId.split('_').pop() ?? voiceProfileId)
    : voiceProfileId;
  return `portrait_${vpSuffix}`;
}

function generateDialogueGraphSqf(manifest: EpisodeManifest, cacheDir: string): string {
  const protagonistUnitId = manifest.protagonistUnitId ?? 'sg2_mercer';
  const modVerificationStatus = manifest.modVerificationStatus ?? 'core_only';
  const squadRoster = deriveSquadRoster(manifest);
  const meta = {
    schemaVersion: manifest.schemaVersion,
    episodeId: manifest.episodeId,
    title: manifest.title,
    canonAnchor: manifest.canonAnchor,
    destination: manifest.destination,
    protagonistUnitId,
    modVerificationStatus,
    commitTrigger: manifest.commitTrigger,
    entryNodeId: manifest.dialogueGraph.entryNodeId,
  };

  const durationMemo = new Map<string, number>();
  const compiledNodes: Record<string, unknown> = {};
  for (const [nodeId, node] of Object.entries(manifest.dialogueGraph.nodes)) {
    compiledNodes[nodeId] = {
      id: node.id,
      sceneId: node.sceneId,
      zoneId: node.zoneId,
      triggerId: node.triggerId ?? '',
      kind: node.kind,
      speaker: node.speaker,
      povUnitId: node.povUnitId ?? '',
      portraitId: node.portraitId,
      backdropId: node.backdropId ?? '',
      backdropFlip: Boolean(node.backdropFlip),
      engagementPosture: node.engagementPosture ?? '',
      isTerminal: Boolean(node.isTerminal),
      commitsSeasonDossier: Boolean(node.commitsSeasonDossier),
      lines: node.lines.map((line) => {
        const effective = resolveEffectiveLineBackdrop(node, line);
        const effectiveBg = effective.backdropId || undefined;
        const compositeTexId = computeCompositeTileId(
          node.portraitId,
          effectiveBg,
          effective.backdropFlip,
        );
        const isScenePlate = isWidescreenSceneBackdrop(effectiveBg);
        const durationSec = probeCachedLineDuration(cacheDir, line.ttsCacheKey, durationMemo);

        return {
          id: line.id,
          voiceProfile: line.voiceProfile,
          speakerName: line.speakerName,
          text: line.text,
          toneInstruction: line.toneInstruction,
          audioEffect: line.audioEffect ?? 'none',
          pacingMode: line.pacingMode ?? 'standard_banter',
          ttsCacheKey: line.ttsCacheKey,
          durationSec,
          backdropId: effective.backdropId,
          backdropFlip: effective.backdropFlip,
          compositeTexId,
          isScenePlate,
        };
      }),
      choices: node.choices.map((choice) => ({
        id: choice.id,
        label: choice.label,
        lane: choice.lane ?? '',
        specialist: choice.specialist ?? '',
        requiresConsciousNearby: choice.requiresConsciousNearby ?? [],
        fallback: Boolean(choice.fallback),
        requiresFlags: choice.requiresFlags ?? {},
        setFlags: choice.setFlags ?? {},
        attachSquadmates: choice.attachSquadmates ?? [],
        nextNodeId: choice.nextNodeId,
      })),
    };
  }

  const portraitGazeMap: Record<string, string> = {};
  for (const portraitId of collectRequiredPortraitIds(manifest)) {
    portraitGazeMap[portraitId] = resolvePortraitGaze(portraitId);
  }

  const protagonistPortraitId = resolveProtagonistPortraitId(manifest);
  const defaultListenerTiles: Record<string, [string, string, boolean, string]> = {};
  for (const zoneId of manifest.spatialEntities.zones) {
    const spec = DEFAULT_PROTAGONIST_ZONE_BACKDROPS[zoneId];
    const defaultBgId = spec?.backdropId ?? '';
    const defaultFlip = spec?.backdropFlip ?? false;
    const compositeTexId = computeCompositeTileId(
      protagonistPortraitId,
      defaultBgId || undefined,
      defaultFlip,
    );
    defaultListenerTiles[zoneId] = [
      protagonistPortraitId,
      defaultBgId,
      defaultFlip,
      compositeTexId,
    ];
  }

  const compiledFieldBanter: Record<string, unknown> = {};
  for (const banter of manifest.fieldBanter ?? []) {
    compiledFieldBanter[banter.id] = {
      id: banter.id,
      triggerId: banter.triggerId,
      playOnce: Boolean(banter.playOnce),
      cooldownSeconds: banter.cooldownSeconds ?? 0,
      requiresConscious: banter.requiresConscious ?? [],
      fallbackBanterId: banter.fallbackBanterId ?? '',
      requiresFlags: banter.requiresFlags ?? {},
      forbiddenFlags: banter.forbiddenFlags ?? {},
      lines: banter.lines.map((line) => ({
        id: line.id,
        voiceProfile: line.voiceProfile,
        speakerName: line.speakerName,
        portraitId: resolveVoiceProfilePortraitId(line.voiceProfile, manifest),
        text: line.text,
        toneInstruction: line.toneInstruction,
        audioEffect: line.audioEffect ?? 'none',
        pacingMode: line.pacingMode ?? 'standard_banter',
        ttsCacheKey: line.ttsCacheKey,
        durationSec: probeCachedLineDuration(cacheDir, line.ttsCacheKey, durationMemo),
      })),
    };
  }
  const fieldBanterSqf =
    Object.keys(compiledFieldBanter).length > 0
      ? toSqfValue(compiledFieldBanter, 0)
      : 'createHashMapFromArray []';

  return [
    `// Generated by arma3-sg2-mod compiler for ${manifest.episodeId} (${manifest.title})`,
    '// Cattle, Not Pets: Do not edit manually; regenerate via "npm run build".',
    '',
    `SG2_EP_MANIFEST_META = ${toSqfValue(meta, 0)};`,
    '',
    `SG2_EP_SQUAD_ROSTER = ${toSqfValue(squadRoster, 0)};`,
    '',
    `SG2_EP_VOICE_PROFILES = ${toSqfValue(manifest.voiceProfiles, 0)};`,
    '',
    `SG2_EP_PORTRAIT_GAZE = ${toSqfValue(portraitGazeMap, 0)};`,
    '',
    `SG2_EP_DEFAULT_LISTENER_TILES = ${toSqfValue(defaultListenerTiles, 0)};`,
    '',
    `SG2_EP_WORLD_STATE_FLAGS = ${toSqfValue(manifest.worldStateFlags, 0)};`,
    '',
    `SG2_EP_SPATIAL_ENTITIES = ${toSqfValue(manifest.spatialEntities, 0)};`,
    '',
    `SG2_EP_DIALOGUE_NODES = ${toSqfValue(compiledNodes, 0)};`,
    '',
    `SG2_EP_FIELD_BANTER = ${fieldBanterSqf};`,
    '',
  ].join('\n');
}

function generateCfgSoundsHpp(manifest: EpisodeManifest): string {
  const indexedLines = collectManifestLines(manifest);
  const soundClasses = indexedLines.map(({ line }) => {
    const soundPath = `sound\\${line.ttsCacheKey}.ogg`;
    return [
      `    class ${line.id}`,
      '    {',
      `        name = ${escapeSqfString(line.id)};`,
      `        sound[] = {${escapeSqfString(soundPath)}, 1.0, 1.0};`,
      `        titles[] = {0, ${escapeSqfString(line.text)}};`,
      '    };',
    ].join('\n');
  });

  return [
    `// Generated CfgSounds for ${manifest.episodeId} (${indexedLines.length} lines)`,
    '// Cattle, Not Pets: Do not edit manually; regenerate via "npm run build".',
    '',
    'class CfgSounds',
    '{',
    '    sounds[] = {};',
    ...soundClasses,
    '};',
    '',
  ].join('\n');
}

function generateRecapSelectorSqf(manifest: EpisodeManifest): string {
  const defaults: Record<string, unknown> = {};
  for (const q of manifest.recapSelector.questions) {
    const defaultOpt = q.options.find((opt) => opt.id === q.defaultOptionId);
    if (defaultOpt) {
      for (const [flagId, flagVal] of Object.entries(defaultOpt.setFlags)) {
        defaults[flagId] = flagVal;
      }
    }
  }

  return [
    `// Generated Recap Selector metadata (IDD 5300) for ${manifest.episodeId}`,
    '// Cattle, Not Pets: Do not edit manually; regenerate via "npm run build".',
    '',
    `SG2_EP_RECAP_SELECTOR = ${toSqfValue(manifest.recapSelector, 0)};`,
    '',
    `SG2_EP_RECAP_DEFAULTS = ${toSqfValue(defaults, 0)};`,
    '',
  ].join('\n');
}

function generateSgcCrewTasksSqf(manifest: EpisodeManifest): string {
  const epId = manifest.episodeId;
  const crew = resolveEpisodeSgcCrew(epId);
  const taskMap: Record<string, unknown[]> = {};
  for (const member of crew) {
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
    `// Generated SGC Hub crew task table for ${epId} (${manifest.title})`,
    '// Cattle, Not Pets: Do not edit manually; regenerate via "npm run build".',
    '',
    `SG2_SGC_CREW_TASKS = ${toSqfValue(taskMap, 0)};`,
    '',
  ].join('\n');
}

function generateOpeningCreditsSqf(
  manifest: EpisodeManifest,
  catalogPath?: string,
): string {
  const epId = manifest.episodeId;
  const catalogMods = loadModCatalogForCredits(catalogPath);
  const plan = buildEpisodeOpeningCreditsPlan(manifest, catalogMods);

  const payload = {
    episodeId: plan.episodeId,
    videoVariant: plan.videoVariant,
    videoPath: plan.videoPath,
    fallbackVideoPath: plan.fallbackVideoPath,
    durationSec: plan.durationSec,
    cues: plan.cues.map((cue) => [
      cue.startSec,
      cue.endSec,
      cue.fadeInSec,
      cue.fadeOutSec,
      cue.slotKind,
      cue.primaryPaaPath,
      cue.fallbackPaaPath,
    ]),
  };

  return [
    `// Generated Opening Credits schedule for ${epId} (${manifest.title})`,
    '// Cattle, Not Pets: Do not edit manually; regenerate via "npm run build".',
    '',
    `SG2_EP_OPENING_CREDITS = ${toSqfValue(payload, 0)};`,
    '',
  ].join('\n');
}

function generateDescriptionExt(manifest: EpisodeManifest): string {
  const epId = manifest.episodeId;
  const identityClasses = SGC_STORY_CREW.map((member) => {
    const idSuffix = member.id.replace(/^(?:sg2_|npc_)/, '');
    const className = `sg2_id_${idSuffix}`;
    const displayName = member.displayName ?? member.description;
    const face = member.face ?? 'Default';
    const glasses = member.inventory.goggles ?? 'None';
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
    `// Generated mission description.ext for ${epId} (${manifest.title})`,
    '// Cattle, Not Pets: Do not edit manually; regenerate via "npm run build".',
    '',
    'author = "Stargate SG-2";',
    `onLoadName = ${escapeSqfString(manifest.title)};`,
    `briefingName = ${escapeSqfString(`${epId.toUpperCase()}: ${manifest.title}`)};`,
    `onLoadMission = ${escapeSqfString(`Destination: ${manifest.destination}`)};`,
    'loadScreen = "portraits\\scene_splash_khnum.jpg";',
    'overviewPicture = "portraits\\scene_splash_khnum.jpg";',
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
    `#include "generated\\${epId}_cfg_sounds.hpp"`,
    '',
  ].join('\n');
}

function generateInitSqf(manifest: EpisodeManifest): string {
  const epId = manifest.episodeId;
  const sqfUnits = toSqfValue(resolveSquadDamageUnitIds(manifest), 0);

  return [
    `// Generated mission init.sqf for ${epId} (${manifest.title})`,
    '// Cattle, Not Pets: Do not edit manually; regenerate via "npm run build".',
    '',
    'call compile preprocessFileLineNumbers "functions\\fn_stagedState.sqf";',
    'call compile preprocessFileLineNumbers "functions\\fn_portraitDialogue.sqf";',
    'call compile preprocessFileLineNumbers "functions\\fn_engagementPosture.sqf";',
    'call compile preprocessFileLineNumbers "functions\\fn_gateTransit.sqf";',
    'call compile preprocessFileLineNumbers "functions\\fn_sgcHub.sqf";',
    'call compile preprocessFileLineNumbers "functions\\fn_combatFeel.sqf";',
    'call compile preprocessFileLineNumbers "functions\\fn_interiorManager.sqf";',
    'call compile preprocessFileLineNumbers "functions\\fn_sgcAmbientCrew.sqf";',
    'call compile preprocessFileLineNumbers "functions\\fn_musicDirector.sqf";',
    'call compile preprocessFileLineNumbers "functions\\fn_openingCredits.sqf";',
    'call compile preprocessFileLineNumbers "functions\\fn_armory.sqf";',
    'call compile preprocessFileLineNumbers "functions\\fn_fieldBanter.sqf";',
    'call compile preprocessFileLineNumbers "functions\\fn_ep01WorldFx.sqf";',
    '',
    `call compile preprocessFileLineNumbers ${escapeSqfString(`generated\\${epId}_dialogue_graph.sqf`)};`,
    `call compile preprocessFileLineNumbers ${escapeSqfString(`generated\\${epId}_recap_selector.sqf`)};`,
    `call compile preprocessFileLineNumbers ${escapeSqfString(`generated\\${epId}_sgc_crew_tasks.sqf`)};`,
    `call compile preprocessFileLineNumbers ${escapeSqfString(`generated\\${epId}_opening_credits.sqf`)};`,
    '',
    '[] call SG2_fnc_initStagedState;',
    '[] call SG2_fnc_initCombatFeel;',
    '[] call SG2_fnc_initMusicDirector;',
    '',
    '// Attach non-lethal Incapacitated protection to protagonist and declared squad units',
    '{',
    '    private _unit = missionNamespace getVariable [_x, objNull];',
    '    if (!isNull _unit) then {',
    '        [_unit] call SG2_fnc_handleSquadmateDamage;',
    '    };',
    `} forEach ${sqfUnits};`,
    '',
    '// Build 3D SGC Hub facility, HUD waypoints, and 4.2m proximity zone triggers',
    '[] call SG2_fnc_buildSgcHubFacility;',
    '[] call SG2_fnc_initOpeningCredits;',
    '[] call SG2_fnc_initSgcZoneTriggers;',
    '',
  ].join('\n');
}

/**
 * Compiles an EpisodeManifest into a deterministic map of relative mission file paths to contents.
 */
export function compileEpisodeToFiles(
  manifest: EpisodeManifest,
  options: CompileEpisodeOptions = {},
): Record<string, string> {
  const epId = manifest.episodeId;
  const cacheDir = options.cacheDir ?? path.resolve(process.cwd(), 'build/tts-cache');
  return {
    'description.ext': generateDescriptionExt(manifest),
    'init.sqf': generateInitSqf(manifest),
    [`generated/${epId}_dialogue_graph.sqf`]: generateDialogueGraphSqf(manifest, cacheDir),
    [`generated/${epId}_cfg_sounds.hpp`]: generateCfgSoundsHpp(manifest),
    [`generated/${epId}_recap_selector.sqf`]: generateRecapSelectorSqf(manifest),
    [`generated/${epId}_sgc_crew_tasks.sqf`]: generateSgcCrewTasksSqf(manifest),
    [`generated/${epId}_opening_credits.sqf`]: generateOpeningCreditsSqf(manifest, options.catalogPath),
  };
}

/**
 * Validates balanced (), [], {}, double/single-quoted strings (with Arma "" / '' escaping),
 * and block comments across SQF, HPP, and description.ext sources.
 */
export function validateSqfBracketBalance(
  sourceText: string,
  fileLabel = 'input',
): string[] {
  const errors: string[] = [];
  const stack: Array<{ char: string; line: number; col: number }> = [];
  const matchingOpen: Record<string, string> = {
    ')': '(',
    ']': '[',
    '}': '{',
  };

  let line = 1;
  let col = 1;
  let inLineComment = false;
  let inBlockComment = false;
  let blockCommentStart = { line: 1, col: 1 };
  let activeQuote: '"' | "'" | null = null;
  let quoteStart = { line: 1, col: 1 };

  for (let i = 0; i < sourceText.length; i += 1) {
    const ch = sourceText[i];
    const next = i + 1 < sourceText.length ? sourceText[i + 1] : '';

    if (ch === '\n') {
      inLineComment = false;
      line += 1;
      col = 1;
      continue;
    }

    if (inLineComment) {
      col += 1;
      continue;
    }

    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        i += 1;
        col += 2;
      } else {
        col += 1;
      }
      continue;
    }

    if (activeQuote !== null) {
      if (ch === activeQuote) {
        if (next === activeQuote) {
          // Arma SQF/HPP doubled quote escape ("" or '')
          i += 1;
          col += 2;
        } else {
          activeQuote = null;
          col += 1;
        }
      } else {
        col += 1;
      }
      continue;
    }

    if (ch === '/' && next === '/') {
      inLineComment = true;
      i += 1;
      col += 2;
      continue;
    }

    if (ch === '/' && next === '*') {
      inBlockComment = true;
      blockCommentStart = { line, col };
      i += 1;
      col += 2;
      continue;
    }

    if (ch === '"' || ch === "'") {
      activeQuote = ch;
      quoteStart = { line, col };
      col += 1;
      continue;
    }

    if (ch === '(' || ch === '[' || ch === '{') {
      stack.push({ char: ch, line, col });
    } else if (ch === ')' || ch === ']' || ch === '}') {
      const expected = matchingOpen[ch];
      const top = stack.pop();
      if (!top) {
        errors.push(`${fileLabel}:${line}:${col}: unexpected closing "${ch}"`);
      } else if (top.char !== expected) {
        errors.push(
          `${fileLabel}:${line}:${col}: mismatched closing "${ch}" (expected match for "${top.char}" opened at ${top.line}:${top.col})`,
        );
      }
    }

    col += 1;
  }

  if (inBlockComment) {
    errors.push(
      `${fileLabel}:${blockCommentStart.line}:${blockCommentStart.col}: unclosed block comment "/*"`,
    );
  }
  if (activeQuote !== null) {
    errors.push(
      `${fileLabel}:${quoteStart.line}:${quoteStart.col}: unclosed string literal (${activeQuote})`,
    );
  }
  for (const unclosed of stack) {
    errors.push(
      `${fileLabel}:${unclosed.line}:${unclosed.col}: unclosed "${unclosed.char}"`,
    );
  }

  if (/\.sqf$/i.test(fileLabel)) {
    const masked = maskSqfCommentsAndStrings(sourceText);
    const exitWithRe = /\bexitWith\b/g;
    let ewMatch: RegExpExecArray | null;
    while ((ewMatch = exitWithRe.exec(masked)) !== null) {
      let prevIdx = ewMatch.index - 1;
      while (prevIdx >= 0 && /\s/.test(masked[prevIdx])) {
        prevIdx -= 1;
      }
      if (prevIdx < 0 || masked[prevIdx] !== ')') {
        const matchLine = masked.slice(0, ewMatch.index).split('\n').length;
        errors.push(
          `${fileLabel}:${matchLine}: bare "exitWith" statement is invalid SQF; use "if (cond) exitWith { ... }"`,
        );
      }
    }
  }

  return errors;
}

function maskSqfCommentsAndStrings(text: string): string {
  let out = '';
  let inLineComment = false;
  let inBlockComment = false;
  let activeQuote: '"' | "'" | null = null;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = i + 1 < text.length ? text[i + 1] : '';

    if (ch === '\n') {
      inLineComment = false;
      out += '\n';
      continue;
    }
    if (inLineComment) {
      out += ' ';
      continue;
    }
    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        out += '  ';
        i += 1;
      } else {
        out += ' ';
      }
      continue;
    }
    if (activeQuote !== null) {
      if (ch === activeQuote) {
        if (next === activeQuote) {
          out += '  ';
          i += 1;
        } else {
          activeQuote = null;
          out += ch;
        }
      } else {
        out += ' ';
      }
      continue;
    }
    if (ch === '/' && next === '/') {
      inLineComment = true;
      out += '  ';
      i += 1;
      continue;
    }
    if (ch === '/' && next === '*') {
      inBlockComment = true;
      out += '  ';
      i += 1;
      continue;
    }
    if (ch === '"' || ch === "'") {
      activeQuote = ch;
      out += ch;
      continue;
    }
    out += ch;
  }

  return out;
}

function stripSqfComments(text: string): string {
  let out = '';
  let inLineComment = false;
  let inBlockComment = false;
  let inString = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = i + 1 < text.length ? text[i + 1] : '';

    if (ch === '\n') {
      inLineComment = false;
      out += '\n';
      continue;
    }
    if (inLineComment) continue;
    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        i += 1;
      }
      continue;
    }
    if (inString) {
      out += ch;
      if (ch === '"') {
        if (next === '"') {
          out += next;
          i += 1;
        } else {
          inString = false;
        }
      }
      continue;
    }
    if (ch === '/' && next === '/') {
      inLineComment = true;
      i += 1;
      continue;
    }
    if (ch === '/' && next === '*') {
      inBlockComment = true;
      i += 1;
      continue;
    }
    if (ch === '"') {
      inString = true;
      out += ch;
      continue;
    }
    out += ch;
  }

  return out;
}

/**
 * Validates Thin Spatial Map (mission.sqm) entity parity against EpisodeManifest (and optional
 * wiring spec markdown) and rejects multi-line SQF logic inside init or expActiv attributes.
 */
export function validateMissionSqmThinContract(
  sqmContent: string,
  manifest: EpisodeManifest,
  wiringDocContent?: string,
  fileLabel = `src/episodes/${manifest.episodeId}/mission.sqm`,
): string[] {
  const errors: string[] = [];
  const balanceErrors = validateSqfBracketBalance(sqmContent, fileLabel);
  errors.push(...balanceErrors);

  const stripped = stripSqfComments(sqmContent);

  const allEntities: Array<{ category: string; id: string }> = [
    ...manifest.spatialEntities.units.map((id) => ({ category: 'unit', id })),
    ...manifest.spatialEntities.zones.map((id) => ({ category: 'zone', id })),
    ...manifest.spatialEntities.triggers.map((id) => ({ category: 'trigger', id })),
  ];

  for (const entity of allEntities) {
    const tokenRe = new RegExp(`(?:^|[^A-Za-z0-9_])${escapeRegExp(entity.id)}(?:$|[^A-Za-z0-9_])`);
    if (!tokenRe.test(stripped)) {
      errors.push(
        `${fileLabel}: missing ${entity.category} identifier "${entity.id}" required by ${manifest.episodeId}-manifest.json`,
      );
    }
    if (wiringDocContent !== undefined && !tokenRe.test(wiringDocContent)) {
      errors.push(
        `docs/episodes/${manifest.episodeId}-wiring.md: missing ${entity.category} identifier "${entity.id}" from manifest`,
      );
    }
  }

  const attrRe = /\b(init|expActiv)\s*=\s*"((?:[^"]|"")*)"/g;
  let match: RegExpExecArray | null;
  while ((match = attrRe.exec(stripped)) !== null) {
    const attrName = match[1];
    const attrValue = match[2];
    const lineNumber = stripped.slice(0, match.index).split('\n').length;

    if (/[\r\n]/.test(attrValue) || /(?:^|[^\\])\\(?:n|r)/.test(attrValue)) {
      errors.push(
        `${fileLabel}:${lineNumber}: multi-line SQF logic is forbidden inside "${attrName}" attribute`,
      );
    }
  }

  return errors;
}
