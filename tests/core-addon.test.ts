import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { buildCoreAddon } from '../src/compiler/build-core-addon.ts';
import { buildSg2WordmarkSvg } from '../src/compiler/core-addon/logo-svg.ts';
import {
  encodeRgbaToPaa,
  lzo1xCompress,
  lzo1xDecompress,
  renderOfflineSplashRgba,
  renderSg2BannerLogoRgba,
  renderSg2SmallIconRgba,
  validatePaaBuffer,
} from '../src/compiler/paa-encoder.ts';
import { packPbo, unpackPbo } from '../src/compiler/pbo-packer.ts';
import { validateSqfBracketBalance } from '../src/compiler/sqf-codegen.ts';

describe('@SG2_Core PAA Encoder, PBO Packer & Main Menu Addon Build', () => {
  it('round-trips LZO1X compression on repetitive, short, and high-entropy buffers', () => {
    const repetitive = Buffer.from('STARGATE_SG2_CHEVRON_07_LOCKED_'.repeat(1200), 'utf8');
    const compRep = lzo1xCompress(repetitive);
    assert.ok(compRep.length < repetitive.length * 0.15, 'Expected strong LZO1X ratio on repetitive data');
    assert.deepEqual(lzo1xDecompress(compRep, repetitive.length), repetitive);

    const shortBuf = Buffer.from([0x41, 0x42]);
    assert.deepEqual(lzo1xDecompress(lzo1xCompress(shortBuf), shortBuf.length), shortBuf);

    const mixed = Buffer.alloc(18000);
    for (let i = 0; i < mixed.length; i += 1) {
      mixed[i] = i % 19 === 0 ? 0xff : (i * 73 + (i >> 3)) & 0xff;
    }
    assert.deepEqual(lzo1xDecompress(lzo1xCompress(mixed), mixed.length), mixed);
  });

  it('encodes valid DXT1 (0xFF01) and DXT5 (0xFF05) PAA textures with LZO-compressed mips', () => {
    const splashRgba = renderOfflineSplashRgba(256, 128);
    const dxt1Paa = encodeRgbaToPaa(splashRgba, 256, 128, 'dxt1');
    const dxt1Check = validatePaaBuffer(dxt1Paa);
    assert.equal(dxt1Check.valid, true, dxt1Check.errors.join('; '));
    assert.equal(dxt1Check.format, 'dxt1');
    assert.equal(dxt1Check.width, 256);
    assert.equal(dxt1Check.height, 128);
    assert.ok((dxt1Check.mipCount ?? 0) >= 5);

    const logoRgba = renderSg2BannerLogoRgba(512, 128, false);
    const dxt5Paa = encodeRgbaToPaa(logoRgba, 512, 128, 'dxt5');
    const dxt5Check = validatePaaBuffer(dxt5Paa);
    assert.equal(dxt5Check.valid, true, dxt5Check.errors.join('; '));
    assert.equal(dxt5Check.format, 'dxt5');
    assert.equal(dxt5Check.width, 512);
    assert.equal(dxt5Check.height, 128);

    const smallIcon = encodeRgbaToPaa(renderSg2SmallIconRgba(64), 64, 64, 'dxt5');
    assert.equal(validatePaaBuffer(smallIcon).valid, true);
  });

  it('packs deterministic PBO archives with backslash normalization and SHA-1 verification', () => {
    const packed = packPbo({
      prefix: 'sg2_test_addon',
      files: [
        { relativePath: 'scripts/fn_hello.sqf', content: 'hint "Chevron 7 locked";' },
        { relativePath: 'config.cpp', content: 'class CfgPatches { class sg2_test {}; };' },
      ],
    });

    const unpacked = unpackPbo(packed);
    assert.equal(unpacked.prefix, 'sg2_test_addon');
    assert.equal(unpacked.properties.product, 'Arma 3');
    assert.ok(unpacked.files.has('config.cpp'));
    assert.ok(unpacked.files.has('scripts\\fn_hello.sqf'));
    assert.equal(
      unpacked.files.get('scripts\\fn_hello.sqf')?.toString('utf8'),
      'hint "Chevron 7 locked";',
    );

    const tampered = Buffer.from(packed);
    tampered[tampered.length - 5] ^= 0xff;
    assert.throws(() => unpackPbo(tampered), /SHA-1 checksum verification failed/);
  });

  it('renders a valid vector SVG STARGATE SG-2 wordmark with Point-of-Origin sun glyph', () => {
    const svgNormal = buildSg2WordmarkSvg({ hover: false });
    const svgHover = buildSg2WordmarkSvg({ hover: true });
    assert.ok(svgNormal.includes('<svg') && svgNormal.includes('viewBox="0 0 1024 256"'));
    assert.ok(svgNormal.includes('Earth Point-of-Origin'));
    assert.ok(!svgNormal.includes('\u2014') && !svgHover.includes('\u2014'));
    assert.notEqual(svgNormal, svgHover);
  });

  it('builds @SG2_Core offline with Khnum splash, Stargate video loop, SGA cutscene redirects, and Option B modal', async () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'sg2-core-test-'));
    try {
      // Minimal docs/mod-catalog.json in temp root so buildCoreAddon can run completely isolated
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

      assert.ok(summary.pbosBuilt.includes('addons/sg2_main_menu.pbo'));
      assert.ok(summary.pbosBuilt.includes('addons/sg2_missions_ep00.pbo'));
      assert.ok(fs.existsSync(path.join(summary.modBuildDir, 'mod.cpp')));
      assert.ok(fs.existsSync(path.join(summary.modBuildDir, 'logo.paa')));
      assert.ok(fs.existsSync(path.join(summary.modBuildDir, 'logoOver.paa')));
      assert.ok(fs.existsSync(path.join(summary.modBuildDir, 'logo_small.paa')));

      const mainMenuUnpacked = unpackPbo(
        fs.readFileSync(path.join(summary.modBuildDir, 'addons', 'sg2_main_menu.pbo')),
      );
      assert.equal(mainMenuUnpacked.prefix, 'sg2_main_menu');

      const configCpp = mainMenuUnpacked.files.get('config.cpp')?.toString('utf8') ?? '';
      const fnLoadSqf =
        mainMenuUnpacked.files.get('scripts\\fn_mainMenuLoad.sqf')?.toString('utf8') ?? '';

      const initIntroSqf =
        mainMenuUnpacked.files.get('scenes\\sg2_menuscene.VR\\initIntro.sqf')?.toString('utf8') ?? '';

      assert.deepEqual(validateSqfBracketBalance(configCpp, 'sg2_main_menu/config.cpp'), []);
      assert.deepEqual(validateSqfBracketBalance(fnLoadSqf, 'sg2_main_menu/fn_mainMenuLoad.sqf'), []);
      assert.deepEqual(validateSqfBracketBalance(initIntroSqf, 'sg2_main_menu/initIntro.sqf'), []);
      assert.ok(!configCpp.includes('\u2014') && !fnLoadSqf.includes('\u2014'));
      assert.ok(!configCpp.includes('execVM'), 'RscDisplayMain onLoad must run synchronously, not execVM');

      for (const requiredToken of [
        '"cba_settings"',
        '"sga_main"',
        '"SGA_SCENES"',
        'class CfgWeapons',
        'A3_Weapons_F',
        'class ItemCore;',
        'class ItemInfo: ItemCore',
        'scope = 1;',
        'pixelW / pixelH',
        'Extended_DisplayLoad_EventHandlers',
        'call compile preprocessFileLineNumbers',
        'splash_khnum_co.paa',
        'menu_stargate_bg_co.paa',
        'SG2_Theme_Opening',
        'SG2_Cue_Sgc_Hub_Ambient',
        'SG2_Cue_Debrief_Resolve',
        'sg2_menuscene.VR',
        '0.31 * safezoneH',
        'class ep01',
        'The Cartouche Quarry',
        'Abydos',
        'comingSoon = 1;',
        'spotlight_ep01_preview_co.paa',
        'class sga_Altis',
        'class sga_Stratis',
        'class sga_VR',
        'SG2_SpotlightCard1',
        'SG2_SpotlightPrev',
        'SG2_MissingModpackModal',
        'idc = 59300;',
      ]) {
        assert.ok(
          configCpp.includes(requiredToken),
          `Expected sg2_main_menu/config.cpp to include ${requiredToken}`,
        );
      }
      const reqMatch = configCpp.match(/requiredAddons\[\]\s*=\s*\{[\s\S]*?\};/);
      assert.ok(reqMatch && !reqMatch[0].includes('FISH_TRYKfix'), 'TRYK should not be required in CfgPatches requiredAddons');

      assert.ok(fnLoadSqf.includes('menu_stargate_pans.ogv'));
      assert.ok(mainMenuUnpacked.files.has('data\\menu_stargate_bg_co.paa'));
      assert.ok(mainMenuUnpacked.files.has('data\\spotlight_ep01_preview_co.paa'));
      assert.ok(mainMenuUnpacked.files.has('video\\menu_stargate_pans.ogv'));
      assert.ok(mainMenuUnpacked.files.has('music\\theme_sg2_opening.ogg'));
      assert.ok(mainMenuUnpacked.files.has('music\\cue_sgc_hub_ambient.ogg'));
      assert.ok(mainMenuUnpacked.files.has('music\\cue_debrief_resolve.ogg'));
      assert.ok(initIntroSqf.includes('playMusic "SG2_Theme_Opening"'));
      assert.ok(initIntroSqf.includes('MusicStop'));
      assert.ok(fnLoadSqf.includes('CfgSG2Episodes'));
      assert.ok(fnLoadSqf.includes('comingSoon'));
      assert.ok(fnLoadSqf.includes('COMING SOON'));
      assert.ok(fnLoadSqf.includes('9 / 16'));
      assert.ok(fnLoadSqf.includes('LOCKED - ADD-ON MODPACK REQUIRED'));
      assert.ok(fnLoadSqf.includes('Workshop ID'));
      assert.ok(fnLoadSqf.includes('playMission ["", _missionDir]'));

      const splashPaa = mainMenuUnpacked.files.get('data\\splash_khnum_co.paa');
      assert.ok(splashPaa && validatePaaBuffer(splashPaa).valid);
      const ep01PreviewPaa = mainMenuUnpacked.files.get('data\\spotlight_ep01_preview_co.paa');
      assert.ok(ep01PreviewPaa && validatePaaBuffer(ep01PreviewPaa).valid);

      const ep00Unpacked = unpackPbo(
        fs.readFileSync(path.join(summary.modBuildDir, 'addons', 'sg2_missions_ep00.pbo')),
      );
      assert.equal(ep00Unpacked.prefix, 'sg2_missions_ep00');
      const ep00Config = ep00Unpacked.files.get('config.cpp')?.toString('utf8') ?? '';
      assert.deepEqual(validateSqfBracketBalance(ep00Config, 'sg2_missions_ep00/config.cpp'), []);
      assert.ok(ep00Config.includes('class ep00'));
      assert.ok(ep00Config.includes('comingSoon = 0;'));
      assert.ok(ep00Config.includes('class stargate_workshop_core'));
      assert.ok(ep00Config.includes('\\sg2_missions_ep00\\scenarios\\ep00.VR'));
      assert.ok(ep00Unpacked.files.has('scenarios\\ep00.VR\\description.ext'));
      assert.ok(ep00Unpacked.files.has('scenarios\\ep00.VR\\portraits\\scene_splash_khnum.jpg'));
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });
});
