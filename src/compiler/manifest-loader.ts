/**
 * Read-Only Upstream Episode Manifest Loader, Types, and Structural Validator.
 * Compatible with Node.js v26 native TypeScript type-stripping.
 */

import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export type CommitTrigger = 'outbound_gate_transit' | 'episode_debrief' | 'prologue_cold_open';
export type DialogueLane = 'sardonic' | 'diplomatic' | 'pragmatic';
export type SpecialistId = string;
export type NodeKind =
  | 'narrative'
  | 'inquiry_hub'
  | 'player_lanes'
  | 'specialist_bottleneck'
  | 'terminal';
export type EngagementPosture = 'First Contact' | 'Covert' | 'Hostile';
export type FlagKind = 'world_state_flag' | 'sgc_research_unlock' | 'off_world_alliance';
export type FlagValue = boolean | string;
export type CastingTier = 'regular' | 'recurring_guest' | 'one_off_guest';
export type AudioEffect = 'none' | 'goauld_symbiote' | 'radio_comms' | 'sgc_intercom';
export type PacingMode = 'high_octane' | 'standard_banter' | 'reflective';
export type ModVerificationStatus = 'verified' | 'core_only';
export type MediaAssetKind =
  | 'portrait'
  | 'backdrop'
  | 'character_ref'
  | 'voice_audio'
  | 'music_track'
  | 'video_clip';

export interface WorkshopDependenciesSpec {
  seasonCore: string[];
  episodeAddon: string[];
}

export interface AssetLockEntry {
  sha256: string;
  kind: MediaAssetKind;
  r2Key: string;
  mimeType: string;
}

export interface ModCatalogEntry {
  id: string;
  modpackTier: 'season_core' | 'episode_addon';
  status: 'scouted' | 'verified';
}

export interface ModCatalogSpec {
  schemaVersion?: string;
  mods: ModCatalogEntry[];
}

export interface VoiceProfileSpec {
  id: string;
  characterName: string;
  unitId: string;
  role: string;
  castingTier?: CastingTier;
  cultureVoiceId?: string;
  ageRange?: string;
  gender?: string;
  timbre?: string;
  accent?: string;
  cadence?: string;
  deliveryTraits?: string[];
  actorPrompt?: string;
  openaiVoice?: string;
  elevenlabsVoiceId?: string;
  persona: string;
  defaultTone: string;
}

export interface SpatialEntitiesSpec {
  units: string[];
  zones: string[];
  triggers: string[];
}

export interface WorldStateFlagSpec {
  id: string;
  kind: FlagKind;
  valueType: 'boolean' | 'enum' | 'string';
  allowedValues?: FlagValue[];
  defaultValue: FlagValue;
  stagingNamespace: 'missionNamespace';
  commitTarget: 'profileNamespace';
  description: string;
  downstreamPayoff: string;
}

export interface RecapOptionSpec {
  id: string;
  label: string;
  summary: string;
  setFlags: Record<string, FlagValue>;
}

export interface RecapQuestionSpec {
  id: string;
  prompt: string;
  flagId: string;
  defaultOptionId: string;
  options: RecapOptionSpec[];
}

export interface RecapSelectorSpec {
  episodeId: string;
  title: string;
  summary: string;
  questions: RecapQuestionSpec[];
}

export interface DialogueLineSpec {
  id: string;
  voiceProfile: string;
  speakerName: string;
  text: string;
  toneInstruction: string;
  audioEffect?: AudioEffect;
  pacingMode?: PacingMode;
  ttsCacheKey: string;
  curatedAudioSha256?: string;
  backdropId?: string;
  backdropFlip?: boolean;
}

export interface DialogueChoiceSpec {
  id: string;
  label: string;
  lane?: DialogueLane;
  specialist?: SpecialistId;
  requiresConsciousNearby?: string[];
  fallback?: boolean;
  requiresFlags?: Record<string, FlagValue>;
  setFlags?: Record<string, FlagValue>;
  attachSquadmates?: string[];
  nextNodeId: string;
}

export interface DialogueNodeSpec {
  id: string;
  sceneId: string;
  zoneId: string;
  triggerId?: string;
  kind: NodeKind;
  speaker: string;
  portraitId: string;
  backdropId?: string;
  backdropFlip?: boolean;
  engagementPosture?: EngagementPosture;
  isTerminal?: boolean;
  commitsSeasonDossier?: boolean;
  lines: DialogueLineSpec[];
  choices: DialogueChoiceSpec[];
}

