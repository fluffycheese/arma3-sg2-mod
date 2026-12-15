import path from 'node:path';
import {
  computeTtsCacheKey,
  type EpisodeManifest,
} from '../../src/compiler/manifest-loader.ts';

export const ROOT_DIR = process.cwd();
export const STORY_REPO_DIR = path.resolve(ROOT_DIR, '../arma3-sg2-story');

export function createGuestDetachmentManifest(): EpisodeManifest {
  const line1Text = 'Sensors show a resonant Naquadah lock behind the Goa\'uld gate seal.';
  const line1Tone = 'Crisp, analytical mission callout.';
  const line2Text = 'Bow before your queen, Tau\'ri.';
  const line2Tone = 'Resonant dual-harmonic Goa\'uld intimidation.';

  return {
    schemaVersion: '1.0.0',
    episodeId: 'ep07',
    title: 'Guest Detachment: The Hathor Pursuit',
    canonAnchor: 'Alternate-POV Guest Detachment side operation following Hathor.',
    destination: 'P3X-447',
    protagonistUnitId: 'sg2_talia',
    modVerificationStatus: 'verified',
    commitTrigger: 'episode_debrief',
    voiceProfiles: {
      vp_talia: {
        id: 'vp_talia',
        characterName: 'Talia',
        unitId: 'sg2_talia',
        role: 'Guest Detachment Lead & Linguist',
        castingTier: 'recurring_guest',
        cultureVoiceId: 'culture_abydos_core',
        ageRange: '28-34',
        gender: 'female',
        timbre: 'clear steady alto',
        accent: 'Abydonian Semitic cadence',
        cadence: 'calm, focused',
        deliveryTraits: ['measured resolve'],
        actorPrompt: 'Late-20s woman with a clear, grounded alto and calm tactical authority.',
        persona: 'Measured Abydonian scout leader.',
        defaultTone: 'Focused, resolute command tone.',
      },
      vp_carter: {
        id: 'vp_carter',
        characterName: 'Captain Samantha "Sam" Carter',
        unitId: 'gd_carter',
        role: 'Astrophysics & Gate Engineering Specialist',
        castingTier: 'recurring_guest',
        actorPrompt: 'Mid-30s Air Force astrophysicist with crisp technical precision.',
        openaiVoice: 'shimmer',
        persona: 'Brisk, enthusiastic theoretical astrophysicist.',
        defaultTone: 'Crisp, energized problem-solving.',
      },
      vp_hathor: {
        id: 'vp_hathor',
        characterName: 'Hathor',
        unitId: 'npc_hathor',
        role: 'Goa\'uld System Lord',
        castingTier: 'one_off_guest',
        actorPrompt: 'Regal, theatrical Goa\'uld monarch with layered symbiote resonance.',
        persona: 'Imperious Goa\'uld ruler.',
        defaultTone: 'Commanding symbiote resonance.',
      },
    },
    spatialEntities: {
      units: ['sg2_talia', 'gd_carter', 'npc_hathor'],
      zones: ['zone_temple_antechamber'],
      triggers: ['trig_temple_debrief'],
    },
    worldStateFlags: {
      flag_ep7_gate_bypass: {
        id: 'flag_ep7_gate_bypass',
        kind: 'world_state_flag',
        valueType: 'boolean',
        allowedValues: [true, false],
        defaultValue: false,
        stagingNamespace: 'missionNamespace',
        commitTarget: 'profileNamespace',
        description: 'Captain Carter bypassed the Goa\'uld gate lock cleanly.',
        downstreamPayoff: 'Preserves stealth entry in Episode 8.',
      },
    },
    recapSelector: {
      episodeId: 'ep07',
      title: 'Guest Detachment: The Hathor Pursuit',
      summary: 'Configure Guest Detachment choices.',
      questions: [],
    },
    dialogueGraph: {
      entryNodeId: 'ep07_seal_bottleneck',
      nodes: {
        ep07_seal_bottleneck: {
          id: 'ep07_seal_bottleneck',
          sceneId: 'scene_1_seal',
          zoneId: 'zone_temple_antechamber',
          kind: 'specialist_bottleneck',
          speaker: 'vp_carter',
          portraitId: 'portrait_talia',
          lines: [
            {
              id: 'ep07_l001',
              voiceProfile: 'vp_carter',
              speakerName: 'Capt. Sam Carter',
              text: line1Text,
              toneInstruction: line1Tone,
              audioEffect: 'none',
              ttsCacheKey: computeTtsCacheKey('vp_carter', line1Text, line1Tone, 'none'),
            },
          ],
          choices: [
            {
              id: 'ep07_c_carter_bypass',
              label: '[Specialist Interjection: Capt. Sam Carter] Bypass the Naquadah seal',
              specialist: 'carter',
              requiresConsciousNearby: ['gd_carter'],
              attachSquadmates: ['gd_carter'],
              setFlags: { flag_ep7_gate_bypass: true },
              nextNodeId: 'ep07_confront_hathor',
            },
            {
              id: 'ep07_c_breach_fallback',
              label: '[Brute-Force Fallback] Breach the seal with shaped C4',
              fallback: true,
              setFlags: { flag_ep7_gate_bypass: false },
              nextNodeId: 'ep07_confront_hathor',
            },
          ],
        },
        ep07_confront_hathor: {
          id: 'ep07_confront_hathor',
          sceneId: 'scene_2_sanctum',
          zoneId: 'zone_temple_antechamber',
          triggerId: 'trig_temple_debrief',
          kind: 'terminal',
          speaker: 'vp_hathor',
          portraitId: 'portrait_talia',
          isTerminal: true,
          commitsSeasonDossier: true,
          lines: [
            {
              id: 'ep07_l002',
              voiceProfile: 'vp_hathor',
              speakerName: 'Hathor',
              text: line2Text,
              toneInstruction: line2Tone,
              audioEffect: 'goauld_symbiote',
              ttsCacheKey: computeTtsCacheKey(
                'vp_hathor',
                line2Text,
                line2Tone,
                'goauld_symbiote',
              ),
            },
          ],
          choices: [],
        },
      },
    },
  };
}

