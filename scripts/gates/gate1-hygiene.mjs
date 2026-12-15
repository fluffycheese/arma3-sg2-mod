/**
 * Gate 1: Symlinks, Budgets, Zero .yml, Zero Em-Dashes & Clean Sibling Repos.
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  EM_DASH,
  EM_DASH_ENTITY,
  PORTAL_REPO_DIR,
  ROOT_DIR,
  STORY_REPO_DIR,
  TEXT_EXTENSIONS,
  addViolation,
  rel,
} from './shared.mjs';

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

const EPHEMERAL_HANDOFF_REF_RE =
  /(?:TEMP-HANDOFF\.md|DOWNSTREAM-HANDOFF\.md|story-sync-handoff\.md|\bHANDOFF\.md\b|docs\/handoffs\/)/i;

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

export function runGate1(allRepoFiles) {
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

  return { ep00WiringContent };
}
