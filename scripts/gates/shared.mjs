/**
 * Shared constants, repository traversal, and violation accumulator for audit-gates.mjs.
 */

import fs from 'node:fs';
import path from 'node:path';

export const ROOT_DIR = process.cwd();
export const STORY_REPO_DIR = path.resolve(ROOT_DIR, '../arma3-sg2-story');
export const PORTAL_REPO_DIR = path.resolve(ROOT_DIR, '../arma3-sg2-portal');
export const IGNORED_DIRS = new Set(['node_modules', '.git', '.astro']);
export const TEXT_EXTENSIONS = new Set([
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
export const EM_DASH = '\u2014';
export const EM_DASH_ENTITY = '&' + 'mdash;';

export const violations = [];

export function addViolation(gate, rule, file, detail, line) {
  violations.push({ gate, rule, file, detail, line });
}

export function rel(absPath) {
  return path.relative(ROOT_DIR, absPath);
}

export function walkFiles(dir, out = []) {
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
