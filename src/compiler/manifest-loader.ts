/**
 * Read-Only Upstream Episode Manifest Loader, Types, and Structural Validator.
 * Compatible with Node.js v26 native TypeScript type-stripping.
 */

export type {
  AssetLockEntry,
  AudioEffect,
  CastingTier,
  CommitTrigger,
  DialogueChoiceSpec,
  DialogueGraphSpec,
  DialogueLane,
  DialogueLineSpec,
  DialogueNodeSpec,
  EngagementPosture,
  EpisodeManifest,
  FieldBanterSpec,
  FlagKind,
  FlagValue,
  IndexedDialogueLine,
  MediaAssetKind,
  ModCatalogEntry,
  ModCatalogSpec,
  ModVerificationStatus,
  NodeKind,
  PacingMode,
  RecapOptionSpec,
  RecapQuestionSpec,
  RecapSelectorSpec,
  SpatialEntitiesSpec,
  SpecialistId,
  VoiceProfileSpec,
  WorkshopDependenciesSpec,
  WorldStateFlagSpec,
} from './manifest-loader/schema.ts';

export {
  VALID_MEDIA_ASSET_KINDS,
  VALID_PACING_MODES,
} from './manifest-loader/schema.ts';

export { computeTtsCacheKey } from './manifest-loader/tts-cache-key.ts';

export {
  validateSafeRelativeR2Key,
  validateWorkshopDependenciesAgainstCatalog,
} from './manifest-loader/validate-helpers.ts';

export { validateEpisodeManifest } from './manifest-loader/validate.ts';

export {
  collectManifestLines,
  loadEpisodeManifest,
  resolveUpstreamManifestPath,
} from './manifest-loader/load.ts';
