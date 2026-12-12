/**
 * Read-Only Upstream Episode Manifest Loader, Types, and Structural Validator.
 * Compatible with Node.js v26 native TypeScript type-stripping.
 */

import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export type CommitTrigger = 'outbound_gate_transit' | 'episode_debrief';
export type DialogueLane = 'sardonic' | 'diplomatic' | 'pragmatic';
export type SpecialistId = string;
export type NodeKind = 'narrative' | 'player_lanes' | 'specialist_bottleneck' | 'terminal';
export type EngagementPosture = 'First Contact' | 'Covert' | 'Hostile';
export type FlagKind = 'world_state_flag' | 'sgc_research_unlock' | 'off_world_alliance';
export type FlagValue = boolean | string;
export type CastingTier = 'regular' | 'recurring_guest' | 'one_off_guest';
export type AudioEffect = 'none' | 'goauld_symbiote' | 'radio_comms' | 'sgc_intercom';
export type ModVerificationStatus = 'verified' | 'core_only';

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
  ttsCacheKey: string;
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
  commitTrigger: CommitTrigger;
  voiceProfiles: Record<string, VoiceProfileSpec>;
  spatialEntities: SpatialEntitiesSpec;
  worldStateFlags: Record<string, WorldStateFlagSpec>;
  recapSelector: RecapSelectorSpec;
  dialogueGraph: DialogueGraphSpec;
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
const VALID_MOD_VERIFICATION_STATUSES: readonly ModVerificationStatus[] = ['verified', 'core_only'];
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
    manifest.commitTrigger !== 'episode_debrief'
  ) {
    errors.push(
      `Metadata: invalid commitTrigger "${String(manifest.commitTrigger)}" (expected "outbound_gate_transit" or "episode_debrief")`,
    );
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
      const priorProfile = seenRegularOpenaiVoices.get(vp.openaiVoice);
      if (priorProfile) {
        errors.push(
          `${vpCtx}: Tier 1 openaiVoice hint "${vp.openaiVoice}" collides with "${priorProfile}"`,
        );
      } else {
        seenRegularOpenaiVoices.set(vp.openaiVoice, key);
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

    if (node.kind === 'player_lanes') {
      const presentLanes = new Set(choices.map((c) => c.lane).filter(Boolean));
      for (const lane of CANONICAL_LANES) {
        if (!presentLanes.has(lane)) {
          errors.push(`${nodeCtx}: player_lanes node is missing canonical lane "${lane}"`);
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