export function createTestManifest(overrides?: Partial<EpisodeManifest>): EpisodeManifest {
  const line1Text = 'Command wants our diagnostic readout before dialing.';
  const line1Tone = 'Steady, analytical callout.';
  const line2Text = 'Stand down and open the gate seal.';
  const line2Tone = 'Resonant Goa\'uld command.';

  return {
    schemaVersion: '1.0.0',
    episodeId: 'ep08',
    title: 'Vault & Voice Integration Fixture',
    canonAnchor: 'Synthetic test fixture for Media Asset Vault and Ogg Vorbis voice pipeline.',
    destination: 'P3X-888',
    protagonistUnitId: 'sg2_mercer',
    modVerificationStatus: 'core_only',
    commitTrigger: 'episode_debrief',
    voiceProfiles: {
      vp_mercer: {
        id: 'vp_mercer',
        characterName: 'Major Callum Mercer',
        unitId: 'sg2_mercer',
        role: 'SG-2 Team Leader',
        castingTier: 'regular',
        actorPrompt: 'Late-30s tactical officer with calm, dry command delivery.',
        openaiVoice: 'onyx',
        persona: 'Measured SG-2 commander.',
        defaultTone: 'Crisp tactical cadence.',
      },
      vp_goauld: {
        id: 'vp_goauld',
        characterName: 'Apophis Guard',
        unitId: 'npc_guard',
        role: 'System Lord Envoy',
        castingTier: 'one_off_guest',
        actorPrompt: 'Imperious off-world herald with resonant bass cadence.',
        openaiVoice: 'echo',
        persona: 'Hostile Jaffa/Goa\'uld envoy.',
        defaultTone: 'Commanding intimidation.',
      },
    },
    spatialEntities: {
      units: ['sg2_mercer', 'npc_guard'],
      zones: ['zone_test_gate'],
      triggers: ['trig_test_debrief'],
    },
    worldStateFlags: {},
    recapSelector: {
      episodeId: 'ep08',
      title: 'Vault & Voice Test',
      summary: 'No-op recap.',
      questions: [],
    },
    dialogueGraph: {
      entryNodeId: 'ep08_entry',
      nodes: {
        ep08_entry: {
          id: 'ep08_entry',
          sceneId: 'scene_1',
          zoneId: 'zone_test_gate',
          kind: 'narrative',
          speaker: 'vp_mercer',
          portraitId: 'portrait_mercer',
          lines: [
            {
              id: 'ep08_l001',
              voiceProfile: 'vp_mercer',
              speakerName: 'Maj. Mercer',
              text: line1Text,
              toneInstruction: line1Tone,
              audioEffect: 'none',
              ttsCacheKey: computeTtsCacheKey('vp_mercer', line1Text, line1Tone, 'none'),
            },
          ],
          choices: [
            {
              id: 'ep08_c_next',
              label: 'Proceed',
              nextNodeId: 'ep08_terminal',
            },
          ],
        },
        ep08_terminal: {
          id: 'ep08_terminal',
          sceneId: 'scene_2',
          zoneId: 'zone_test_gate',
          triggerId: 'trig_test_debrief',
          kind: 'terminal',
          speaker: 'vp_goauld',
          portraitId: 'portrait_sterling',
          isTerminal: true,
          commitsSeasonDossier: true,
          lines: [
            {
              id: 'ep08_l002',
              voiceProfile: 'vp_goauld',
              speakerName: 'Herald',
              text: line2Text,
              toneInstruction: line2Tone,
              audioEffect: 'goauld_symbiote',
              ttsCacheKey: computeTtsCacheKey(
                'vp_goauld',
                line2Text,
                line2Tone,
                'goauld_symbiote',
              ),
            },
          ],
          choices: [],
        },
      },
    },
    ...overrides,
  };
}
