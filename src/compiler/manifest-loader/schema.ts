/**
 * Upstream Episode Manifest Schema Types, Interfaces, and Validation Constants.
 * Compatible with Node.js v26 native TypeScript type-stripping.
 */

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

export interface OpeningCreditsStarringEntry {
  role: string;
  name: string;
}

export interface OpeningCreditsOverrideSpec {
  videoVariant?: 'sterling' | 'talia';
  starring?: OpeningCreditsStarringEntry[];
  guestStarring?: string[];
  subtitleOverride?: string;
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
  povUnitId?: string;
  portraitId: string;
  backdropId?: string;
  backdropFlip?: boolean;
  engagementPosture?: EngagementPosture;
  isTerminal?: boolean;
  commitsSeasonDossier?: boolean;
  lines: DialogueLineSpec[];
  choices: DialogueChoiceSpec[];
}

export interface FieldBanterSpec {
  id: string;
  triggerId: string;
  playOnce?: boolean;
  cooldownSeconds?: number;
  requiresConscious?: string[];
  fallbackBanterId?: string;
  requiresFlags?: Record<string, FlagValue>;
  forbiddenFlags?: Record<string, FlagValue>;
  lines: DialogueLineSpec[];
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
  openingCredits?: OpeningCreditsOverrideSpec;
  commitTrigger: CommitTrigger;
  voiceProfiles: Record<string, VoiceProfileSpec>;
  spatialEntities: SpatialEntitiesSpec;
  worldStateFlags: Record<string, WorldStateFlagSpec>;
  recapSelector: RecapSelectorSpec;
  dialogueGraph: DialogueGraphSpec;
  fieldBanter?: FieldBanterSpec[];
  assetLock?: Record<string, AssetLockEntry>;
}

export interface IndexedDialogueLine {
  nodeId: string;
  line: DialogueLineSpec;
}

export const CANONICAL_LANES: readonly DialogueLane[] = ['sardonic', 'diplomatic', 'pragmatic'];
export const VALID_CASTING_TIERS: readonly CastingTier[] = ['regular', 'recurring_guest', 'one_off_guest'];
export const VALID_AUDIO_EFFECTS: readonly AudioEffect[] = [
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
export const VALID_MOD_VERIFICATION_STATUSES: readonly ModVerificationStatus[] = ['verified', 'core_only'];
export const VALID_MEDIA_ASSET_KINDS: readonly MediaAssetKind[] = [
  'portrait',
  'backdrop',
  'character_ref',
  'voice_audio',
  'music_track',
  'video_clip',
];
export const CATALOG_MOD_ID_RE = /^[a-z0-9][a-z0-9_]*$/;
export const FORBIDDEN_LIKENESS_PATTERNS: readonly RegExp[] = [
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
export const SHA256_HEX_RE = /^[a-f0-9]{64}$/;
export const EM_DASH = '\u2014';
export const EM_DASH_ENTITY = '&' + 'mdash;';
