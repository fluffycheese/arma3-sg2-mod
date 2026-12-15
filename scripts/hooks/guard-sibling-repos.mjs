import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const DENY_REASON =
  'Blocked: ../arma3-sg2-story and ../arma3-sg2-portal are read-only (AGENTS.md rule 1).';

const __filename = fileURLToPath(import.meta.url);
const DEFAULT_REPO_ROOT = path.resolve(path.dirname(__filename), '../..');

const PATH_ARG_KEY_RE = /^(Path|TargetFile|AbsolutePath|FilePath|file_path|path)$/i;
const WRITE_TOOL_NAME_RE = /(write|edit|replace|create|delete|move)/i;
const WRITE_ARG_KEY_RE = /^(Content|Replacement|CodeContent)$/i;

const READ_ONLY_COMMANDS = new Set([
  'cat',
  'less',
  'head',
  'tail',
  'ls',
  'wc',
  'diff',
  'cmp',
  'grep',
  'rg',
  'stat',
  'realpath',
  'sha256sum',
  'jq',
]);

const SHELL_OR_INTERPRETER_COMMANDS = new Set([
  'sh',
  'bash',
  'zsh',
  'dash',
  'ksh',
  'node',
  'npm',
  'npx',
  'python',
  'python3',
  'perl',
  'ruby',
]);

const GIT_READ_ONLY_SUBCOMMANDS = new Set([
  'status',
  'log',
  'diff',
  'show',
  'rev-parse',
  'ls-files',
  'blame',
]);

const GIT_GLOBAL_OPTIONS_WITH_ARG = new Set([
  '-C',
  '-c',
  '--git-dir',
  '--work-tree',
  '--exec-path',
  '--namespace',
  '--super-prefix',
  '--config-env',
]);

const FIND_MUTATING_FLAGS = new Set([
  '-delete',
  '-exec',
  '-execdir',
  '-ok',
  '-okdir',
  '-fprint',
  '-fprintf',
  '-fls',
]);

function safeRealpath(targetPath) {
  try {
    return fs.realpathSync(targetPath);
  } catch {
    return null;
  }
}

function resolveWithExistingAncestorRealpath(absPath) {
  const parts = [];
  let cursor = absPath;
  while (!fs.existsSync(cursor)) {
    const parent = path.dirname(cursor);
    if (parent === cursor) return null;
    parts.unshift(path.basename(cursor));
    cursor = parent;
  }
  const realBase = safeRealpath(cursor);
  if (!realBase) return null;
  return parts.length > 0 ? path.join(realBase, ...parts) : realBase;
}

function buildSiblingRoots(repoRoot) {
  const roots = [];
  for (const name of ['arma3-sg2-story', 'arma3-sg2-portal']) {
    const resolved = path.resolve(repoRoot, '..', name);
    const real = safeRealpath(resolved);
    roots.push(resolved);
    if (real && real !== resolved) roots.push(real);
  }
  return roots;
}

function isAbsPathInsideRoots(absPath, roots) {
  for (const root of roots) {
    if (absPath === root || absPath.startsWith(root + path.sep)) {
      return true;
    }
  }
  return false;
}

function isPathInsideSibling(rawPath, baseDirs, siblingRoots) {
  if (typeof rawPath !== 'string' || rawPath.length === 0) return false;
  const cleaned = rawPath.startsWith('~/') ? path.join(os.homedir(), rawPath.slice(2)) : rawPath;
  for (const baseDir of baseDirs) {
    if (!baseDir) continue;
    const resolved = path.resolve(baseDir, cleaned);
    if (isAbsPathInsideRoots(resolved, siblingRoots)) return true;
    const realResolved = resolveWithExistingAncestorRealpath(resolved);
    if (realResolved && isAbsPathInsideRoots(realResolved, siblingRoots)) return true;
  }
  return false;
}

function splitShellSegments(commandLine) {
  const segments = [];
  let current = '';
  let inSingle = false;
  let inDouble = false;
  let escaped = false;
  let subshellDepth = 0;

  const pushSegment = (operator) => {
    const trimmed = current.trim();
    if (trimmed) {
      segments.push({ text: trimmed, operator });
    }
    current = '';
  };

  for (let i = 0; i < commandLine.length; i += 1) {
    const ch = commandLine[i];
    const next = commandLine[i + 1];

    if (escaped) {
      current += ch;
      escaped = false;
      continue;
    }

    if (ch === '\\' && !inSingle) {
      current += ch;
      escaped = true;
      continue;
    }

    if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
      current += ch;
      continue;
    }

    if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
      current += ch;
      continue;
    }

    if (inSingle || inDouble) {
      current += ch;
      continue;
    }

    if (ch === '$' && next === '(') {
      subshellDepth += 1;
      current += '$(';
      i += 1;
      continue;
    }

    if (ch === ')' && subshellDepth > 0) {
      subshellDepth -= 1;
      current += ch;
      continue;
    }

    if (subshellDepth === 0 && (ch === '(' || ch === ')')) {
      pushSegment(';');
      continue;
    }

    if ((ch === '&' && next === '&') || (ch === '|' && next === '|')) {
      pushSegment(ch + next);
      i += 1;
      continue;
    }

    if (ch === ';' || ch === '|' || ch === '\n') {
      pushSegment(ch);
      continue;
    }

    current += ch;
  }

  pushSegment('');
  return segments;
}

