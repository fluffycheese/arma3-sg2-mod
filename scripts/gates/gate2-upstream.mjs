/**
 * Gate 2: Upstream Read-Only Parity (CONTEXT.md, ADRs, README & ep00-manifest).
 */

import fs from 'node:fs';
import path from 'node:path';
import { loadEpisodeManifest } from '../../src/compiler/manifest-loader.ts';
import { ROOT_DIR, STORY_REPO_DIR, addViolation } from './shared.mjs';

export function runGate2() {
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

  return { ep00Manifest };
}