export interface DialogueGraphSpec {
  entryNodeId: string;
  nodes: Record<string, DialogueNodeSpec>;
}

export interface EpisodeManifest {
  schemaVersion: string;
  episodeId: string;
  title: string;
  canonAnchor: string;
  destination: string;
  protagonistUnitId?: string;
  modVerificationStatus?: ModVerificationStatus;
  workshopDependencies?: WorkshopDependenciesSpec;
  commitTrigger: CommitTrigger;
  voiceProfiles: Record<string, VoiceProfileSpec>;
  spatialEntities: SpatialEntitiesSpec;
  worldStateFlags: Record<string, WorldStateFlagSpec>;
  recapSelector: RecapSelectorSpec;
  dialogueGraph: DialogueGraphSpec;
  assetLock?: Record<string, AssetLockEntry>;
}

export interface IndexedDialogueLine {
  nodeId: string;
  line: DialogueLineSpec;
}

const CANONICAL_LANES: readonly DialogueLane[] = ['sardonic', 'diplomatic', 'pragmatic'];
const VALID_CASTING_TIERS: readonly CastingTier[] = ['regular', 'recurring_guest', 'one_off_guest'];
const VALID_AUDIO_EFFECTS: readonly AudioEffect[] = [
  'none',
  'goauld_symbiote',
  'radio_comms',
  'sgc_intercom',
];
export const VALID_PACING_MODES: readonly PacingMode[] = [
  'high_octane',
  'standard_banter',
  'reflective',
];
const VALID_MOD_VERIFICATION_STATUSES: readonly ModVerificationStatus[] = ['verified', 'core_only'];
export const VALID_MEDIA_ASSET_KINDS: readonly MediaAssetKind[] = [
  'portrait',
  'backdrop',
  'character_ref',
  'voice_audio',
  'music_track',
  'video_clip',
];
const CATALOG_MOD_ID_RE = /^[a-z0-9][a-z0-9_]*$/;
const FORBIDDEN_LIKENESS_PATTERNS: readonly RegExp[] = [
  /\bdon\s+s\.?\s+davis\b/i,
  /\brichard\s+dean\s+anderson\b/i,
  /\bamanda\s+tapping\b/i,
  /\bmichael\s+shanks\b/i,
  /\bteryl\s+rothery\b/i,
  /\bchristopher\s+judge\b/i,
  /\bsuanne\s+braun\b/i,
  /\bpeter\s+williams\b/i,
  /\btom\s+mcbeath\b/i,
  /\bsounds\s+like\b/i,
  /\bimpersonate\b/i,
];
const SHA256_HEX_RE = /^[a-f0-9]{64}$/;
const EM_DASH = '\u2014';
const EM_DASH_ENTITY = '&' + 'mdash;';

function checkLikenessHygiene(
  text: string | undefined,
  context: string,
  errors: string[],
): void {
  if (!text) return;
  for (const pattern of FORBIDDEN_LIKENESS_PATTERNS) {
    if (pattern.test(text)) {
      errors.push(
        `${context}: contains forbidden actor name or likeness-impersonation phrasing (${pattern.source})`,
      );
    }
  }
}

/**
 * Computes the deterministic SHA-256 cache key for TTS synthesis per ADR-0004 and ADR-0007.
 * Preserves exact 3-part key format when audioEffect is omitted or "none".
 */
export function computeTtsCacheKey(
  voiceProfile: string,
  lineText: string,
  toneInstruction: string,
  audioEffect?: AudioEffect,
): string {
  const payload =
    audioEffect && audioEffect !== 'none'
      ? `${voiceProfile}|${lineText}|${toneInstruction}|${audioEffect}`
      : `${voiceProfile}|${lineText}|${toneInstruction}`;
  return createHash('sha256').update(payload, 'utf8').digest('hex');
}

function canonicalizeFlagMutations(flags?: Record<string, FlagValue>): string {
  if (!flags) return '{}';
  const sortedEntries = Object.entries(flags).sort(([a], [b]) => a.localeCompare(b));
  return JSON.stringify(Object.fromEntries(sortedEntries));
}

