import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { describe, it } from 'node:test';
import { DENY_REASON, evaluateToolCall } from '../scripts/hooks/guard-sibling-repos.mjs';
import { checkStagedFiles } from '../scripts/hooks/precommit-hygiene.mjs';

const REPO_ROOT = process.cwd();
const GUARD_SCRIPT = path.join(REPO_ROOT, 'scripts/hooks/guard-sibling-repos.mjs');

describe('guard-sibling-repos evaluateToolCall', () => {
  it('denies write_file into ../arma3-sg2-story/x.md', () => {
    const res = evaluateToolCall(
      { name: 'write_file', args: { Path: '../arma3-sg2-story/x.md', Content: 'hello' } },
      { repoRoot: REPO_ROOT, cwd: REPO_ROOT },
    );
    assert.deepEqual(res, { decision: 'deny', reason: DENY_REASON });
  });

  it('denies edit into ../arma3-sg2-portal even when cwd is .agents', () => {
    const res = evaluateToolCall(
      {
        name: 'edit_file',
        args: {
          TargetFile: '../arma3-sg2-portal/src/index.ts',
          Replacement: 'export const x = 1;',
        },
      },
      { repoRoot: REPO_ROOT, cwd: path.join(REPO_ROOT, '.agents') },
    );
    assert.deepEqual(res, { decision: 'deny', reason: DENY_REASON });
  });

  it('allows read (view_file) of a sibling file', () => {
    const res = evaluateToolCall(
      { name: 'view_file', args: { AbsolutePath: path.resolve(REPO_ROOT, '../arma3-sg2-story/CONTEXT.md') } },
      { repoRoot: REPO_ROOT, cwd: REPO_ROOT },
    );
    assert.equal(res, null);
  });

  it('allows write inside repo', () => {
    const res = evaluateToolCall(
      { name: 'write_file', args: { Path: 'src/compiler/example.ts', Content: 'export {};\n' } },
      { repoRoot: REPO_ROOT, cwd: REPO_ROOT },
    );
    assert.equal(res, null);
  });

  it('denies git -C ../arma3-sg2-story commit -m x', () => {
    const res = evaluateToolCall(
      { name: 'run_command', args: { CommandLine: 'git -C ../arma3-sg2-story commit -m x' } },
      { repoRoot: REPO_ROOT, cwd: REPO_ROOT },
    );
    assert.deepEqual(res, { decision: 'deny', reason: DENY_REASON });
  });

  it('denies cd ../arma3-sg2-portal && git push', () => {
    const res = evaluateToolCall(
      { name: 'run_command', args: { CommandLine: 'cd ../arma3-sg2-portal && git push' } },
      { repoRoot: REPO_ROOT, cwd: REPO_ROOT },
    );
    assert.deepEqual(res, { decision: 'deny', reason: DENY_REASON });
  });

  it('denies echo hi > ../arma3-sg2-story/a.txt', () => {
    const res = evaluateToolCall(
      { name: 'run_command', args: { CommandLine: 'echo hi > ../arma3-sg2-story/a.txt' } },
      { repoRoot: REPO_ROOT, cwd: REPO_ROOT },
    );
    assert.deepEqual(res, { decision: 'deny', reason: DENY_REASON });
  });

  it('denies rm -rf ../arma3-sg2-portal/dist', () => {
    const res = evaluateToolCall(
      { name: 'run_command', args: { CommandLine: 'rm -rf ../arma3-sg2-portal/dist' } },
      { repoRoot: REPO_ROOT, cwd: REPO_ROOT },
    );
    assert.deepEqual(res, { decision: 'deny', reason: DENY_REASON });
  });

  it('denies cp CONTEXT.md ../arma3-sg2-story/CONTEXT.md', () => {
    const res = evaluateToolCall(
      { name: 'run_command', args: { CommandLine: 'cp CONTEXT.md ../arma3-sg2-story/CONTEXT.md' } },
      { repoRoot: REPO_ROOT, cwd: REPO_ROOT },
    );
    assert.deepEqual(res, { decision: 'deny', reason: DENY_REASON });
  });

  it('allows cp ../arma3-sg2-story/CONTEXT.md CONTEXT.md', () => {
    const res = evaluateToolCall(
      { name: 'run_command', args: { CommandLine: 'cp ../arma3-sg2-story/CONTEXT.md CONTEXT.md' } },
      { repoRoot: REPO_ROOT, cwd: REPO_ROOT },
    );
    assert.equal(res, null);
  });

  it('allows rsync -a --delete ../arma3-sg2-story/docs/adr/ docs/adr/', () => {
    const res = evaluateToolCall(
      {
        name: 'run_command',
        args: { CommandLine: 'rsync -a --delete ../arma3-sg2-story/docs/adr/ docs/adr/' },
      },
      { repoRoot: REPO_ROOT, cwd: REPO_ROOT },
    );
    assert.equal(res, null);
  });

  it('allows diff -u CONTEXT.md ../arma3-sg2-story/CONTEXT.md', () => {
    const res = evaluateToolCall(
      { name: 'run_command', args: { CommandLine: 'diff -u CONTEXT.md ../arma3-sg2-story/CONTEXT.md' } },
      { repoRoot: REPO_ROOT, cwd: REPO_ROOT },
    );
    assert.equal(res, null);
  });

  it('allows git -C ../arma3-sg2-story status -s', () => {
    const res = evaluateToolCall(
      { name: 'run_command', args: { CommandLine: 'git -C ../arma3-sg2-story status -s' } },
      { repoRoot: REPO_ROOT, cwd: REPO_ROOT },
    );
    assert.equal(res, null);
  });

  it('allows npm run check', () => {
    const res = evaluateToolCall(
      { name: 'run_command', args: { CommandLine: 'npm run check' } },
      { repoRoot: REPO_ROOT, cwd: REPO_ROOT },
    );
    assert.equal(res, null);
  });

  it('allows read-only git branch/remote and denies mutating flags or tee/sed -i/find -delete', () => {
    assert.equal(
      evaluateToolCall(
        { name: 'run_command', args: { command: 'git -C ../arma3-sg2-story branch -a' } },
        { repoRoot: REPO_ROOT, cwd: REPO_ROOT },
      ),
      null,
    );
    assert.equal(
      evaluateToolCall(
        { name: 'run_command', args: { command: 'git -C ../arma3-sg2-story remote -v' } },
        { repoRoot: REPO_ROOT, cwd: REPO_ROOT },
      ),
      null,
    );
    assert.deepEqual(
      evaluateToolCall(
        { name: 'run_command', args: { command: 'git -C ../arma3-sg2-story branch -d old' } },
        { repoRoot: REPO_ROOT, cwd: REPO_ROOT },
      ),
      { decision: 'deny', reason: DENY_REASON },
    );
    assert.deepEqual(
      evaluateToolCall(
        { name: 'run_command', args: { command: 'echo hi | tee ../arma3-sg2-story/a.txt' } },
        { repoRoot: REPO_ROOT, cwd: REPO_ROOT },
      ),
      { decision: 'deny', reason: DENY_REASON },
    );
    assert.deepEqual(
      evaluateToolCall(
        { name: 'run_command', args: { command: "sed -i 's/a/b/' ../arma3-sg2-story/CONTEXT.md" } },
        { repoRoot: REPO_ROOT, cwd: REPO_ROOT },
      ),
      { decision: 'deny', reason: DENY_REASON },
    );
    assert.deepEqual(
      evaluateToolCall(
        { name: 'run_command', args: { command: 'find ../arma3-sg2-story -name "*.tmp" -delete' } },
        { repoRoot: REPO_ROOT, cwd: REPO_ROOT },
      ),
      { decision: 'deny', reason: DENY_REASON },
    );
    assert.equal(
      evaluateToolCall(
        { name: 'run_command', args: { command: 'find ../arma3-sg2-story -maxdepth 1 -type f' } },
        { repoRoot: REPO_ROOT, cwd: REPO_ROOT },
      ),
      null,
    );
  });
});

