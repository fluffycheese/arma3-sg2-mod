import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const EM_DASH = '\u2014';
const EM_DASH_ENTITY = '&' + 'mdash;';

const TEXT_EXTENSIONS = new Set([
  '.ts',
  '.js',
  '.mjs',
  '.cjs',
  '.mts',
  '.md',
  '.sqf',
  '.hpp',
  '.ext',
  '.sqm',
  '.json',
  '.yaml',
  '.txt',
  '.sh',
  '.css',
  '.html',
]);

function normalizePosixPath(p) {
  return p.replace(/\\/g, '/').replace(/^\.\//, '');
}

export function isTextFilePath(filePath) {
  const norm = normalizePosixPath(filePath);
  const ext = path.posix.extname(norm).toLowerCase();
  if (TEXT_EXTENSIONS.has(ext)) return true;
  if (norm.startsWith('.githooks/') && ext === '') return true;
  return false;
}

export function checkStagedFiles(files) {
  const violations = [];

  for (const entry of files) {
    if (!entry || typeof entry.path !== 'string') continue;
    const normPath = normalizePosixPath(entry.path);
    const baseName = path.posix.basename(normPath);

    if (normPath.toLowerCase().endsWith('.yml')) {
      violations.push({
        path: normPath,
        rule: 'Strict .yaml Extension',
        detail: 'Found .yml file; rename to .yaml',
      });
    }

    if (normPath === 'build' || normPath.startsWith('build/')) {
      violations.push({
        path: normPath,
        rule: 'No Generated Build Commits',
        detail: 'Generated files under build/ must not be staged',
      });
    }

    if (
      normPath === '.sg2-vault' ||
      normPath.startsWith('.sg2-vault/') ||
      baseName === '.env' ||
      baseName.startsWith('.env.')
    ) {
      violations.push({
        path: normPath,
        rule: 'No Secrets or Vault Commits',
        detail: 'Files under .sg2-vault/ or .env* must not be staged',
      });
    }

    if (typeof entry.content === 'string' && isTextFilePath(normPath)) {
      const lines = entry.content.split(/\r?\n/);
      lines.forEach((lineText, idx) => {
        if (lineText.includes(EM_DASH) || lineText.includes(EM_DASH_ENTITY)) {
          violations.push({
            path: normPath,
            rule: 'Zero Em-Dashes',
            detail: `Line ${idx + 1} contains an em-dash character or HTML em-dash entity`,
          });
        }
      });
    }
  }

  return violations;
}

function isDirectExecution() {
  if (!process.argv[1]) return false;
  try {
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
  }
}

function main() {
  const stagedRaw = execFileSync(
    'git',
    ['diff', '--cached', '--name-only', '--diff-filter=ACMR'],
    { encoding: 'utf8' },
  ).trim();

  if (!stagedRaw) return;

  const stagedPaths = stagedRaw
    .split('\n')
    .map((p) => p.trim())
    .filter(Boolean);

  const files = stagedPaths.map((stagedPath) => {
    if (!isTextFilePath(stagedPath)) {
      return { path: stagedPath, content: null };
    }
    try {
      const buf = execFileSync('git', ['show', `:${stagedPath}`], {
        maxBuffer: 16 * 1024 * 1024,
      });
      if (buf.includes(0)) {
        return { path: stagedPath, content: null };
      }
      return { path: stagedPath, content: buf.toString('utf8') };
    } catch {
      return { path: stagedPath, content: null };
    }
  });

  const violations = checkStagedFiles(files);
  if (violations.length > 0) {
    console.error(`\n[pre-commit] FAILED with ${violations.length} violation(s):\n`);
    for (const v of violations) {
      console.error(`  - [${v.rule}] ${v.path} -> ${v.detail}`);
    }
    process.exit(1);
  }
}

if (isDirectExecution()) {
  main();
}