function validateFlagAssignment(
  flagMap: Record<string, WorldStateFlagSpec>,
  flagId: string,
  value: FlagValue,
  context: string,
  errors: string[],
): void {
  const spec = flagMap[flagId];
  if (!spec) {
    errors.push(`${context}: references undeclared World State Flag "${flagId}"`);
    return;
  }
  if (!spec.downstreamPayoff || spec.downstreamPayoff.trim().length === 0) {
    errors.push(`${context}: World State Flag "${flagId}" is missing a non-empty downstreamPayoff`);
  }
  if (spec.valueType === 'boolean' && typeof value !== 'boolean') {
    errors.push(`${context}: flag "${flagId}" expects boolean value, got ${typeof value}`);
  }
  if (spec.valueType === 'enum') {
    if (!Array.isArray(spec.allowedValues) || !spec.allowedValues.includes(value)) {
      errors.push(
        `${context}: flag "${flagId}" value "${String(value)}" is not in allowedValues`,
      );
    }
  }
}

function validateCatalogModIds(
  ids: unknown,
  fieldName: string,
  errors: string[],
): void {
  const ctx = `workshopDependencies.${fieldName}`;
  if (!Array.isArray(ids)) {
    errors.push(`${ctx}: must be an array of mod-catalog.json 1:1 IDs per ADR-0006`);
    return;
  }
  const seen = new Set<string>();
  for (const rawId of ids) {
    if (typeof rawId !== 'string' || rawId.trim().length === 0) {
      errors.push(
        `${ctx}: entries must be non-empty strings matching mod-catalog.json 1:1 IDs per ADR-0006`,
      );
      continue;
    }
    if (rawId.startsWith('@')) {
      errors.push(
        `${ctx}: "${rawId}" uses an "@"-prefixed addon name; use canonical mod-catalog.json 1:1 IDs per ADR-0006`,
      );
      continue;
    }
    if (!CATALOG_MOD_ID_RE.test(rawId)) {
      errors.push(
        `${ctx}: "${rawId}" is not a valid mod-catalog.json 1:1 ID per ADR-0006 (must match ${CATALOG_MOD_ID_RE.source}, never "@"-prefixed addon names)`,
      );
      continue;
    }
    if (seen.has(rawId)) {
      errors.push(`${ctx}: duplicate mod ID "${rawId}"`);
    } else {
      seen.add(rawId);
    }
  }
}

function validateBackdropOverrides(
  backdropId: unknown,
  backdropFlip: unknown,
  hasAssetLock: boolean,
  backdropAssetKeys: ReadonlySet<string>,
  context: string,
  errors: string[],
): void {
  if (backdropId !== undefined) {
    if (typeof backdropId !== 'string' || backdropId.trim().length === 0) {
      errors.push(`${context}: backdropId must be a non-empty string`);
    } else if (hasAssetLock && !backdropAssetKeys.has(backdropId)) {
      errors.push(
        `${context}: backdropId "${backdropId}" has no matching backdrop entry in manifest.assetLock`,
      );
    }
  }
  if (backdropFlip !== undefined && typeof backdropFlip !== 'boolean') {
    errors.push(`${context}: backdropFlip must be a boolean`);
  }
}

/**
 * Validates that an r2Key is a safe relative object path without traversal or leading slashes.
 */
export function validateSafeRelativeR2Key(r2Key: unknown): string | null {
  if (typeof r2Key !== 'string' || r2Key.trim().length === 0) {
    return 'r2Key must be a non-empty safe relative path';
  }
  if (r2Key !== r2Key.trim()) {
    return `r2Key "${r2Key}" must not have leading or trailing whitespace`;
  }
  if (r2Key.startsWith('/')) {
    return `r2Key "${r2Key}" must be a relative path without a leading "/"`;
  }
  if (r2Key.includes('\\')) {
    return `r2Key "${r2Key}" must use "/" separators and never "\\"`;
  }
  if (r2Key.includes('\0')) {
    return `r2Key "${r2Key}" must not contain null bytes`;
  }
  const segments = r2Key.split('/');
  if (segments.some((seg) => seg.length === 0)) {
    return `r2Key "${r2Key}" must not contain empty path segments ("//" or trailing "/")`;
  }
  if (segments.some((seg) => seg === '.' || seg === '..')) {
    return `r2Key "${r2Key}" must not contain "." or ".." path traversal segments`;
  }
  return null;
}

/**
 * Validates structural integrity, TTS cache hashes, 3-lane nodes, specialist fallbacks,
 * commit triggers, and spatial entity references on an EpisodeManifest.
 */