describe('guard-sibling-repos CLI stdin/stdout contract', () => {
  it('prints nothing for a benign call (Antigravity treats {} as deny) and deny JSON for a sibling write', () => {
    const benignOut = execFileSync('node', [GUARD_SCRIPT], {
      input: JSON.stringify({ toolCall: { name: 'run_command', args: { CommandLine: 'ls' } } }),
      encoding: 'utf8',
    });
    assert.equal(benignOut, '');

    const denyOut = execFileSync('node', [GUARD_SCRIPT], {
      input: JSON.stringify({
        toolCall: {
          name: 'write_file',
          args: { Path: '../arma3-sg2-story/x.md', Content: 'nope' },
        },
        cwd: REPO_ROOT,
      }),
      encoding: 'utf8',
    });
    assert.deepEqual(JSON.parse(denyOut), { decision: 'deny', reason: DENY_REASON });
  });
});

describe('precommit-hygiene checkStagedFiles', () => {
  it('flags .yml files, build/ paths, .sg2-vault/.env, and em-dashes while passing clean files', () => {
    const ymlViolations = checkStagedFiles([{ path: '.github/workflows/ci.yml', content: 'name: ci\n' }]);
    assert.equal(ymlViolations.length, 1);
    assert.equal(ymlViolations[0].rule, 'Strict .yaml Extension');

    const buildViolations = checkStagedFiles([{ path: 'build/missions/ep00/mission.sqm', content: '' }]);
    assert.equal(buildViolations.length, 1);
    assert.equal(buildViolations[0].rule, 'No Generated Build Commits');

    const secretViolations = checkStagedFiles([
      { path: '.sg2-vault/cache.json', content: '{}' },
      { path: '.env', content: 'OPENAI_API_KEY=secret\n' },
    ]);
    assert.equal(secretViolations.length, 2);

    const emDashChar = '\u2014';
    const emDashEntity = '&' + 'mdash;';
    const emDashViolations = checkStagedFiles([
      { path: 'src/compiler/note.ts', content: `// bad ${emDashChar} dash\n` },
      { path: 'docs/note.md', content: `bad ${emDashEntity} entity\n` },
    ]);
    assert.equal(emDashViolations.length, 2);
    assert.ok(emDashViolations.every((v) => v.rule === 'Zero Em-Dashes'));

    const cleanViolations = checkStagedFiles([
      { path: 'src/compiler/clean.ts', content: 'export const ok = "clean - hyphen";\n' },
      { path: 'example.env', content: 'OPENAI_API_KEY=\n' },
    ]);
    assert.deepEqual(cleanViolations, []);
  });
});