function tokenizeSegment(segmentText) {
  const tokens = [];
  const redirectTargets = [];
  let i = 0;
  const len = segmentText.length;

  const skipWhitespace = () => {
    while (i < len && /\s/.test(segmentText[i])) i += 1;
  };

  const readWord = () => {
    let word = '';
    let inSingle = false;
    let inDouble = false;
    let escaped = false;

    while (i < len) {
      const ch = segmentText[i];
      if (escaped) {
        word += ch;
        escaped = false;
        i += 1;
        continue;
      }
      if (ch === '\\' && !inSingle) {
        escaped = true;
        i += 1;
        continue;
      }
      if (ch === "'" && !inDouble) {
        inSingle = !inSingle;
        i += 1;
        continue;
      }
      if (ch === '"' && !inSingle) {
        inDouble = !inDouble;
        i += 1;
        continue;
      }
      if (!inSingle && !inDouble) {
        if (/\s/.test(ch)) break;
        if (ch === '>') break;
      }
      word += ch;
      i += 1;
    }
    return word;
  };

  while (i < len) {
    skipWhitespace();
    if (i >= len) break;

    const rest = segmentText.slice(i);
    const redirMatch = rest.match(/^(?:[0-9]+|&)?>>?\|?/);
    if (redirMatch) {
      i += redirMatch[0].length;
      skipWhitespace();
      if (i < len) {
        const target = readWord();
        if (target && !target.startsWith('&')) {
          redirectTargets.push(target);
        }
      }
      continue;
    }

    const fdRedirPrefix = rest.match(/^([0-9]+|&)>(?!&)/);
    if (fdRedirPrefix) {
      i += fdRedirPrefix[0].length;
      skipWhitespace();
      if (i < len) {
        const target = readWord();
        if (target && !target.startsWith('&')) {
          redirectTargets.push(target);
        }
      }
      continue;
    }

    const word = readWord();
    if (word.length > 0) {
      tokens.push(word);
    }
  }

  return { tokens, redirectTargets };
}

function tokenReferencesSibling(token, baseDirs, siblingRoots) {
  if (isPathInsideSibling(token, baseDirs, siblingRoots)) return true;
  const eqIdx = token.indexOf('=');
  if (eqIdx > 0) {
    const rhs = token.slice(eqIdx + 1);
    if (isPathInsideSibling(rhs, baseDirs, siblingRoots)) return true;
  }
  if (token.startsWith('-C') && token.length > 2) {
    if (isPathInsideSibling(token.slice(2), baseDirs, siblingRoots)) return true;
  }
  return false;
}

function isAllowedGitCommand(args) {
  let i = 0;
  while (i < args.length) {
    const arg = args[i];
    if (arg === '--') {
      i += 1;
      break;
    }
    if (GIT_GLOBAL_OPTIONS_WITH_ARG.has(arg)) {
      i += 2;
      continue;
    }
    if (
      arg.startsWith('-C') ||
      arg.startsWith('-c') ||
      arg.startsWith('--git-dir=') ||
      arg.startsWith('--work-tree=') ||
      arg.startsWith('--exec-path=') ||
      arg.startsWith('--namespace=') ||
      arg.startsWith('--super-prefix=') ||
      arg.startsWith('--config-env=')
    ) {
      i += 1;
      continue;
    }
    if (arg.startsWith('-')) {
      i += 1;
      continue;
    }
    break;
  }

  if (i >= args.length) return false;
  const subcommand = args[i];
  const subArgs = args.slice(i + 1);

  if (GIT_READ_ONLY_SUBCOMMANDS.has(subcommand)) {
    if (subcommand === 'diff') {
      for (const a of subArgs) {
        if (a === '--output' || a.startsWith('--output=')) return false;
      }
    }
    return true;
  }

  if (subcommand === 'branch') {
    let hasQueryFlag = false;
    let hasPositional = false;
    for (let j = 0; j < subArgs.length; j += 1) {
      const a = subArgs[j];
      if (a === '--') break;
      if (
        a === '-d' ||
        a === '-D' ||
        a === '-m' ||
        a === '-M' ||
        a === '-c' ||
        a === '-C' ||
        a === '--delete' ||
        a === '--move' ||
        a === '--copy' ||
        a === '--edit-description' ||
        a === '--set-upstream-to' ||
        a.startsWith('--set-upstream-to=') ||
        a === '--unset-upstream' ||
        a === '-f' ||
        a === '--force'
      ) {
        return false;
      }
      if (/^-[^-]*[dDmMcCf]/.test(a)) {
        return false;
      }
      if (
        a === '-l' ||
        a === '--list' ||
        a === '-a' ||
        a === '--all' ||
        a === '-r' ||
        a === '--remotes' ||
        a === '--show-current' ||
        a === '--contains' ||
        a === '--merged' ||
        a === '--no-merged' ||
        a === '--points-at'
      ) {
        hasQueryFlag = true;
      } else if (!a.startsWith('-')) {
        hasPositional = true;
      }
    }
    if (hasPositional && !hasQueryFlag) return false;
    return true;
  }

  if (subcommand === 'remote') {
    for (const a of subArgs) {
      if (a === '-v' || a === '--verbose') continue;
      return false;
    }
    return subArgs.includes('-v') || subArgs.includes('--verbose') || subArgs.length === 0;
  }

  return false;
}

