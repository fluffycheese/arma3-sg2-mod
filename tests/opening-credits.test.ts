import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { buildCoreAddon } from '../src/compiler/build-core-addon.ts';
import { loadEpisodeManifest, type EpisodeManifest } from '../src/compiler/manifest-loader.ts';
import {
  buildEpisodeOpeningCreditsPlan,
  loadModCatalogForCredits,
  type CreditCatalogModEntry,
} from '../src/compiler/opening-credits.ts';
import {
  buildCreditCardSvg,
  renderCreditCardPaa,
} from '../src/compiler/opening-credits-render.ts';
import { validatePaaBuffer } from '../src/compiler/paa-encoder.ts';
import { unpackPbo } from '../src/compiler/pbo-packer.ts';
import { validateSqfBracketBalance } from '../src/compiler/sqf-codegen.ts';

function makeSyntheticManifest(
  epId: string,
  title: string,
  guests: string[],
  episodeAddons: string[],
): EpisodeManifest {
  const base = loadEpisodeManifest('ep00');
  const voiceProfiles: EpisodeManifest['voiceProfiles'] = {};
  guests.forEach((name, idx) => {
    voiceProfiles[`vp_guest_${idx}`] = {
      id: `vp_guest_${idx}`,
      characterName: name,
      unitId: `npc_guest_${idx}`,
      role: 'Guest',
      castingTier: idx === 0 ? 'recurring_guest' : 'one_off_guest',
      persona: 'Test persona',
      defaultTone: 'Test tone',
    };
  });
  return {
    ...base,
    episodeId: epId,
    title,
    workshopDependencies: {
      seasonCore: ['cba_a3', 'stargate_workshop_core'],
      episodeAddon: episodeAddons,
    },
    voiceProfiles,
  };
}

