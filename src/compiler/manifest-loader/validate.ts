/**
 * Structural Episode Manifest Validator.
 * Compatible with Node.js v26 native TypeScript type-stripping.
 */

import type { DialogueLineSpec, EpisodeManifest, VoiceProfileSpec } from './schema.ts';
import {
  CANONICAL_LANES, EM_DASH, EM_DASH_ENTITY, SHA256_HEX_RE,
  VALID_AUDIO_EFFECTS, VALID_CASTING_TIERS, VALID_MEDIA_ASSET_KINDS,
  VALID_MOD_VERIFICATION_STATUSES, VALID_PACING_MODES,
} from './schema.ts';
import { computeTtsCacheKey } from './tts-cache-key.ts';
import {
  canonicalizeFlagMutations,
  checkLikenessHygiene,
  validateBackdropOverrides,
  validateCatalogModIds,
  validateFlagAssignment,
  validateSafeRelativeR2Key,
} from './validate-helpers.ts';

function validateDialogueLine(
  line: DialogueLineSpec,
  containerCtx: string,
  voiceProfiles: Record<string, VoiceProfileSpec>,
  seenLineIds: Set<string>,
  voiceAudioAssetHashes: ReadonlySet<string>,
  hasAssetLock: boolean,
  backdropAssetKeys: ReadonlySet<string>,
  errors: string[],
): void {
  const lineCtx = `${containerCtx}.lines["${line.id}"]`;
  if (!line.id || line.id.trim().length === 0) {
    errors.push(`${containerCtx}: dialogue line is missing an id`);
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
    hasAssetLock,
    backdropAssetKeys,
    lineCtx,
    errors,
  );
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
    if (node.povUnitId !== undefined) {
      if (typeof node.povUnitId !== 'string' || node.povUnitId.trim().length === 0) {
        errors.push(`${nodeCtx}: povUnitId must be a non-empty string`);
      } else if (!units.has(node.povUnitId)) {
        errors.push(
          `${nodeCtx}: povUnitId "${node.povUnitId}" does not exist in spatialEntities.units`,
        );
      }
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
        validateDialogueLine(
          line,
          nodeCtx,
          voiceProfiles,
          seenLineIds,
          voiceAudioAssetHashes,
          manifest.assetLock !== undefined,
          backdropAssetKeys,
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

  if (manifest.fieldBanter !== undefined) {
    if (!Array.isArray(manifest.fieldBanter)) {
      errors.push('fieldBanter: must be an array of FieldBanterSpec objects');
    } else {
      const allBanterIds = new Set<string>();
      for (const banter of manifest.fieldBanter) {
        if (
          banter &&
          typeof banter === 'object' &&
          !Array.isArray(banter) &&
          typeof banter.id === 'string' &&
          banter.id.trim().length > 0
        ) {
          allBanterIds.add(banter.id);
        }
      }

      const seenBanterIds = new Set<string>();
      for (const [idx, banter] of manifest.fieldBanter.entries()) {
        const banterLabel =
          banter && typeof banter === 'object' && typeof banter.id === 'string' && banter.id.trim().length > 0
            ? banter.id
            : String(idx);
        const banterCtx = `fieldBanter["${banterLabel}"]`;
        if (typeof banter !== 'object' || banter === null || Array.isArray(banter)) {
          errors.push(`${banterCtx}: must be a FieldBanterSpec object`);
          continue;
        }
        if (typeof banter.id !== 'string' || banter.id.trim().length === 0) {
          errors.push(`${banterCtx}: id must be a non-empty string`);
        } else if (seenBanterIds.has(banter.id)) {
          errors.push(`${banterCtx}: duplicate fieldBanter id "${banter.id}"`);
        } else {
          seenBanterIds.add(banter.id);
        }
        if (typeof banter.triggerId !== 'string' || banter.triggerId.trim().length === 0) {
          errors.push(`${banterCtx}: triggerId must be a non-empty string`);
        } else if (!triggers.has(banter.triggerId)) {
          errors.push(
            `${banterCtx}: triggerId "${banter.triggerId}" does not exist in spatialEntities.triggers`,
          );
        }
        if (banter.playOnce !== undefined && typeof banter.playOnce !== 'boolean') {
          errors.push(`${banterCtx}: playOnce must be a boolean`);
        }
        if (
          banter.cooldownSeconds !== undefined &&
          (typeof banter.cooldownSeconds !== 'number' ||
            !Number.isFinite(banter.cooldownSeconds) ||
            banter.cooldownSeconds < 0)
        ) {
          errors.push(`${banterCtx}: cooldownSeconds must be a non-negative finite number`);
        }
        if (banter.requiresConscious !== undefined) {
          if (!Array.isArray(banter.requiresConscious)) {
            errors.push(`${banterCtx}: requiresConscious must be an array of unit IDs`);
          } else {
            for (const unitId of banter.requiresConscious) {
              if (!units.has(unitId)) {
                errors.push(
                  `${banterCtx}: requiresConscious unit "${unitId}" not in spatialEntities.units`,
                );
              }
            }
          }
        }
        if (banter.fallbackBanterId !== undefined) {
          if (typeof banter.fallbackBanterId !== 'string' || banter.fallbackBanterId.trim().length === 0) {
            errors.push(`${banterCtx}: fallbackBanterId must be a non-empty string`);
          } else if (banter.fallbackBanterId === banter.id) {
            errors.push(
              `${banterCtx}: fallbackBanterId "${banter.fallbackBanterId}" cannot reference itself`,
            );
          } else if (!allBanterIds.has(banter.fallbackBanterId)) {
            errors.push(
              `${banterCtx}: fallbackBanterId "${banter.fallbackBanterId}" does not exist in fieldBanter`,
            );
          }
        }
        for (const [flagId, flagValue] of Object.entries(banter.requiresFlags ?? {})) {
          validateFlagAssignment(flags, flagId, flagValue, `${banterCtx}.requiresFlags`, errors);
        }
        for (const [flagId, flagValue] of Object.entries(banter.forbiddenFlags ?? {})) {
          validateFlagAssignment(flags, flagId, flagValue, `${banterCtx}.forbiddenFlags`, errors);
        }
        if (!Array.isArray(banter.lines) || banter.lines.length === 0) {
          errors.push(`${banterCtx}: must contain at least one dialogue line`);
        } else {
          for (const line of banter.lines) {
            validateDialogueLine(
              line,
              banterCtx,
              voiceProfiles,
              seenLineIds,
              voiceAudioAssetHashes,
              manifest.assetLock !== undefined,
              backdropAssetKeys,
              errors,
            );
          }
        }
      }
    }
  }

  const serialized = JSON.stringify(manifest);
  if (serialized.includes(EM_DASH) || serialized.includes(EM_DASH_ENTITY)) {
    errors.push('Hygiene: serialized manifest contains forbidden em-dash character or HTML entity');
  }

  return errors;
}