export function validateEpisodeManifest(manifest: EpisodeManifest): string[] {
  const errors: string[] = [];

  for (const field of ['schemaVersion', 'episodeId', 'title', 'canonAnchor', 'destination'] as const) {
    if (!manifest[field] || manifest[field].trim().length === 0) {
      errors.push(`Metadata: "${field}" must be a non-empty string`);
    }
  }
  if (manifest.protagonistUnitId !== undefined && manifest.protagonistUnitId.trim().length === 0) {
    errors.push('Metadata: "protagonistUnitId" must be a non-empty string when provided');
  }
  if (
    manifest.modVerificationStatus !== undefined &&
    !VALID_MOD_VERIFICATION_STATUSES.includes(manifest.modVerificationStatus)
  ) {
    errors.push(
      `Metadata: invalid modVerificationStatus "${String(manifest.modVerificationStatus)}" (expected "verified" or "core_only")`,
    );
  }
  if (
    manifest.commitTrigger !== 'outbound_gate_transit' &&
    manifest.commitTrigger !== 'episode_debrief' &&
    manifest.commitTrigger !== 'prologue_cold_open'
  ) {
    errors.push(
      `Metadata: invalid commitTrigger "${String(manifest.commitTrigger)}" (expected "outbound_gate_transit", "episode_debrief", or "prologue_cold_open")`,
    );
  }

  if (manifest.workshopDependencies !== undefined) {
    if (
      typeof manifest.workshopDependencies !== 'object' ||
      manifest.workshopDependencies === null ||
      Array.isArray(manifest.workshopDependencies)
    ) {
      errors.push('workshopDependencies: must be an object with seasonCore and episodeAddon arrays');
    } else {
      validateCatalogModIds(manifest.workshopDependencies.seasonCore, 'seasonCore', errors);
      validateCatalogModIds(manifest.workshopDependencies.episodeAddon, 'episodeAddon', errors);
    }
  }

  const voiceAudioAssetHashes = new Set<string>();
  const backdropAssetKeys = new Set<string>();
  if (manifest.assetLock !== undefined) {
    if (
      typeof manifest.assetLock !== 'object' ||
      manifest.assetLock === null ||
      Array.isArray(manifest.assetLock)
    ) {
      errors.push('assetLock: must be a record mapping asset keys to AssetLockEntry objects');
    } else {
      for (const [assetKey, entry] of Object.entries(manifest.assetLock)) {
        const assetCtx = `assetLock["${assetKey}"]`;
        if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
          errors.push(`${assetCtx}: must be an AssetLockEntry object`);
          continue;
        }
        const validSha = typeof entry.sha256 === 'string' && SHA256_HEX_RE.test(entry.sha256);
        if (!validSha) {
          errors.push(`${assetCtx}: sha256 must be a 64-character lowercase hex string`);
        }
        if (!VALID_MEDIA_ASSET_KINDS.includes(entry.kind)) {
          errors.push(
            `${assetCtx}: invalid kind "${String(entry.kind)}" (expected one of ${VALID_MEDIA_ASSET_KINDS.join(', ')})`,
          );
        }
        const r2KeyError = validateSafeRelativeR2Key(entry.r2Key);
        if (r2KeyError) {
          errors.push(`${assetCtx}: ${r2KeyError}`);
        }
        if (typeof entry.mimeType !== 'string' || entry.mimeType.trim().length === 0) {
          errors.push(`${assetCtx}: mimeType must be a non-empty string`);
        }
        if (entry.kind === 'voice_audio' && validSha) {
          voiceAudioAssetHashes.add(entry.sha256);
        }
        if (entry.kind === 'backdrop') {
          backdropAssetKeys.add(assetKey);
        }
      }
    }
  }

  const units = new Set(manifest.spatialEntities?.units ?? []);
  const zones = new Set(manifest.spatialEntities?.zones ?? []);
  const triggers = new Set(manifest.spatialEntities?.triggers ?? []);
  if (units.size === 0 || zones.size === 0 || triggers.size === 0) {
    errors.push('spatialEntities: units, zones, and triggers must each be non-empty');
  }
  const resolvedProtagonistUnitId = manifest.protagonistUnitId ?? 'sg2_mercer';
  if (resolvedProtagonistUnitId.trim().length > 0 && !units.has(resolvedProtagonistUnitId)) {
    errors.push(
      `Metadata: protagonistUnitId "${resolvedProtagonistUnitId}" does not exist in spatialEntities.units`,
    );
  }

  const voiceProfiles = manifest.voiceProfiles ?? {};
  if (Object.keys(voiceProfiles).length === 0) {
    errors.push('voiceProfiles: manifest must declare at least one Voice Profile');
  }
  const seenRegularOpenaiVoices = new Map<string, string>();
  const seenRegularElevenlabsVoices = new Map<string, string>();
  for (const [key, vp] of Object.entries(voiceProfiles)) {
    const vpCtx = `voiceProfiles["${key}"]`;
    if (vp.id !== key) {
      errors.push(`${vpCtx}: id "${vp.id}" must match key "${key}"`);
    }
    if (!vp.characterName || !vp.unitId || !vp.persona || !vp.defaultTone) {
      errors.push(
        `${vpCtx}: missing required characterName, unitId, persona, or defaultTone`,
      );
    }
    if (vp.castingTier !== undefined && !VALID_CASTING_TIERS.includes(vp.castingTier)) {
      errors.push(`${vpCtx}: invalid castingTier "${String(vp.castingTier)}"`);
    }
    if (vp.actorPrompt !== undefined && vp.actorPrompt.trim().length === 0) {
      errors.push(`${vpCtx}: actorPrompt must be non-empty when provided`);
    }
    if (vp.castingTier === 'regular' && vp.openaiVoice) {
      const normalizedOpenaiVoice = vp.openaiVoice.trim().toLowerCase();
      if (normalizedOpenaiVoice.length > 0) {
        const priorProfile = seenRegularOpenaiVoices.get(normalizedOpenaiVoice);
        if (priorProfile) {
          errors.push(
            `${vpCtx}: Tier 1 openaiVoice hint "${vp.openaiVoice}" collides with "${priorProfile}"`,
          );
        } else {
          seenRegularOpenaiVoices.set(normalizedOpenaiVoice, key);
        }
      }
    }
    if (vp.elevenlabsVoiceId !== undefined) {
      if (typeof vp.elevenlabsVoiceId !== 'string') {
        errors.push(`${vpCtx}: elevenlabsVoiceId must be a string`);
      } else {
        const trimmedElevenlabsVoice = vp.elevenlabsVoiceId.trim();
        if (vp.castingTier === 'regular' && trimmedElevenlabsVoice.length > 0) {
          const priorProfile = seenRegularElevenlabsVoices.get(trimmedElevenlabsVoice);
          if (priorProfile) {
            errors.push(
              `${vpCtx}: Tier 1 elevenlabsVoiceId hint "${vp.elevenlabsVoiceId}" collides with "${priorProfile}"`,
            );
          } else {
            seenRegularElevenlabsVoices.set(trimmedElevenlabsVoice, key);
          }
        }
      }
    }
    checkLikenessHygiene(vp.actorPrompt, `${vpCtx}.actorPrompt`, errors);
    checkLikenessHygiene(vp.persona, `${vpCtx}.persona`, errors);
    checkLikenessHygiene(vp.defaultTone, `${vpCtx}.defaultTone`, errors);
  }

  const flags = manifest.worldStateFlags ?? {};
  for (const [flagKey, flagSpec] of Object.entries(flags)) {
    if (flagSpec.id !== flagKey) {
      errors.push(`worldStateFlags["${flagKey}"]: id "${flagSpec.id}" must match key "${flagKey}"`);
    }
    if (!flagSpec.description || flagSpec.description.trim().length === 0) {
      errors.push(`worldStateFlags["${flagKey}"]: description must be non-empty`);
    }
    if (!flagSpec.downstreamPayoff || flagSpec.downstreamPayoff.trim().length === 0) {
      errors.push(`worldStateFlags["${flagKey}"]: downstreamPayoff must be non-empty`);
    }
  }

  const recap = manifest.recapSelector;
  if (!recap || recap.episodeId !== manifest.episodeId) {
    errors.push('recapSelector: episodeId must match manifest.episodeId');
  } else {
    for (const q of recap.questions ?? []) {
      if (!flags[q.flagId]) {
        errors.push(`recapSelector.questions["${q.id}"]: undeclared flagId "${q.flagId}"`);
      }
      const optionIds = new Set(q.options.map((opt) => opt.id));
      if (!optionIds.has(q.defaultOptionId)) {
        errors.push(
          `recapSelector.questions["${q.id}"]: defaultOptionId "${q.defaultOptionId}" not found in options`,
        );
      }
      for (const opt of q.options) {
        for (const [fId, fVal] of Object.entries(opt.setFlags ?? {})) {
          validateFlagAssignment(
            flags,
            fId,
            fVal,
            `recapSelector.questions["${q.id}"].options["${opt.id}"]`,
            errors,
          );
        }
      }
    }
  }

  const graph = manifest.dialogueGraph;
  const nodes = graph?.nodes ?? {};
  if (!graph?.entryNodeId || !nodes[graph.entryNodeId]) {
    errors.push(
      `dialogueGraph: entryNodeId "${String(graph?.entryNodeId)}" does not exist in dialogueGraph.nodes`,
    );
  }

  const seenLineIds = new Set<string>();
  let terminalNodeCount = 0;

  for (const [nodeKey, node] of Object.entries(nodes)) {
    const nodeCtx = `dialogueGraph.nodes["${nodeKey}"]`;
    if (node.id !== nodeKey) {
      errors.push(`${nodeCtx}: node.id "${node.id}" must match key "${nodeKey}"`);
    }
    if (!voiceProfiles[node.speaker]) {
      errors.push(`${nodeCtx}: speaker "${node.speaker}" does not exist in manifest.voiceProfiles`);
    }
    if (!zones.has(node.zoneId)) {
      errors.push(`${nodeCtx}: zoneId "${node.zoneId}" does not exist in spatialEntities.zones`);
    }
    if (node.triggerId && !triggers.has(node.triggerId)) {
      errors.push(
        `${nodeCtx}: triggerId "${node.triggerId}" does not exist in spatialEntities.triggers`,
      );
    }
    validateBackdropOverrides(
      node.backdropId,
      node.backdropFlip,
      manifest.assetLock !== undefined,
      backdropAssetKeys,
      nodeCtx,
      errors,
    );

    if (!Array.isArray(node.lines) || node.lines.length === 0) {
      errors.push(`${nodeCtx}: must contain at least one dialogue line`);
    } else {
      for (const line of node.lines) {
        const lineCtx = `${nodeCtx}.lines["${line.id}"]`;
        if (!line.id || line.id.trim().length === 0) {
          errors.push(`${nodeCtx}: dialogue line is missing an id`);
        } else if (seenLineIds.has(line.id)) {
          errors.push(`${lineCtx}: duplicate dialogue line id "${line.id}"`);
        } else {
          seenLineIds.add(line.id);
        }
        if (!voiceProfiles[line.voiceProfile]) {
          errors.push(
            `${lineCtx}: voiceProfile "${line.voiceProfile}" does not exist in manifest.voiceProfiles`,
          );
        }
        if (!line.text || line.text.trim().length === 0) {
          errors.push(`${lineCtx}: line text must be non-empty`);
        }
        if (!line.toneInstruction || line.toneInstruction.trim().length === 0) {
          errors.push(`${lineCtx}: toneInstruction must be non-empty`);
        }
        checkLikenessHygiene(line.toneInstruction, `${lineCtx}.toneInstruction`, errors);
        if (line.audioEffect !== undefined && !VALID_AUDIO_EFFECTS.includes(line.audioEffect)) {
          errors.push(`${lineCtx}: invalid audioEffect "${String(line.audioEffect)}"`);
        }
        if (line.pacingMode !== undefined && !VALID_PACING_MODES.includes(line.pacingMode)) {
          errors.push(
            `${lineCtx}: invalid pacingMode "${String(line.pacingMode)}" (expected one of ${VALID_PACING_MODES.join(', ')})`,
          );
        }
        const expectedHash = computeTtsCacheKey(
          line.voiceProfile,
          line.text,
          line.toneInstruction,
          line.audioEffect,
        );
        if (!SHA256_HEX_RE.test(line.ttsCacheKey) || line.ttsCacheKey !== expectedHash) {
          errors.push(
            `${lineCtx}: invalid ttsCacheKey "${line.ttsCacheKey}" (expected "${expectedHash}")`,
          );
        }
        if (line.curatedAudioSha256 !== undefined) {
          if (
            typeof line.curatedAudioSha256 !== 'string' ||
            !SHA256_HEX_RE.test(line.curatedAudioSha256)
          ) {
            errors.push(
              `${lineCtx}: curatedAudioSha256 "${String(line.curatedAudioSha256)}" must be a 64-character lowercase hex string`,
            );
          } else if (!voiceAudioAssetHashes.has(line.curatedAudioSha256)) {
            errors.push(
              `${lineCtx}: curatedAudioSha256 "${line.curatedAudioSha256}" has no matching voice_audio entry in manifest.assetLock`,
            );
          }
        }
        validateBackdropOverrides(
          line.backdropId,
          line.backdropFlip,
          manifest.assetLock !== undefined,
          backdropAssetKeys,
          lineCtx,
          errors,
        );
      }
    }

    const choices = node.choices ?? [];
    if (node.kind === 'terminal' || node.isTerminal) {
      terminalNodeCount += 1;
      if (choices.length > 0) {
        errors.push(`${nodeCtx}: terminal node must have empty choices[]`);
      }
    } else if (choices.length === 0) {
      errors.push(`${nodeCtx}: non-terminal node must have at least one outgoing choice`);
    }

    if (node.kind === 'inquiry_hub' && choices.length < 2) {
      errors.push(
        `${nodeCtx}: inquiry_hub node must have at least 2 outgoing choices (at least one optional lore topic plus an advance/exit choice)`,
      );
    }

    if (node.kind === 'player_lanes') {
      const presentLanes = new Set(choices.map((c) => c.lane).filter(Boolean));
      for (const lane of CANONICAL_LANES) {
        if (!presentLanes.has(lane)) {
          errors.push(`${nodeCtx}: player_lanes node is missing canonical lane "${lane}"`);
        }
      }
      if (choices.length >= 2) {
        const distinctTargets = new Set(choices.map((c) => c.nextNodeId));
        const distinctFlagMutations = new Set(
          choices.map((c) => canonicalizeFlagMutations(c.setFlags)),
        );
        if (distinctTargets.size < 2 && distinctFlagMutations.size < 2) {
          errors.push(
            `${nodeCtx}: player_lanes node choices silently converge onto identical nextNodeId "${choices[0].nextNodeId}" with identical/empty setFlags; require at least 2 distinct nextNodeId targets or 2 distinct setFlags mutations per ADR-0011`,
          );
        }
      }
    }

    if (node.kind === 'specialist_bottleneck') {
      const specialistChoices = choices.filter((c) => Boolean(c.specialist));
      const fallbackChoices = choices.filter((c) => c.fallback === true);
      if (specialistChoices.length === 0) {
        errors.push(
          `${nodeCtx}: specialist_bottleneck node must include at least one choice with "specialist" set`,
        );
      }
      if (fallbackChoices.length === 0) {
        errors.push(
          `${nodeCtx}: specialist_bottleneck node must include at least one choice with "fallback: true"`,
        );
      }
    }

    for (const choice of choices) {
      const choiceCtx = `${nodeCtx}.choices["${choice.id}"]`;
      if (!choice.nextNodeId || !nodes[choice.nextNodeId]) {
        errors.push(
          `${choiceCtx}: nextNodeId "${String(choice.nextNodeId)}" does not exist in dialogueGraph.nodes`,
        );
      }
      if (
        choice.specialist &&
        (!choice.requiresConsciousNearby || choice.requiresConsciousNearby.length === 0)
      ) {
        errors.push(
          `${choiceCtx}: specialist choice "${choice.specialist}" must declare requiresConsciousNearby preconditions`,
        );
      }
      for (const unitId of choice.requiresConsciousNearby ?? []) {
        if (!units.has(unitId)) {
          errors.push(`${choiceCtx}: requiresConsciousNearby unit "${unitId}" not in spatialEntities.units`);
        }
      }
      for (const unitId of choice.attachSquadmates ?? []) {
        if (!units.has(unitId)) {
          errors.push(`${choiceCtx}: attachSquadmates unit "${unitId}" not in spatialEntities.units`);
        }
      }
      for (const reqFlagId of Object.keys(choice.requiresFlags ?? {})) {
        if (!flags[reqFlagId]) {
          errors.push(`${choiceCtx}: requiresFlags references undeclared flag "${reqFlagId}"`);
        }
      }
      for (const [flagId, flagValue] of Object.entries(choice.setFlags ?? {})) {
        validateFlagAssignment(flags, flagId, flagValue, choiceCtx, errors);
      }
    }
  }

  if (terminalNodeCount === 0) {
    errors.push('dialogueGraph: must define at least one terminal node');
  }

  if (graph?.entryNodeId && nodes[graph.entryNodeId]) {
    const visited = new Set<string>();
    const queue: string[] = [graph.entryNodeId];
    while (queue.length > 0) {
      const currentId = queue.shift() as string;
      if (visited.has(currentId)) continue;
      visited.add(currentId);
      const node = nodes[currentId];
      for (const choice of node.choices ?? []) {
        if (choice.nextNodeId && nodes[choice.nextNodeId] && !visited.has(choice.nextNodeId)) {
          queue.push(choice.nextNodeId);
        }
      }
    }
    for (const nodeId of Object.keys(nodes)) {
      if (!visited.has(nodeId)) {
        errors.push(
          `dialogueGraph: node "${nodeId}" is unreachable from entryNodeId "${graph.entryNodeId}"`,
        );
      }
    }
  }

  const serialized = JSON.stringify(manifest);
  if (serialized.includes(EM_DASH) || serialized.includes(EM_DASH_ENTITY)) {
    errors.push('Hygiene: serialized manifest contains forbidden em-dash character or HTML entity');
  }

  return errors;
}

