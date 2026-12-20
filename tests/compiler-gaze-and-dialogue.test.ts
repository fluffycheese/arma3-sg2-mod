import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  DEFAULT_PROTAGONIST_ZONE_BACKDROPS,
  computeCompositeTileId,
  isWidescreenSceneBackdrop,
  resolvePortraitGaze,
  resolveTileFileBase,
} from '../src/compiler/gaze-layout.ts';
import {
  validateEpisodeManifest,
  type EpisodeManifest,
} from '../src/compiler/manifest-loader.ts';
import {
  ROOT_DIR,
  createGuestDetachmentManifest,
} from './helpers/manifest-fixtures.ts';

describe('ADR-0011 inquiry_hub, anti-silent-convergence, gaze-layout & Dual-Pane IDD 5200 contracts', () => {
  it('enforces inquiry_hub >= 2 choices, ADR-0011 player_lanes anti-silent-convergence, backdropId & pacingMode', () => {
    const manifest = createGuestDetachmentManifest();
    manifest.assetLock = {
      backdrop_portrait_sgc_armory_a: {
        sha256: 'a'.repeat(64),
        kind: 'backdrop',
        r2Key: 'backdrops/portrait/sgc_armory_a.png',
        mimeType: 'image/png',
      },
    };
    manifest.dialogueGraph.nodes.ep07_seal_bottleneck.backdropId = 'backdrop_portrait_sgc_armory_a';
    manifest.dialogueGraph.nodes.ep07_seal_bottleneck.backdropFlip = true;
    manifest.dialogueGraph.nodes.ep07_seal_bottleneck.lines[0].pacingMode = 'high_octane';
    assert.deepEqual(validateEpisodeManifest(manifest), []);

    // Reject single-choice inquiry_hub
    const badHub = createGuestDetachmentManifest();
    badHub.dialogueGraph.nodes.ep07_seal_bottleneck.kind = 'inquiry_hub';
    badHub.dialogueGraph.nodes.ep07_seal_bottleneck.choices = [
      badHub.dialogueGraph.nodes.ep07_seal_bottleneck.choices[0],
    ];
    assert.ok(validateEpisodeManifest(badHub).some((e) => e.includes('inquiry_hub')));

    // Reject silent-convergence player_lanes (all 3 lanes point to identical nextNodeId with empty setFlags)
    const silentLanes = createGuestDetachmentManifest();
    silentLanes.dialogueGraph.nodes.ep07_seal_bottleneck.kind = 'player_lanes';
    silentLanes.dialogueGraph.nodes.ep07_seal_bottleneck.choices = [
      { id: 'c_s', label: 'Sardonic', lane: 'sardonic', nextNodeId: 'ep07_confront_hathor' },
      { id: 'c_d', label: 'Diplomatic', lane: 'diplomatic', nextNodeId: 'ep07_confront_hathor' },
      { id: 'c_p', label: 'Pragmatic', lane: 'pragmatic', nextNodeId: 'ep07_confront_hathor' },
    ];
    assert.ok(validateEpisodeManifest(silentLanes).some((e) => e.includes('silently converge')));

    // Accept player_lanes with distinct setFlags mutations
    silentLanes.dialogueGraph.nodes.ep07_seal_bottleneck.choices[0].setFlags = {
      flag_ep7_gate_bypass: true,
    };
    silentLanes.dialogueGraph.nodes.ep07_seal_bottleneck.choices[1].setFlags = {
      flag_ep7_gate_bypass: false,
    };
    assert.deepEqual(validateEpisodeManifest(silentLanes), []);

    // Reject undeclared backdropId when assetLock is present and invalid pacingMode
    const badMedia = createGuestDetachmentManifest();
    badMedia.assetLock = {};
    badMedia.dialogueGraph.nodes.ep07_seal_bottleneck.backdropId = 'backdrop_missing';
    badMedia.dialogueGraph.nodes.ep07_seal_bottleneck.lines[0].pacingMode =
      'hyper_speed' as EpisodeManifest['dialogueGraph']['nodes']['ep07_seal_bottleneck']['lines'][0]['pacingMode'];
    const mediaErrs = validateEpisodeManifest(badMedia);
    assert.ok(mediaErrs.some((e) => e.includes('backdrop_missing')));
    assert.ok(mediaErrs.some((e) => e.includes('pacingMode')));
  });

  it('resolves gaze slotting, composite tile IDs, and widescreen scene plates deterministically', () => {
    assert.equal(resolvePortraitGaze('portrait_hammond'), 'right');
    assert.equal(resolvePortraitGaze('portrait_boone'), 'right');
    assert.equal(resolvePortraitGaze('portrait_hale'), 'right');
    assert.equal(resolvePortraitGaze('portrait_fraiser'), 'right');
    assert.equal(resolvePortraitGaze('portrait_mercer'), 'left');
    assert.equal(resolvePortraitGaze('portrait_sterling'), 'left');
    assert.equal(resolvePortraitGaze('portrait_talia'), 'left');
    assert.equal(resolvePortraitGaze('portrait_boone_onbase'), 'right');
    assert.equal(resolvePortraitGaze('portrait_hammond_onbase'), 'right');
    assert.equal(resolvePortraitGaze('portrait_hale_onbase'), 'right');
    assert.equal(resolvePortraitGaze('portrait_fraiser_onbase'), 'right');
    assert.equal(resolvePortraitGaze('portrait_mercer_onbase'), 'left');
    assert.equal(resolvePortraitGaze('portrait_sterling_onbase'), 'left');
    assert.equal(resolvePortraitGaze('portrait_talia_onbase'), 'left');
    assert.equal(resolvePortraitGaze('portrait_mercer_right'), 'right');
    assert.equal(resolvePortraitGaze('portrait_boone_left'), 'left');
    assert.equal(resolvePortraitGaze('portrait_guest_right'), 'right');
    assert.equal(resolvePortraitGaze('portrait_abydos_greeter_right'), 'right');
    assert.equal(resolvePortraitGaze('portrait_unknown'), 'left');

    assert.equal(isWidescreenSceneBackdrop('backdrop_scene_sgc_observation_finale'), true);
    assert.equal(isWidescreenSceneBackdrop('backdrop_wide_abydos'), true);
    assert.equal(isWidescreenSceneBackdrop('backdrop_portrait_sgc_armory_a'), false);
    assert.equal(isWidescreenSceneBackdrop(undefined), false);

    assert.equal(computeCompositeTileId('portrait_mercer'), 'portrait_mercer');
    assert.equal(
      computeCompositeTileId('portrait_mercer', 'backdrop_scene_sgc_observation_finale'),
      'scene_backdrop_scene_sgc_observation_finale',
    );
    const compNoFlip = computeCompositeTileId('portrait_mercer', 'backdrop_portrait_sgc_armory_a', false);
    const compFlip = computeCompositeTileId('portrait_mercer', 'backdrop_portrait_sgc_armory_a', true);
    assert.match(compNoFlip, /^comp_[a-f0-9]{12}$/);
    assert.match(compFlip, /^comp_[a-f0-9]{12}$/);
    assert.notEqual(compNoFlip, compFlip);
    assert.equal(
      resolveTileFileBase('portrait_mercer', 'backdrop_portrait_sgc_armory_a', true),
      compFlip,
    );
    assert.equal(DEFAULT_PROTAGONIST_ZONE_BACKDROPS.zone_sgc_armory.backdropFlip, true);
    assert.equal(DEFAULT_PROTAGONIST_ZONE_BACKDROPS.zone_sgc_controlroom.backdropFlip, false);
    assert.deepEqual(DEFAULT_PROTAGONIST_ZONE_BACKDROPS.zone_sgc_commissary, {
      backdropId: 'backdrop_portrait_sgc_commissary_b',
      backdropFlip: false,
    });
    assert.deepEqual(DEFAULT_PROTAGONIST_ZONE_BACKDROPS.zone_sgc_gateroom, {
      backdropId: 'backdrop_portrait_sgc_gateroom_right',
      backdropFlip: false,
    });
    assert.deepEqual(DEFAULT_PROTAGONIST_ZONE_BACKDROPS.zone_abydos_dunes, {
      backdropId: 'backdrop_portrait_abydos_dunes_right',
      backdropFlip: false,
    });
    assert.deepEqual(DEFAULT_PROTAGONIST_ZONE_BACKDROPS.zone_abydos_minecamp, {
      backdropId: 'backdrop_portrait_abydos_minecamp',
      backdropFlip: true,
    });
    assert.deepEqual(DEFAULT_PROTAGONIST_ZONE_BACKDROPS.zone_abydos_nagada, {
      backdropId: 'backdrop_portrait_abydos_nagada_b',
      backdropFlip: false,
    });
    assert.deepEqual(DEFAULT_PROTAGONIST_ZONE_BACKDROPS.zone_abydos_forward_camp, {
      backdropId: 'backdrop_portrait_abydos_dunes_right',
      backdropFlip: false,
    });
    assert.deepEqual(DEFAULT_PROTAGONIST_ZONE_BACKDROPS.zone_abydos_quarry, {
      backdropId: 'backdrop_portrait_abydos_quarry_b',
      backdropFlip: false,
    });
  });

  it('implements Dual-Pane IDD 5200 controls, playSoundUI/stopSound, and prologue_cold_open finale', () => {
    const hpp = fs.readFileSync(path.join(ROOT_DIR, 'src/runtime/ui/portrait_dialogue.hpp'), 'utf8');
    for (const token of [
      '5201',
      '5205',
      '5206',
      '5207',
      '5208',
      'ScenePlateWide',
      'LeftPaneDimmer',
      'RightPaneDimmer',
      'enableSimulation = 0;',
      'onLoad',
      'onUnload',
    ]) {
      assert.ok(hpp.includes(token), `portrait_dialogue.hpp missing ${token}`);
    }
    assert.equal(hpp.includes('enableSimulation = 1;'), false);

    const recapHpp = fs.readFileSync(path.join(ROOT_DIR, 'src/runtime/ui/recap_selector.hpp'), 'utf8');
    for (const token of ['enableSimulation = 0;', 'onLoad', 'onUnload']) {
      assert.ok(recapHpp.includes(token), `recap_selector.hpp missing ${token}`);
    }
    assert.equal(recapHpp.includes('enableSimulation = 1;'), false);

    const dialogueSqf = fs.readFileSync(
      path.join(ROOT_DIR, 'src/runtime/functions/fn_portraitDialogue.sqf'),
      'utf8',
    );
    for (const token of [
      'playSoundUI [_lineId]',
      'stopSound',
      'SG2_fnc_renderDialogueLine',
      'SG2_fnc_advanceDialogueLine',
      'SG2_fnc_setDialogueCeasefire',
      'isDamageAllowed',
      'SG2_fnc_onPortraitDialogueLoad',
      'SG2_fnc_onPortraitDialogueUnload',
      'SG2_fnc_onPortraitDialogueKeyDown',
      'SG2_fnc_onPortraitDialogueEachFrame',
      'diag_tickTime',
      'sg2_ready_for_observation_finale',
      'SG2_fnc_onObservationFinale',
      '[] call SG2_fnc_onObservationFinale;',
      'SG2_EP_PORTRAIT_GAZE',
      'SG2_EP_DEFAULT_LISTENER_TILES',
      'sg2_visited_hubs',
      'sg2_visited_choices',
      'sg2_auto_advance_mode',
      '"choice0"',
      '"[Space] Skip"',
      '_isMultiChoiceKind',
      '"inquiry_hub"',
      '"player_lanes"',
      '"specialist_bottleneck"',
      'portraits\\%1.jpg',
    ]) {
      assert.ok(dialogueSqf.includes(token), `fn_portraitDialogue.sqf missing ${token}`);
    }
    assert.equal(dialogueSqf.includes('playSoundUI _lineId'), false);
    assert.equal(dialogueSqf.includes('[Continue] Observation Window Cold Open'), false);
    assert.equal(dialogueSqf.includes('sleep (_dur'), false);

    const gateSqf = fs.readFileSync(
      path.join(ROOT_DIR, 'src/runtime/functions/fn_gateTransit.sqf'),
      'utf8',
    );
    for (const token of [
      'SG2_fnc_onObservationFinale',
      'sg2_ready_for_observation_finale',
      'EachFrame',
      'ctrlSetPosition',
      'ctrlCommit 1.65',
      'WHITE OUT',
      'WHITE IN',
      '0.5065',
      '0.3756',
      'SG2_EP_WORLD_STATE_FLAGS',
      'commitsSeasonDossier',
      'BIS_fnc_playVideo',
      'video\\intro_s01_sterling.ogv',
      '"END1" call BIS_fnc_endMission',
    ]) {
      assert.ok(gateSqf.includes(token), `fn_gateTransit.sqf missing ${token}`);
    }
  });
});
