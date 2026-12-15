/**
 * Deterministic 4-Gate Static & Build Verification Audit for arma3-sg2-mod.
 * Enforces Gate 1 (hygiene/symlinks/budgets), Gate 2 (upstream read-only parity),
 * Gate 3 (SQF/HPP compiler/brackets/state/TTS parity), and Gate 4 (Thin Spatial Map).
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  collectManifestLines,
  computeTtsCacheKey,
  loadEpisodeManifest,
  validateWorkshopDependenciesAgainstCatalog,
} from '../src/compiler/manifest-loader.ts';
import {
  compileEpisodeToFiles,
  validateMissionSqmThinContract,
  validateSqfBracketBalance,
} from '../src/compiler/sqf-codegen.ts';
import {
  collectEpisodeTileSpecs,
  collectRequiredPortraitIds,
} from '../src/compiler/gaze-layout.ts';
import {
  validateBaselineJpeg512,
  validateBaselineJpegDimensions,
} from '../src/compiler/jpeg-validator.ts';

const ROOT_DIR = process.cwd();
const STORY_REPO_DIR = path.resolve(ROOT_DIR, '../arma3-sg2-story');
const PORTAL_REPO_DIR = path.resolve(ROOT_DIR, '../arma3-sg2-portal');
const IGNORED_DIRS = new Set(['node_modules', '.git', '.astro']);
const TEXT_EXTENSIONS = new Set([
  '.ts',
  '.js',
  '.mjs',
  '.md',
  '.sqf',
  '.hpp',
  '.ext',
  '.sqm',
  '.json',
  '.yaml',
  '.txt',
]);
const EM_DASH = '\u2014';
const EM_DASH_ENTITY = '&' + 'mdash;';

const violations = [];

function addViolation(gate, rule, file, detail, line) {
  violations.push({ gate, rule, file, detail, line });
}

function rel(absPath) {
  return path.relative(ROOT_DIR, absPath);
}

function walkFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORED_DIRS.has(entry.name)) continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(fullPath, out);
    } else if (entry.isFile()) {
      out.push(fullPath);
    }
  }
  return out;
}

const allRepoFiles = walkFiles(ROOT_DIR);

// ============================================================================
// Gate 1: Symlinks, Budgets, Zero .yml, Zero Em-Dashes & Clean Sibling Repos
// ============================================================================
for (const linkName of ['CLAUDE.md', 'GEMINI.md']) {
  const linkPath = path.join(ROOT_DIR, linkName);
  if (!fs.existsSync(linkPath) || !fs.lstatSync(linkPath).isSymbolicLink()) {
    addViolation(
      'Gate 1',
      'Root Agent Symlinks',
      linkName,
      `${linkName} must exist as a symlink pointing to AGENTS.md`,
    );
  } else if (fs.readlinkSync(linkPath) !== 'AGENTS.md') {
    addViolation(
      'Gate 1',
      'Root Agent Symlinks',
      linkName,
      `${linkName} points to "${fs.readlinkSync(linkPath)}" instead of "AGENTS.md"`,
    );
  }
}

const REQUIRED_SKILLS = [
  'sg2-coordinator',
  'sg2-arma-research',
  'sg2-docs-sync',
  'sg2-compiler',
  'sg2-sqf-runtime',
  'sg2-media-pipeline',
  'sg2-mission-sqm',
  'sg2-review',
];
const MAX_SKILL_LINES = 140;
const MAX_SKILL_BYTES = 10240;
const MAX_AGENTS_MD_LINES = 90;
const MAX_AGENTS_MD_BYTES = 8192;

function validateSkillFrontmatter(content, expectedName) {
  const lines = content.split(/\r?\n/);
  if (lines[0] !== '---') {
    return 'Missing YAML frontmatter opening "---" on line 1';
  }
  const endIdx = lines.indexOf('---', 1);
  if (endIdx === -1) {
    return 'Missing YAML frontmatter closing "---"';
  }
  const fmLines = lines.slice(1, endIdx);
  let foundName = null;
  let hasDescription = false;

  for (let i = 0; i < fmLines.length; i += 1) {
    const line = fmLines[i];
    const nameMatch = line.match(/^name:\s*(.+?)\s*$/);
    if (nameMatch) {
      foundName = nameMatch[1].replace(/^['"]|['"]$/g, '');
      continue;
    }
    const descMatch = line.match(/^description:\s*(.*)$/);
    if (descMatch) {
      const rest = descMatch[1].trim();
      if (rest && !/^[>|][+-]?$/.test(rest)) {
        hasDescription = true;
      } else {
        // Check folded/literal block lines indented beneath description:
        for (let j = i + 1; j < fmLines.length; j += 1) {
          const blockLine = fmLines[j];
          if (/^\S/.test(blockLine)) break;
          if (blockLine.trim().length > 0) {
            hasDescription = true;
            break;
          }
        }
      }
    }
  }

  if (foundName !== expectedName) {
    return `Frontmatter name "${foundName ?? ''}" must match directory "${expectedName}"`;
  }
  if (!hasDescription) {
    return 'Frontmatter must include a non-empty description';
  }
  return null;
}

const agentsMdPath = path.join(ROOT_DIR, 'AGENTS.md');
if (!fs.existsSync(agentsMdPath)) {
  addViolation('Gate 1', 'Core Rules Size Budget', 'AGENTS.md', 'Missing AGENTS.md');
} else {
  const agentsContent = fs.readFileSync(agentsMdPath, 'utf8');
  const agentsLines = agentsContent.split('\n').length;
  const agentsBytes = Buffer.byteLength(agentsContent, 'utf8');
  if (agentsLines > MAX_AGENTS_MD_LINES || agentsBytes > MAX_AGENTS_MD_BYTES) {
    addViolation(
      'Gate 1',
      'Core Rules Size Budget',
      'AGENTS.md',
      `Exceeds ceiling (${agentsLines} lines / ${agentsBytes} bytes; max ${MAX_AGENTS_MD_LINES} lines / ${MAX_AGENTS_MD_BYTES} bytes)`,
    );
  }
}

const skillsRootDir = path.join(ROOT_DIR, '.agents/skills');
if (fs.existsSync(skillsRootDir)) {
  for (const entry of fs.readdirSync(skillsRootDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const skillFile = path.join(skillsRootDir, entry.name, 'SKILL.md');
    if (!fs.existsSync(skillFile)) {
      addViolation(
        'Gate 1',
        'Skill Directory Structure',
        `.agents/skills/${entry.name}`,
        `Directory lacks SKILL.md: .agents/skills/${entry.name}`,
      );
    }
  }
}

for (const skillName of REQUIRED_SKILLS) {
  const skillPath = path.join(skillsRootDir, skillName, 'SKILL.md');
  const r = rel(skillPath);
  if (!fs.existsSync(skillPath)) {
    addViolation('Gate 1', 'Required Skills', r, `Missing ${r}`);
    continue;
  }
  const content = fs.readFileSync(skillPath, 'utf8');
  const lineCount = content.split('\n').length;
  const byteSize = Buffer.byteLength(content, 'utf8');
  if (lineCount > MAX_SKILL_LINES || byteSize > MAX_SKILL_BYTES) {
    addViolation(
      'Gate 1',
      'Skill Size Budget',
      r,
      `Exceeds ceiling (${lineCount} lines / ${byteSize} bytes; max ${MAX_SKILL_LINES} lines / ${MAX_SKILL_BYTES} bytes)`,
    );
  }
  const fmError = validateSkillFrontmatter(content, skillName);
  if (fmError) {
    addViolation('Gate 1', 'Skill Frontmatter', r, fmError);
  }
}

const hooksJsonPath = path.join(ROOT_DIR, '.agents/hooks.json');
if (!fs.existsSync(hooksJsonPath)) {
  addViolation('Gate 1', 'Agent Hooks Config', '.agents/hooks.json', 'Missing .agents/hooks.json');
} else {
  const hooksRaw = fs.readFileSync(hooksJsonPath, 'utf8');
  try {
    JSON.parse(hooksRaw);
  } catch (err) {
    addViolation(
      'Gate 1',
      'Agent Hooks Config',
      '.agents/hooks.json',
      `Invalid JSON: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
  if (!hooksRaw.includes('scripts/hooks/guard-sibling-repos.mjs')) {
    addViolation(
      'Gate 1',
      'Agent Hooks Config',
      '.agents/hooks.json',
      'Must reference scripts/hooks/guard-sibling-repos.mjs',
    );
  }
}

const ep00WiringPath = path.join(ROOT_DIR, 'docs/episodes/ep00-wiring.md');
const ep00WiringRel = rel(ep00WiringPath);
const ep00WiringContent = fs.existsSync(ep00WiringPath)
  ? fs.readFileSync(ep00WiringPath, 'utf8')
  : '';
if (!fs.existsSync(ep00WiringPath)) {
  addViolation('Gate 1', 'Episode Wiring Spec', ep00WiringRel, `Missing ${ep00WiringRel}`);
} else {
  const wiringLines = ep00WiringContent.split('\n').length;
  if (wiringLines > 220) {
    addViolation(
      'Gate 1',
      'Episode Wiring Spec Budget',
      ep00WiringRel,
      `Exceeds ceiling (${wiringLines} lines; max 220 lines)`,
    );
  }
}

for (const bannedHandoff of ['HANDOFF.md', 'TEMP-HANDOFF.md']) {
  if (fs.existsSync(path.join(ROOT_DIR, bannedHandoff))) {
    addViolation(
      'Gate 1',
      'Ephemeral Handoff Cleanup',
      bannedHandoff,
      `Remove ephemeral ${bannedHandoff} from repo root (throwaway handoff files are banned)`,
    );
  }
}

const EPHEMERAL_HANDOFF_REF_RE =
  /(?:TEMP-HANDOFF\.md|DOWNSTREAM-HANDOFF\.md|story-sync-handoff\.md|\bHANDOFF\.md\b|docs\/handoffs\/)/i;
const permanentDocFiles = ['README.md', 'AGENTS.md', 'CONTEXT.md', 'docs/BACKLOG.md'].map(
  (docRel) => path.join(ROOT_DIR, docRel),
);
for (const docSubdir of ['docs/adr', 'docs/episodes']) {
  const dirAbs = path.join(ROOT_DIR, docSubdir);
  if (fs.existsSync(dirAbs)) {
    for (const entry of fs.readdirSync(dirAbs).filter((f) => f.endsWith('.md')).sort()) {
      permanentDocFiles.push(path.join(dirAbs, entry));
    }
  }
}
if (fs.existsSync(skillsRootDir)) {
  for (const entry of fs.readdirSync(skillsRootDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (!entry.isDirectory()) continue;
    const skillDoc = path.join(skillsRootDir, entry.name, 'SKILL.md');
    if (fs.existsSync(skillDoc)) {
      permanentDocFiles.push(skillDoc);
    }
  }
}
for (const docPath of permanentDocFiles) {
  if (!fs.existsSync(docPath)) continue;
  const docRel = rel(docPath);
  const lines = fs.readFileSync(docPath, 'utf8').split('\n');
  lines.forEach((lineText, idx) => {
    if (EPHEMERAL_HANDOFF_REF_RE.test(lineText)) {
      addViolation(
        'Gate 1',
        'No Ephemeral Handoff References',
        docRel,
        'Permanent documentation must not reference throwaway handoff files or docs/handoffs/',
        idx + 1,
      );
    }
  });
}

for (const file of allRepoFiles) {
  const r = rel(file);
  if (r.endsWith('.yml')) {
    addViolation('Gate 1', 'Strict .yaml Extension', r, 'Found .yml file; rename to .yaml');
  }

  const ext = path.extname(r);
  const inTextDir =
    r.startsWith('src/') ||
    r.startsWith('docs/') ||
    r.startsWith('scripts/') ||
    r.startsWith('tests/') ||
    r.startsWith('build/missions/') ||
    r.startsWith('.agents/') ||
    r.startsWith('.githooks/') ||
    !r.includes('/');

  if (inTextDir && (TEXT_EXTENSIONS.has(ext) || (r.startsWith('.githooks/') && (ext === '' || ext === '.sh')))) {
    const lines = fs.readFileSync(file, 'utf8').split('\n');
    lines.forEach((lineText, idx) => {
      if (lineText.includes(EM_DASH) || lineText.includes(EM_DASH_ENTITY)) {
        addViolation(
          'Gate 1',
          'Zero Em-Dashes',
          r,
          'Line contains an em-dash character or HTML em-dash entity',
          idx + 1,
        );
      }
    });
  }
}

for (const [label, repoDir] of [
  ['../arma3-sg2-story', STORY_REPO_DIR],
  ['../arma3-sg2-portal', PORTAL_REPO_DIR],
]) {
  if (fs.existsSync(path.join(repoDir, '.git'))) {
    try {
      const status = execFileSync('git', ['-C', repoDir, 'status', '--porcelain'], {
        encoding: 'utf8',
      }).trim();
      if (status.length > 0) {
        addViolation(
          'Gate 1',
          'Read-Only Sibling Boundaries',
          label,
          `Sibling repo has dirty working tree:\n${status}`,
        );
      }
    } catch (err) {
      addViolation(
        'Gate 1',
        'Read-Only Sibling Boundaries',
        label,
        `Failed checking git status: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }
}

// ============================================================================
// Gate 2: Upstream Read-Only Parity (CONTEXT.md, ADRs, README & ep00-manifest)
// ============================================================================
const localContextPath = path.join(ROOT_DIR, 'CONTEXT.md');
const upstreamContextPath = path.join(STORY_REPO_DIR, 'CONTEXT.md');
if (!fs.existsSync(localContextPath)) {
  addViolation('Gate 2', 'Glossary Existence', 'CONTEXT.md', 'Missing CONTEXT.md');
} else {
  const localContext = fs.readFileSync(localContextPath, 'utf8');
  const termCount = [...localContext.matchAll(/^\*\*([^*]+)\*\*:/gm)].length;
  if (termCount < 36) {
    addViolation(
      'Gate 2',
      'Canonical Glossary Completeness',
      'CONTEXT.md',
      `Expected >= 36 canonical **Term**: headings, found ${termCount}`,
    );
  }
  if (!fs.existsSync(upstreamContextPath)) {
    addViolation(
      'Gate 2',
      'Upstream Glossary Missing',
      '../arma3-sg2-story/CONTEXT.md',
      'Missing upstream CONTEXT.md for parity check',
    );
  } else {
    const upstreamContext = fs.readFileSync(upstreamContextPath);
    if (!Buffer.from(localContext, 'utf8').equals(upstreamContext)) {
      addViolation(
        'Gate 2',
        'CONTEXT.md Byte Parity',
        'CONTEXT.md',
        'CONTEXT.md differs from ../arma3-sg2-story/CONTEXT.md',
      );
    }
  }
}

const localAdrDir = path.join(ROOT_DIR, 'docs/adr');
const upstreamAdrDir = path.join(STORY_REPO_DIR, 'docs/adr');
const localAdrs = fs.existsSync(localAdrDir)
  ? fs.readdirSync(localAdrDir).filter((f) => f.endsWith('.md')).sort()
  : [];
const upstreamAdrs = fs.existsSync(upstreamAdrDir)
  ? fs.readdirSync(upstreamAdrDir).filter((f) => f.endsWith('.md')).sort()
  : [];

for (const prefix of [
  '0001-',
  '0002-',
  '0003-',
  '0004-',
  '0005-',
  '0006-',
  '0007-',
  '0008-',
  '0009-',
  '0010-',
  '0011-',
]) {
  if (!localAdrs.some((f) => f.startsWith(prefix))) {
    addViolation('Gate 2', 'Required ADRs', 'docs/adr/', `Missing ADR starting with "${prefix}"`);
  }
}

if (JSON.stringify(localAdrs) !== JSON.stringify(upstreamAdrs)) {
  addViolation(
    'Gate 2',
    'ADR Directory Parity',
    'docs/adr/',
    `ADR file set [${localAdrs.join(', ')}] does not match upstream [${upstreamAdrs.join(', ')}]`,
  );
} else {
  for (const adrFile of localAdrs) {
    const localBytes = fs.readFileSync(path.join(localAdrDir, adrFile));
    const upstreamBytes = fs.readFileSync(path.join(upstreamAdrDir, adrFile));
    if (!localBytes.equals(upstreamBytes)) {
      addViolation(
        'Gate 2',
        'ADR Byte Parity',
        `docs/adr/${adrFile}`,
        `docs/adr/${adrFile} differs from upstream ../arma3-sg2-story/docs/adr/${adrFile}`,
      );
    }
  }
}

const readmePath = path.join(ROOT_DIR, 'README.md');
if (!fs.existsSync(readmePath)) {
  addViolation('Gate 2', 'README ADR Index', 'README.md', 'Missing README.md');
} else {
  const readmeText = fs.readFileSync(readmePath, 'utf8');
  for (const adrFile of localAdrs) {
    if (!readmeText.includes(adrFile)) {
      addViolation(
        'Gate 2',
        'README ADR Index',
        'README.md',
        `ADR "${adrFile}" is not indexed in README.md`,
      );
    }
  }
}

let ep00Manifest = null;
try {
  ep00Manifest = loadEpisodeManifest('ep00', STORY_REPO_DIR);
} catch (err) {
  addViolation(
    'Gate 2',
    'Upstream Episode Manifest',
    '../arma3-sg2-story/dist/episodes/ep00-manifest.json',
    err instanceof Error ? err.message : String(err),
  );
}

// ============================================================================
// Gate 3: SQF/HPP Compiler, Bracket Balance, Staged State & CfgSounds/TTS Parity
// ============================================================================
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

// Verify Approved Mod Catalog schema and guardrails (ADR-0006)
const modCatalogRel = 'docs/mod-catalog.json';
const modCatalogPath = path.join(ROOT_DIR, modCatalogRel);
const VALID_MOD_CATEGORIES = new Set(['terrain', 'faction', 'creature', 'props', 'utility']);
const VALID_MODPACK_TIERS = new Set(['season_core', 'episode_addon']);
const VALID_MOD_STATUSES = new Set(['scouted', 'verified']);

if (!fs.existsSync(modCatalogPath)) {
  addViolation(
    'Gate 3',
    'Approved Mod Catalog Existence',
    modCatalogRel,
    `Missing ${modCatalogRel}`,
  );
} else {
  let catalog = null;
  try {
    catalog = JSON.parse(fs.readFileSync(modCatalogPath, 'utf8'));
  } catch (err) {
    addViolation(
      'Gate 3',
      'Approved Mod Catalog JSON',
      modCatalogRel,
      `Failed parsing ${modCatalogRel}: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  if (catalog && typeof catalog === 'object') {
    if (typeof catalog.schemaVersion !== 'string' || catalog.schemaVersion.trim().length === 0) {
      addViolation(
        'Gate 3',
        'Approved Mod Catalog Schema',
        modCatalogRel,
        'schemaVersion must be a non-empty string',
      );
    }
    if (catalog.guardrails?.armoryMustUseSeasonCoreOnly !== true) {
      addViolation(
        'Gate 3',
        'Approved Mod Catalog Guardrails',
        modCatalogRel,
        'guardrails.armoryMustUseSeasonCoreOnly must be strictly true',
      );
    }
    if (!Array.isArray(catalog.mods) || catalog.mods.length === 0) {
      addViolation(
        'Gate 3',
        'Approved Mod Catalog Mods',
        modCatalogRel,
        'mods must be a non-empty array',
      );
    } else {
      const seenModIds = new Set();
      catalog.mods.forEach((mod, index) => {
        const modCtx = `mods[${index}]`;
        if (!mod || typeof mod !== 'object') {
          addViolation(
            'Gate 3',
            'Approved Mod Catalog Entry',
            modCatalogRel,
            `${modCtx} must be an object`,
          );
          return;
        }
        if (typeof mod.id !== 'string' || mod.id.trim().length === 0) {
          addViolation(
            'Gate 3',
            'Approved Mod Catalog Entry',
            modCatalogRel,
            `${modCtx}.id must be a non-empty string`,
          );
        } else if (seenModIds.has(mod.id)) {
          addViolation(
            'Gate 3',
            'Approved Mod Catalog Unique IDs',
            modCatalogRel,
            `Duplicate mod id "${mod.id}"`,
          );
        } else {
          seenModIds.add(mod.id);
        }
        if (!VALID_MOD_CATEGORIES.has(mod.category)) {
          addViolation(
            'Gate 3',
            'Approved Mod Catalog Category',
            modCatalogRel,
            `Mod "${String(mod.id)}" has invalid category "${String(mod.category)}"`,
          );
        }
        if (!VALID_MODPACK_TIERS.has(mod.modpackTier)) {
          addViolation(
            'Gate 3',
            'Approved Mod Catalog Tier',
            modCatalogRel,
            `Mod "${String(mod.id)}" has invalid modpackTier "${String(mod.modpackTier)}"`,
          );
        }
        if (!VALID_MOD_STATUSES.has(mod.status)) {
          addViolation(
            'Gate 3',
            'Approved Mod Catalog Status',
            modCatalogRel,
            `Mod "${String(mod.id)}" has invalid status "${String(mod.status)}"`,
          );
        }
        if (
          mod.status === 'verified' &&
          (typeof mod.workshopId !== 'string' || mod.workshopId.trim().length === 0)
        ) {
          addViolation(
            'Gate 3',
            'Approved Mod Catalog Verified Workshop ID',
            modCatalogRel,
            `Verified mod "${String(mod.id)}" must declare a non-empty string workshopId`,
          );
        }
      });

      if (ep00Manifest) {
        const depErrors = validateWorkshopDependenciesAgainstCatalog(ep00Manifest, catalog);
        for (const err of depErrors) {
          addViolation('Gate 3', 'ADR-0006 Workshop Dependency Parity', modCatalogRel, err);
        }
      }
    }
  }
}

// Verify staged state implementation enforces ADR-0003
const stagedStatePath = path.join(ROOT_DIR, 'src/runtime/functions/fn_stagedState.sqf');
if (!fs.existsSync(stagedStatePath)) {
  addViolation(
    'Gate 3',
    'Staged State Runtime',
    'src/runtime/functions/fn_stagedState.sqf',
    'Missing fn_stagedState.sqf',
  );
} else {
  const stagedSqf = fs.readFileSync(stagedStatePath, 'utf8');
  for (const requiredToken of [
    'SG2_fnc_initStagedState',
    'SG2_fnc_stageFlag',
    'SG2_fnc_commitSeasonDossier',
    'missionNamespace',
    'sg2_staged_',
    'profileNamespace',
    'sg2_dossier_season1',
    'saveProfileNamespace',
  ]) {
    if (!stagedSqf.includes(requiredToken)) {
      addViolation(
        'Gate 3',
        'ADR-0003 Staged State Contract',
        'src/runtime/functions/fn_stagedState.sqf',
        `Missing required ADR-0003 symbol/namespace "${requiredToken}"`,
      );
    }
  }
}

// ============================================================================
// Gate 4: Thin Spatial Map (mission.sqm) Entity Parity & Zero Inline Multi-Line SQF
// ============================================================================
const sqmRel = 'src/episodes/ep00/mission.sqm';
const sqmPath = path.join(ROOT_DIR, sqmRel);

if (!fs.existsSync(sqmPath)) {
  addViolation(
    'Gate 4',
    'Thin Spatial Map Existence',
    sqmRel,
    'Missing src/episodes/ep00/mission.sqm (pending sg2-mission-sqm)',
  );
} else if (ep00Manifest) {
  const sqmContent = fs.readFileSync(sqmPath, 'utf8');
  const sqmErrors = validateMissionSqmThinContract(
    sqmContent,
    ep00Manifest,
    ep00WiringContent,
    sqmRel,
  );
  for (const err of sqmErrors) {
    addViolation('Gate 4', 'Thin Spatial Map Contract', sqmRel, err);
  }

  const builtSqmPath = path.join(missionBuildDir, 'mission.sqm');
  if (!fs.existsSync(builtSqmPath)) {
    addViolation(
      'Gate 4',
      'Mission Build Map Copy',
      `${missionBuildRel}/mission.sqm`,
      'Missing mission.sqm copy in build/missions/ep00.sgc_hub/; run "npm run build"',
    );
  } else if (!fs.readFileSync(sqmPath).equals(fs.readFileSync(builtSqmPath))) {
    addViolation(
      'Gate 4',
      'Mission Build Map Parity',
      `${missionBuildRel}/mission.sqm`,
      'build/missions/ep00.sgc_hub/mission.sqm differs from src/episodes/ep00/mission.sqm; run "npm run build"',
    );
  }
}

if (violations.length > 0) {
  console.error(`\n[audit:gates] FAILED with ${violations.length} violation(s):\n`);
  for (const v of violations) {
    const loc = v.line ? `${v.file}:${v.line}` : v.file;
    console.error(`  - [${v.gate} | ${v.rule}] ${loc} -> ${v.detail}`);
  }
  process.exit(1);
}

console.log('[audit:gates] PASS: All Gates (1-4) passed cleanly.');