/**
 * Resolves an upstream Episode Manifest path from either an episode ID (e.g. "ep00")
 * or a direct file path, always reading from ../arma3-sg2-story read-only.
 */
export function resolveUpstreamManifestPath(
  episodeOrPath: string,
  storyRepoDir: string = path.resolve(process.cwd(), '../arma3-sg2-story'),
): string {
  if (episodeOrPath.endsWith('.json') || episodeOrPath.includes(path.sep) || episodeOrPath.includes('/')) {
    return path.resolve(episodeOrPath);
  }
  return path.join(storyRepoDir, 'dist', 'episodes', `${episodeOrPath}-manifest.json`);
}

/**
 * Loads and validates an upstream Episode Manifest read-only.
 */
export function loadEpisodeManifest(
  episodeOrPath: string,
  storyRepoDir?: string,
): EpisodeManifest {
  const manifestPath = resolveUpstreamManifestPath(episodeOrPath, storyRepoDir);
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`Upstream Episode Manifest not found: ${manifestPath}`);
  }
  const raw = fs.readFileSync(manifestPath, 'utf8');
  const parsed = JSON.parse(raw) as EpisodeManifest;
  const errors = validateEpisodeManifest(parsed);
  if (errors.length > 0) {
    throw new Error(
      `Invalid Episode Manifest at ${manifestPath}:\n${errors.map((err) => `  - ${err}`).join('\n')}`,
    );
  }
  return parsed;
}