function isAllowedCopyLikeCommand(cmd, args, baseDirs, siblingRoots) {
  const positionals = [];
  let explicitTargetDir = null;
  let afterDoubleDash = false;

  const optionsWithArg =
    cmd === 'rsync'
      ? new Set(['-e', '--rsh', '--exclude', '--include', '--files-from', '--chown', '--chmod'])
      : new Set(['-t', '--target-directory', '-S', '--suffix', '-m', '--mode', '-o', '--owner', '-g', '--group']);

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (!afterDoubleDash && arg === '--') {
      afterDoubleDash = true;
      continue;
    }
    if (!afterDoubleDash && (arg === '-t' || arg === '--target-directory')) {
      explicitTargetDir = args[i + 1] ?? '';
      i += 1;
      continue;
    }
    if (!afterDoubleDash && arg.startsWith('--target-directory=')) {
      explicitTargetDir = arg.slice('--target-directory='.length);
      continue;
    }
    if (!afterDoubleDash && optionsWithArg.has(arg)) {
      i += 1;
      continue;
    }
    if (!afterDoubleDash && arg.startsWith('-') && arg.length > 1) {
      continue;
    }
    positionals.push(arg);
  }

  if (explicitTargetDir !== null) {
    return !isPathInsideSibling(explicitTargetDir, baseDirs, siblingRoots);
  }
  if (positionals.length === 0) {
    return !isPathInsideSibling('.', baseDirs, siblingRoots);
  }
  const dest = positionals[positionals.length - 1];
  return !isPathInsideSibling(dest, baseDirs, siblingRoots);
}

function isAllowedFindCommand(args) {
  for (const arg of args) {
    if (FIND_MUTATING_FLAGS.has(arg)) return false;
  }
  return true;
}

function isAllowedSedCommand(args) {
  for (const arg of args) {
    if (arg === '--') break;
    if (arg === '-i' || arg.startsWith('--in-place')) return false;
    if (/^-[^-]*i/.test(arg)) return false;
  }
  return true;
}