describe('Dynamic Per-Episode 1997 TV Opening Credits (B-008)', () => {
  it('plans ep00 with Sterling variant, verified-only Season Core mods, blank guest windows, and non-doubled Prologue subtitle', () => {
    const ep00 = loadEpisodeManifest('ep00');
    const catalogMods = loadModCatalogForCredits();
    const plan = buildEpisodeOpeningCreditsPlan(ep00, catalogMods);

    assert.equal(plan.videoVariant, 'sterling');
    assert.equal(plan.videoPath, '\\sg2_main_menu\\video\\intro_s01_sterling.ogv');
    assert.equal(plan.fallbackVideoPath, 'video\\intro_s01_sterling.ogv');
    assert.equal(plan.durationSec, 60.024);
    assert.equal(plan.titleMain, 'STARGATE SG-2');
    assert.equal(plan.titleSub, 'Prologue: The Second Chance');

    const castCues = plan.cues.filter((c) => c.cardId.startsWith('shared_cast_'));
    assert.equal(castCues.length, 6);
    assert.equal(castCues[3].lines[0], 'Dr. Julian "Jules" Sterling');

    const coreModCues = plan.cues.filter((c) => c.cardId.startsWith('shared_core_mod_'));
    const allCreditedCore = coreModCues.flatMap((c) => c.lines);
    assert.ok(allCreditedCore.includes('SG-2 Core Runtime'));
    const expectedVerified = catalogMods
      .filter((m) => m.modpackTier === 'season_core' && m.status === 'verified')
      .map((m) => m.title);
    for (const title of expectedVerified) {
      assert.ok(allCreditedCore.includes(title), `Expected verified core mod "${title}" to be credited`);
    }
    const scoutedOnly = catalogMods
      .filter((m) => m.modpackTier === 'season_core' && m.status === 'scouted')
      .map((m) => m.title);
    for (const title of scoutedOnly) {
      assert.equal(allCreditedCore.includes(title), false, `Expected scouted core mod "${title}" NOT to be credited`);
    }

    // ep00 has 0 guests and 0 Episode Add-On mods
    assert.equal(plan.cues.filter((c) => c.role === 'Guest Starring').length, 0);
    assert.equal(plan.cues.filter((c) => c.role === 'Guest Modpack').length, 0);

    const titleCue = plan.cues.find((c) => c.slotKind === 'title');
    assert.ok(titleCue);
    assert.equal(titleCue.startSec, 55.85);
    assert.equal(titleCue.endSec, 59.5);
  });

  it('plans ep01 with guest cast, bust-margin Guest Modpack clearing before 43.15s, and Episode 1 subtitle', () => {
    const mockCatalog: CreditCatalogModEntry[] = [
      { id: 'cba_a3', title: 'CBA_A3', modpackTier: 'season_core', status: 'verified' },
      { id: 'ep01_terrain_abydos_great_dunes', title: 'Great Dunes (Abydos Terrain)', modpackTier: 'episode_addon', status: 'verified' },
      { id: 'ep01_abydonian_civilians', title: 'Abydonian Desert Robes & Civilians', modpackTier: 'episode_addon', status: 'scouted' },
      { id: 'ep01_abydos_ruins_props', title: 'Abydos Ruins & Quarry Props', modpackTier: 'episode_addon', status: 'scouted' },
    ];
    const ep01 = makeSyntheticManifest(
      'ep01',
      'The Cartouche Quarry',
      ['Talia of Abydos', 'Elder Kasuf', "First Prime Bak'en"],
      ['ep01_terrain_abydos_great_dunes', 'ep01_abydonian_civilians', 'ep01_abydos_ruins_props'],
    );
    const plan = buildEpisodeOpeningCreditsPlan(ep01, mockCatalog);

    assert.equal(plan.videoVariant, 'sterling');
    assert.equal(plan.titleSub, 'Episode 1: The Cartouche Quarry');

    const guestCues = plan.cues.filter((c) => c.role === 'Guest Starring');
    assert.equal(guestCues.length, 3);
    assert.ok(guestCues[0].startSec >= 29.65);
    assert.ok(guestCues[guestCues.length - 1].endSec <= 36.1);

    const addonCues = plan.cues.filter((c) => c.role === 'Guest Modpack');
    assert.equal(addonCues.length, 2);
    assert.ok(addonCues.every((c) => c.slotKind === 'bust_margin'));
    assert.ok(addonCues[addonCues.length - 1].endSec <= 42.95);
    assert.deepEqual(addonCues.flatMap((c) => c.lines), [
      'Great Dunes (Abydos Terrain)',
      'Abydonian Desert Robes & Civilians',
      'Abydos Ruins & Quarry Props',
    ]);
  });

  it('switches ep02+ to Talia video variant and Slot 4 cast card', () => {
    const ep02 = makeSyntheticManifest('ep02', 'The Timber Mine', ['Foreman Kael'], []);
    const plan = buildEpisodeOpeningCreditsPlan(ep02, []);
    assert.equal(plan.videoVariant, 'talia');
    assert.equal(plan.videoPath, '\\sg2_main_menu\\video\\intro_s01_talia.ogv');
    assert.equal(plan.titleSub, 'Episode 2: The Timber Mine');
    const slot4 = plan.cues.find((c) => c.cardId === 'shared_cast_talia');
    assert.ok(slot4);
    assert.equal(slot4.lines[0], 'Talia of Abydos');
  });

  it('generates portal-styled Cinzel SVG markup and valid transparent DXT5 .paa cards', () => {
    const ep01 = makeSyntheticManifest(
      'ep01',
      'The Cartouche Quarry',
      ['Talia of Abydos'],
      ['ep01_abydonian_civilians'],
    );
    const catalogMods = loadModCatalogForCredits();
    const plan = buildEpisodeOpeningCreditsPlan(ep01, catalogMods);

    for (const cue of plan.cues) {
      const svg = buildCreditCardSvg(cue, { useCinzel: true });
      assert.ok(svg.includes('Cinzel'), `${cue.cardId} SVG must reference Cinzel`);
      assert.ok(svg.includes('#e5c88f'), `${cue.cardId} SVG must use gold #e5c88f`);
      assert.ok(svg.includes('#f8fafc'), `${cue.cardId} SVG must use bone-white #f8fafc`);
      assert.ok(svg.includes('letter-spacing='), `${cue.cardId} SVG must apply letter-spacing`);
      assert.equal(svg.includes('\u2014'), false, `${cue.cardId} SVG must contain zero em-dashes`);
    }

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sg2-credits-paa-test-'));
    try {
      const titleCue = plan.cues.find((c) => c.slotKind === 'title')!;
      const bustCue = plan.cues.find((c) => c.slotKind === 'bust_margin')!;
      const titlePaa = renderCreditCardPaa(titleCue, {
        vaultDir: path.join(process.cwd(), '.sg2-vault'),
        cacheDir: tmpDir,
      });
      const bustPaa = renderCreditCardPaa(bustCue, {
        vaultDir: path.join(process.cwd(), '.sg2-vault'),
        cacheDir: tmpDir,
      });

      const titleCheck = validatePaaBuffer(titlePaa);
      assert.equal(titleCheck.valid, true, titleCheck.errors.join('; '));
      assert.equal(titleCheck.format, 'dxt5');
      assert.equal(titleCheck.width, 1024);
      assert.equal(titleCheck.height, 256);

      const bustCheck = validatePaaBuffer(bustPaa);
      assert.equal(bustCheck.valid, true, bustCheck.errors.join('; '));
      assert.equal(bustCheck.format, 'dxt5');
      assert.equal(bustCheck.width, 512);
      assert.equal(bustCheck.height, 256);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('packs shared intro video & shared credit cards once in sg2_main_menu.pbo and keeps sg2_missions_ep00.pbo lean', async () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'sg2-credits-core-test-'));
    try {
      fs.mkdirSync(path.join(tmpRoot, 'docs'), { recursive: true });
      fs.copyFileSync(
        path.join(process.cwd(), 'docs', 'mod-catalog.json'),
        path.join(tmpRoot, 'docs', 'mod-catalog.json'),
      );

      const summary = await buildCoreAddon({
        rootDir: tmpRoot,
        storyRepoDir: path.join(process.cwd(), '..', 'arma3-sg2-story'),
        vaultDir: path.join(tmpRoot, '.empty-vault'),
        episodeIds: ['ep00'],
        syncArmaMod: false,
      });

      const mainMenu = unpackPbo(
        fs.readFileSync(path.join(summary.modBuildDir, 'addons', 'sg2_main_menu.pbo')),
      );
      assert.ok(mainMenu.files.has('video\\intro_s01_sterling.ogv'));
      assert.ok(mainMenu.files.has('credits\\shared_cast_mercer.paa'));
      assert.ok(mainMenu.files.has('credits\\shared_cast_sterling.paa'));
      assert.ok(mainMenu.files.has('credits\\shared_core_mod_0.paa'));

      const ep00Pbo = unpackPbo(
        fs.readFileSync(path.join(summary.modBuildDir, 'addons', 'sg2_missions_ep00.pbo')),
      );
      assert.ok(ep00Pbo.files.has('scenarios\\ep00.VR\\credits\\ep00_title.paa'));
      assert.equal(ep00Pbo.files.has('scenarios\\ep00.VR\\credits\\shared_cast_mercer.paa'), false);
      assert.equal(ep00Pbo.files.has('scenarios\\ep00.VR\\video\\intro_s01_sterling.ogv'), false);

      const builtEp00PboPath = path.join(process.cwd(), 'build', 'mod', '@SG2_Core', 'addons', 'sg2_missions_ep00.pbo');
      if (fs.existsSync(builtEp00PboPath)) {
        const builtEp00 = unpackPbo(fs.readFileSync(builtEp00PboPath));
        assert.ok(builtEp00.files.has('scenarios\\ep00.VR\\ui\\opening_credits.hpp'));
        assert.ok(builtEp00.files.has('scenarios\\ep00.VR\\functions\\fn_openingCredits.sqf'));
        assert.ok(builtEp00.files.has('scenarios\\ep00.VR\\credits\\ep00_title.paa'));
        assert.equal(builtEp00.files.has('scenarios\\ep00.VR\\credits\\shared_cast_mercer.paa'), false);
        assert.equal(builtEp00.files.has('scenarios\\ep00.VR\\video\\intro_s01_sterling.ogv'), false);
      }
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it('validates runtime opening_credits.hpp, fn_openingCredits.sqf, fn_sgcHub.sqf, and fn_gateTransit.sqf', () => {
    for (const relPath of [
      'src/runtime/ui/opening_credits.hpp',
      'src/runtime/functions/fn_openingCredits.sqf',
      'src/runtime/functions/fn_sgcHub.sqf',
      'src/runtime/functions/fn_gateTransit.sqf',
    ]) {
      const content = fs.readFileSync(path.join(process.cwd(), relPath), 'utf8');
      assert.deepEqual(validateSqfBracketBalance(content, relPath), []);
      assert.equal(content.includes('\u2014'), false);
    }

    const hpp = fs.readFileSync('src/runtime/ui/opening_credits.hpp', 'utf8');
    assert.ok(hpp.includes('idd = 5400;'));
    assert.ok(hpp.includes('idc = 5410;'));
    assert.ok(hpp.includes('idc = 5403;'));
    assert.ok(hpp.includes('idc = 5404;'));
    assert.ok(hpp.includes('idc = 5405;'));

    const sqf = fs.readFileSync('src/runtime/functions/fn_openingCredits.sqf', 'utf8');
    assert.ok(sqf.includes('SG2_OC_autoPlayMode'));
    assert.ok(sqf.includes('sg2_seen_opening_credits'));
    assert.ok(sqf.includes('VideoStopped'));
    assert.ok(sqf.includes('SPACE / ESC TO SKIP') || hpp.includes('SPACE / ESC TO SKIP'));

    const sgcHubSqf = fs.readFileSync('src/runtime/functions/fn_sgcHub.sqf', 'utf8');
    assert.ok(sgcHubSqf.includes('sg2_opening_credits_active'));

    const gateSqf = fs.readFileSync('src/runtime/functions/fn_gateTransit.sqf', 'utf8');
    assert.ok(gateSqf.includes('\\sg2_main_menu\\video\\intro_s01_sterling.ogv'));
  });
});
