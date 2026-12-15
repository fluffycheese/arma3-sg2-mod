/**
 * Gate 3: SQF/HPP Compiler, Bracket Balance, Staged State & CfgSounds/TTS Parity.
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  collectManifestLines,
  computeTtsCacheKey,
} from '../../src/compiler/manifest-loader.ts';
import {
  compileEpisodeToFiles,
  validateSqfBracketBalance,
} from '../../src/compiler/sqf-codegen.ts';
import {
  collectEpisodeTileSpecs,
  collectRequiredPortraitIds,
} from '../../src/compiler/gaze-layout.ts';
import {
  validateBaselineJpeg512,
  validateBaselineJpegDimensions,
} from '../../src/compiler/jpeg-validator.ts';
import { runGate3CatalogAndState } from './gate3-catalog-and-state.mjs';
import { ROOT_DIR, addViolation, rel, walkFiles } from './shared.mjs';

const FORBIDDEN_SRC_BINARY_EXTS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.paa',
  '.ogg',
  '.wav',
  '.mp3',
  '.flac',
]);

export function runGate3(ep00Manifest) {
  const missionBuildDir = path.join(ROOT_DIR, 'build/missions/ep00.sgc_hub');
  const missionBuildRel = 'build/missions/ep00.sgc_hub';

  if (ep00Manifest) {
    if (!fs.existsSync(missionBuildDir)) {
      addViolation(
        'Gate 3',
        'Compiled Mission Directory',
        missionBuildRel,
        'Missing compiled output directory; run "npm run build"',
      );
    } else {
      const expectedFiles = compileEpisodeToFiles(ep00Manifest);
      for (const [relFile, expectedContent] of Object.entries(expectedFiles)) {
        const diskPath = path.join(missionBuildDir, relFile);
        const displayPath = `${missionBuildRel}/${relFile}`;
        if (!fs.existsSync(diskPath)) {
          addViolation(
            'Gate 3',
            'Compiled Output Existence',
            displayPath,
            `Missing compiled artifact ${displayPath}; run "npm run build"`,
          );
        } else {
          const diskContent = fs.readFileSync(diskPath, 'utf8');
          if (diskContent !== expectedContent) {
            addViolation(
              'Gate 3',
              'Compiler Determinism Parity',
              displayPath,
              `${displayPath} diverges from fresh compileEpisodeToFiles output; run "npm run build"`,
            );
          }
        }
      }

      // Verify runtime UI and function copies match src/runtime/ byte-for-byte
      for (const [srcSubdir, buildSubdir, ext] of [
        ['src/runtime/ui', 'ui', '.hpp'],
        ['src/runtime/functions', 'functions', '.sqf'],
      ]) {
        const srcDir = path.join(ROOT_DIR, srcSubdir);
        const destDir = path.join(missionBuildDir, buildSubdir);
        const srcFiles = fs.existsSync(srcDir)
          ? fs.readdirSync(srcDir).filter((f) => f.endsWith(ext)).sort()
          : [];
        for (const fileName of srcFiles) {
          const srcBytes = fs.readFileSync(path.join(srcDir, fileName));
          const destFile = path.join(destDir, fileName);
          const displayDest = `${missionBuildRel}/${buildSubdir}/${fileName}`;
          if (!fs.existsSync(destFile)) {
            addViolation(
              'Gate 3',
              'Runtime Copy Parity',
              displayDest,
              `Missing copied runtime file ${displayDest}; run "npm run build"`,
            );
          } else if (!srcBytes.equals(fs.readFileSync(destFile))) {
            addViolation(
              'Gate 3',
              'Runtime Copy Parity',
              displayDest,
              `${displayDest} differs from ${srcSubdir}/${fileName}; run "npm run build"`,
            );
          }
        }
      }

      // Enforce zero committed binary media files under src/ (ADR-0008 Media Asset Vault)
      for (const srcFile of walkFiles(path.join(ROOT_DIR, 'src'))) {
        const r = rel(srcFile);
        const ext = path.extname(r).toLowerCase();
        if (FORBIDDEN_SRC_BINARY_EXTS.has(ext)) {
          addViolation(
            'Gate 3',
            'Zero Committed Binary Media in src/',
            r,
            `Binary media file (${ext}) must live in .sg2-vault/ or R2 Media Asset Vault, never under src/`,
          );
        }
      }

      // Enforce Arma-native Ogg Vorbis transcoding in src/tts/synthesize-tts.ts (never opus)
      const synthTtsRel = 'src/tts/synthesize-tts.ts';
      const synthTtsPath = path.join(ROOT_DIR, synthTtsRel);
      if (fs.existsSync(synthTtsPath)) {
        const synthTtsSource = fs.readFileSync(synthTtsPath, 'utf8');
        if (/response_format\s*:\s*['"]opus['"]/.test(synthTtsSource)) {
          addViolation(
            'Gate 3',
            'Arma-Native Ogg Vorbis Transcoding',
            synthTtsRel,
            'synthesize-tts.ts must request wav and transcode to Arma-native Ogg Vorbis (never opus)',
          );
        }
      }

      // Verify 512x512 baseline JPEG portraits & composite tiles + 1024x576 scene plates in build/missions/ep00.sgc_hub/portraits/
      const requiredPortraits = collectRequiredPortraitIds(ep00Manifest);
      for (const portraitId of requiredPortraits) {
        const jpgRel = `${missionBuildRel}/portraits/${portraitId}.jpg`;
        const jpgAbs = path.join(ROOT_DIR, jpgRel);
        if (!fs.existsSync(jpgAbs)) {
          addViolation(
            'Gate 3',
            'Portrait Asset Parity',
            jpgRel,
            `Missing mission build 512x512 baseline JPEG for "${portraitId}"`,
          );
        } else {
          const jpegErrors = validateBaselineJpeg512(fs.readFileSync(jpgAbs), jpgRel);
          for (const err of jpegErrors) {
            addViolation('Gate 3', 'Baseline 512x512 JPEG Validity', jpgRel, err);
          }
        }
      }

      const { composites, sceneBackdropIds } = collectEpisodeTileSpecs(ep00Manifest);
      for (const comp of composites) {
        const compRel = `${missionBuildRel}/portraits/${comp.compId}.jpg`;
        const compAbs = path.join(ROOT_DIR, compRel);
        if (!fs.existsSync(compAbs)) {
          addViolation(
            'Gate 3',
            'Composite Portrait Tile Parity',
            compRel,
            `Missing mission build 512x512 composite JPEG for "${comp.portraitId}" + "${comp.backdropId}"`,
          );
        } else {
          const jpegErrors = validateBaselineJpeg512(fs.readFileSync(compAbs), compRel);
          for (const err of jpegErrors) {
            addViolation('Gate 3', 'Baseline 512x512 Composite JPEG Validity', compRel, err);
          }
        }
      }

      for (const backdropId of sceneBackdropIds) {
        const sceneRel = `${missionBuildRel}/portraits/scene_${backdropId}.jpg`;
        const sceneAbs = path.join(ROOT_DIR, sceneRel);
        if (!fs.existsSync(sceneAbs)) {
          addViolation(
            'Gate 3',
            'Widescreen Scene Plate Parity',
            sceneRel,
            `Missing mission build 1024x576 scene plate JPEG for "${backdropId}"`,
          );
        } else {
          const sceneErrors = validateBaselineJpegDimensions(
            fs.readFileSync(sceneAbs),
            1024,
            576,
            sceneRel,
          );
          for (const err of sceneErrors) {
            addViolation('Gate 3', 'Baseline 1024x576 Scene Plate Validity', sceneRel, err);
          }
        }
      }

      // Verify fn_portraitDialogue.sqf loads .jpg portraits and fn_sgcHub.sqf provides SGC Hub functions
      const portraitDialoguePath = path.join(ROOT_DIR, 'src/runtime/functions/fn_portraitDialogue.sqf');
      if (fs.existsSync(portraitDialoguePath)) {
        const portraitSqf = fs.readFileSync(portraitDialoguePath, 'utf8');
        if (!portraitSqf.includes('portraits\\%1.jpg')) {
          addViolation(
            'Gate 3',
            'Portrait Format Contract',
            'src/runtime/functions/fn_portraitDialogue.sqf',
            'IDC 5201 must load bundled .jpg textures via "portraits\\%1.jpg"',
          );
        }
        if (portraitSqf.includes('portraits\\%1.paa')) {
          addViolation(
            'Gate 3',
            'Portrait Format Contract',
            'src/runtime/functions/fn_portraitDialogue.sqf',
            'Found stale .paa portrait loader instead of .jpg',
          );
        }
        if (!portraitSqf.includes('SG2_EP_SQUAD_ROSTER')) {
          addViolation(
            'Gate 3',
            'Dynamic Squad Roster Contract',
            'src/runtime/functions/fn_portraitDialogue.sqf',
            'SG2_fnc_buildTelemetrySummary must read SG2_EP_SQUAD_ROSTER from missionNamespace',
          );
        }
      }

      const sgcHubRel = 'src/runtime/functions/fn_sgcHub.sqf';
      const sgcHubPath = path.join(ROOT_DIR, sgcHubRel);
      const builtSgcHubPath = path.join(missionBuildDir, 'functions/fn_sgcHub.sqf');
      if (!fs.existsSync(sgcHubPath)) {
        addViolation('Gate 3', 'SGC Hub Runtime', sgcHubRel, 'Missing fn_sgcHub.sqf');
      } else {
        const sgcHubSqf = fs.readFileSync(sgcHubPath, 'utf8');
        for (const requiredFn of [
          'SG2_fnc_buildSgcHubFacility',
          'SG2_fnc_setSgcObjectiveWaypoint',
          'SG2_fnc_initSgcZoneTriggers',
        ]) {
          if (!sgcHubSqf.includes(requiredFn)) {
            addViolation(
              'Gate 3',
              'SGC Hub Function Contract',
              sgcHubRel,
              `Missing required function "${requiredFn}"`,
            );
          }
        }
        if (!sgcHubSqf.includes('protagonistUnitId')) {
          addViolation(
            'Gate 3',
            'Dynamic Protagonist Contract',
            sgcHubRel,
            'SG2_fnc_buildSgcHubFacility must resolve protagonistUnitId from SG2_EP_MANIFEST_META',
          );
        }
      }
      if (!fs.existsSync(builtSgcHubPath)) {
        addViolation(
          'Gate 3',
          'SGC Hub Build Copy',
          `${missionBuildRel}/functions/fn_sgcHub.sqf`,
          'Missing fn_sgcHub.sqf in mission build; run "npm run build"',
        );
      }

      // Verify bracket/quote balance across src/runtime and build/missions/ep00.sgc_hub
      const syntaxFiles = [
        ...walkFiles(path.join(ROOT_DIR, 'src/runtime')),
        ...walkFiles(missionBuildDir),
      ].filter((f) => ['.sqf', '.hpp', '.ext'].includes(path.extname(f)));

      for (const filePath of syntaxFiles) {
        const content = fs.readFileSync(filePath, 'utf8');
        const errors = validateSqfBracketBalance(content, rel(filePath));
        for (const err of errors) {
          addViolation('Gate 3', 'SQF/HPP Bracket & Quote Balance', rel(filePath), err);
        }
      }

      // Verify CfgSounds and .ogg cache parity for every dialogue line
      const cfgSoundsPath = path.join(missionBuildDir, 'generated/ep00_cfg_sounds.hpp');
      const cfgSoundsContent = fs.existsSync(cfgSoundsPath)
        ? fs.readFileSync(cfgSoundsPath, 'utf8')
        : '';
      const ttsIndexRel = 'build/tts-cache/index.json';
      const ttsIndexPath = path.join(ROOT_DIR, ttsIndexRel);
      let ttsIndexEntries = null;
      if (!fs.existsSync(ttsIndexPath)) {
        addViolation(
          'Gate 3',
          'TTS Cache Index Existence',
          ttsIndexRel,
          `Missing ${ttsIndexRel}; run "npm run build"`,
        );
      } else {
        try {
          const parsedIndex = JSON.parse(fs.readFileSync(ttsIndexPath, 'utf8'));
          ttsIndexEntries = parsedIndex?.entries ?? null;
        } catch (err) {
          addViolation(
            'Gate 3',
            'TTS Cache Index JSON',
            ttsIndexRel,
            `Failed parsing ${ttsIndexRel}: ${err instanceof Error ? err.message : String(err)}`,
          );
        }
      }
      const indexedLines = collectManifestLines(ep00Manifest);

      for (const { line } of indexedLines) {
        const expectedTtsKey = computeTtsCacheKey(
          line.voiceProfile,
          line.text,
          line.toneInstruction,
          line.audioEffect,
        );
        if (line.ttsCacheKey !== expectedTtsKey) {
          addViolation(
            'Gate 3',
            'TTS Cache Key Parity',
            `ep00-manifest.json (${line.id})`,
            `Line "${line.id}" ttsCacheKey "${line.ttsCacheKey}" does not match computeTtsCacheKey (${expectedTtsKey})`,
          );
        }
        if (ttsIndexEntries) {
          const indexEntry = ttsIndexEntries[line.ttsCacheKey];
          if (!indexEntry) {
            addViolation(
              'Gate 3',
              'TTS Cache Index Entry Parity',
              ttsIndexRel,
              `Missing cache index entry for line "${line.id}" (${line.ttsCacheKey})`,
            );
          } else if ((indexEntry.audioEffect ?? 'none') !== (line.audioEffect ?? 'none')) {
            addViolation(
              'Gate 3',
              'TTS Cache Index AudioEffect Parity',
              ttsIndexRel,
              `Cache index entry "${line.id}" has audioEffect "${String(indexEntry.audioEffect)}" (expected "${line.audioEffect ?? 'none'}")`,
            );
          }
        }
        const classRe = new RegExp(`\\bclass\\s+${line.id}\\b`);
        if (!classRe.test(cfgSoundsContent)) {
          addViolation(
            'Gate 3',
            'CfgSounds Line Parity',
            `${missionBuildRel}/generated/ep00_cfg_sounds.hpp`,
            `Missing CfgSounds class for line "${line.id}"`,
          );
        }
        if (!cfgSoundsContent.includes(`sound\\${line.ttsCacheKey}.ogg`)) {
          addViolation(
            'Gate 3',
            'CfgSounds Hash Path Parity',
            `${missionBuildRel}/generated/ep00_cfg_sounds.hpp`,
            `Missing sound\\${line.ttsCacheKey}.ogg reference for line "${line.id}"`,
          );
        }

        for (const [scopeLabel, oggPath] of [
          ['mission sound', path.join(missionBuildDir, 'sound', `${line.ttsCacheKey}.ogg`)],
          ['tts cache', path.join(ROOT_DIR, 'build/tts-cache', `${line.ttsCacheKey}.ogg`)],
        ]) {
          const displayOgg = rel(oggPath);
          if (!fs.existsSync(oggPath)) {
            addViolation(
              'Gate 3',
              'TTS Ogg Cache Parity',
              displayOgg,
              `Missing ${scopeLabel} asset for line "${line.id}" (${line.ttsCacheKey}.ogg)`,
            );
          } else {
            const buf = fs.readFileSync(oggPath);
            if (buf.length < 4 || buf.subarray(0, 4).toString('ascii') !== 'OggS') {
              addViolation(
                'Gate 3',
                'TTS Ogg Container Validity',
                displayOgg,
                `Invalid or empty .ogg container for line "${line.id}" (expected OggS magic bytes)`,
              );
            }
          }
        }
      }
    }
  }

  runGate3CatalogAndState(ep00Manifest);
}