function evaluateCommandLine(commandLine, { repoRoot, cwd, siblingRoots }) {
  const segments = splitShellSegments(commandLine);
  let effectiveCwd = cwd || repoRoot;
  let prevCwd = effectiveCwd;

  for (const seg of segments) {
    const { tokens, redirectTargets } = tokenizeSegment(seg.text);
    const baseDirs = [...new Set([effectiveCwd, repoRoot].filter(Boolean))];

    for (const target of redirectTargets) {
      if (isPathInsideSibling(target, baseDirs, siblingRoots)) {
        return { decision: 'deny', reason: DENY_REASON };
      }
    }

    if (tokens.length === 0) continue;

    let cmdStart = 0;
    while (cmdStart < tokens.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(tokens[cmdStart])) {
      cmdStart += 1;
    }
    const cmdTokens = tokens.slice(cmdStart);
    if (cmdTokens.length === 0) continue;

    const cmd = path.posix.basename(cmdTokens[0]);
    const cmdArgs = cmdTokens.slice(1);

    if (cmd === 'cd') {
      const targetDir = cmdArgs[0];
      let nextCwd = effectiveCwd;
      if (!targetDir) {
        nextCwd = os.homedir();
      } else if (targetDir === '-') {
        nextCwd = prevCwd;
      } else {
        nextCwd = path.resolve(effectiveCwd, targetDir);
      }
      if (seg.operator !== '|') {
        prevCwd = effectiveCwd;
        effectiveCwd = nextCwd;
      }
      continue;
    }

    const cwdInSibling = isPathInsideSibling(effectiveCwd, [effectiveCwd], siblingRoots);
    const tokenInSibling = tokens.some((tok) => tokenReferencesSibling(tok, baseDirs, siblingRoots));
    const interpreterSiblingPath =
      SHELL_OR_INTERPRETER_COMMANDS.has(cmd) &&
      tokens.some((tok) => /(?:^|[\s"'=/])(?:\.\.\/|\/[^\s]*\/)?arma3-sg2-(?:story|portal)(?:\/|[\s"']|$)/.test(tok));

    const siblingTouching = cwdInSibling || tokenInSibling || interpreterSiblingPath;
    if (!siblingTouching) continue;

    if (cmd === 'cp' || cmd === 'rsync' || cmd === 'install') {
      if (!isAllowedCopyLikeCommand(cmd, cmdArgs, baseDirs, siblingRoots)) {
        return { decision: 'deny', reason: DENY_REASON };
      }
      continue;
    }

    if (cmd === 'git') {
      if (!isAllowedGitCommand(cmdArgs)) {
        return { decision: 'deny', reason: DENY_REASON };
      }
      continue;
    }

    if (READ_ONLY_COMMANDS.has(cmd)) {
      continue;
    }

    if (cmd === 'find') {
      if (!isAllowedFindCommand(cmdArgs)) {
        return { decision: 'deny', reason: DENY_REASON };
      }
      continue;
    }

    if (cmd === 'sed') {
      if (!isAllowedSedCommand(cmdArgs)) {
        return { decision: 'deny', reason: DENY_REASON };
      }
      continue;
    }

    return { decision: 'deny', reason: DENY_REASON };
  }

  return null;
}

export function evaluateToolCall(toolCall, options = {}) {
  if (!toolCall || typeof toolCall !== 'object') return null;

  const repoRoot = options.repoRoot ? path.resolve(options.repoRoot) : DEFAULT_REPO_ROOT;
  const cwd = options.cwd ? path.resolve(options.cwd) : repoRoot;
  const siblingRoots = buildSiblingRoots(repoRoot);
  const baseDirs = [...new Set([cwd, repoRoot].filter(Boolean))];

  const toolName = typeof toolCall.name === 'string' ? toolCall.name : '';
  const args = toolCall.args && typeof toolCall.args === 'object' ? toolCall.args : {};

  const hasWriteArgKey = Object.keys(args).some((key) => WRITE_ARG_KEY_RE.test(key));
  const looksLikeWriteTool = WRITE_TOOL_NAME_RE.test(toolName) || hasWriteArgKey;

  if (looksLikeWriteTool) {
    for (const [key, val] of Object.entries(args)) {
      if (PATH_ARG_KEY_RE.test(key) && typeof val === 'string') {
        if (isPathInsideSibling(val, baseDirs, siblingRoots)) {
          return { decision: 'deny', reason: DENY_REASON };
        }
      }
    }
  }

  const commandLine =
    typeof args.CommandLine === 'string'
      ? args.CommandLine
      : typeof args.command === 'string'
        ? args.command
        : null;

  if (commandLine) {
    return evaluateCommandLine(commandLine, { repoRoot, cwd, siblingRoots });
  }

  return null;
}

function isDirectExecution() {
  if (!process.argv[1]) return false;
  const argvReal = safeRealpath(process.argv[1]) ?? path.resolve(process.argv[1]);
  const selfReal = safeRealpath(__filename) ?? __filename;
  return argvReal === selfReal;
}

// Antigravity treats `{}` (missing decision) as a DENY. Pass-through must print
// nothing at all; only an explicit deny prints JSON. Never print "allow" (that
// would bypass the user's normal permission prompts).
async function main() {
  const chunks = [];
  for await (const chunk of process.stdin) {
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return;

  let payload;
  try {
    payload = JSON.parse(raw);
  } catch {
    return; // fail open: audit:gates still checks sibling repos are clean
  }

  const cwd = typeof payload?.cwd === 'string' && payload.cwd ? payload.cwd : DEFAULT_REPO_ROOT;
  const result = evaluateToolCall(payload?.toolCall, {
    repoRoot: DEFAULT_REPO_ROOT,
    cwd,
  });

  if (result?.decision === 'deny') {
    process.stdout.write(`${JSON.stringify(result)}\n`);
  }
}

if (isDirectExecution()) {
  main().catch(() => {
    // fail open: print nothing
  });
}