/**
 * Collects all dialogue lines across an EpisodeManifest in deterministic node order.
 */
export function collectManifestLines(manifest: EpisodeManifest): IndexedDialogueLine[] {
  const result: IndexedDialogueLine[] = [];
  for (const node of Object.values(manifest.dialogueGraph.nodes)) {
    for (const line of node.lines) {
      result.push({ nodeId: node.id, line });
    }
  }
  return result;
}

/**
 * Cross-validates EpisodeManifest.workshopDependencies 1:1 against docs/mod-catalog.json per ADR-0006.
 */
export function validateWorkshopDependenciesAgainstCatalog(
  manifest: EpisodeManifest,
  catalog: ModCatalogSpec,
): string[] {
  if (manifest.workshopDependencies === undefined) {
    return [];
  }

  const errors: string[] = [];
  const catalogById = new Map<string, ModCatalogEntry>();
  for (const mod of catalog?.mods ?? []) {
    if (mod && typeof mod.id === 'string') {
      catalogById.set(mod.id, mod);
    }
  }

  const tierSpecs: ReadonlyArray<{
    field: keyof WorkshopDependenciesSpec;
    expectedTier: ModCatalogEntry['modpackTier'];
  }> = [
    { field: 'seasonCore', expectedTier: 'season_core' },
    { field: 'episodeAddon', expectedTier: 'episode_addon' },
  ];

  for (const { field, expectedTier } of tierSpecs) {
    const modIds = manifest.workshopDependencies[field];
    if (!Array.isArray(modIds)) {
      errors.push(`workshopDependencies.${field}: must be an array`);
      continue;
    }
    for (const modId of modIds) {
      const entry = catalogById.get(modId);
      if (!entry) {
        errors.push(
          `workshopDependencies.${field}: mod ID "${modId}" does not exist in docs/mod-catalog.json`,
        );
        continue;
      }
      if (entry.modpackTier !== expectedTier) {
        errors.push(
          `workshopDependencies.${field}: mod ID "${modId}" has modpackTier "${entry.modpackTier}" (expected "${expectedTier}")`,
        );
      }
      if (manifest.modVerificationStatus === 'verified' && entry.status !== 'verified') {
        errors.push(
          `workshopDependencies.${field}: mod ID "${modId}" has status "${entry.status}" (manifest.modVerificationStatus="verified" requires "verified")`,
        );
      }
    }
  }

  return errors;
}
