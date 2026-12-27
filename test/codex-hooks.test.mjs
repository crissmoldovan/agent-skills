import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { tempDir } from './helpers/temp-dir.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const INSTALLERS = {
  release: ['adapters/claude-code/install-release-notes-gate.mjs', ['--mode', 'block'], ['PreToolUse']],
  progress: ['adapters/claude-code/install-report-progress-gate.mjs', ['--mode', 'block'], ['Stop', 'SubagentStart', 'UserPromptSubmit']],
  freshness: ['skills/update-agent-skills/scripts/install-freshness-hook.mjs', [], ['SessionStart']],
  onboard: ['skills/onboard-project/scripts/install-check-hook.mjs', [], ['SessionStart']],
};

async function fixture() {
  const home = await tempDir('codex-hooks-');
  await mkdir(path.join(home, '.claude'), { recursive: true });
  await mkdir(path.join(home, '.codex'), { recursive: true });
  const env = { ...process.env, HOME: home, USERPROFILE: home, TMPDIR: home };
  for (const name of ['CODEX_HOME', 'AGENT_SKILLS_PROGRESS_GATE_DIR']) delete env[name];
  const file = path.join(home, '.codex', 'hooks.json');
  const run = (name, args = INSTALLERS[name][1], extra = {}) => spawnSync(process.execPath, [path.join(root, INSTALLERS[name][0]), '--agent', 'codex', ...args], { env: { ...env, ...extra }, encoding: 'utf8' });
  const hooks = () => JSON.parse(readFileSync(file, 'utf8')).hooks;
  const command = (event, matching) => hooks()[event].flatMap((group) => group.hooks).find((hook) => hook.command.includes(matching)).command;
  /** Runs a written hook the way Codex does: its command through a shell, the payload on stdin. */
  const fire = (event, matching, payload) => spawnSync('/bin/sh', ['-c', command(event, matching)], { env, input: JSON.stringify(payload), encoding: 'utf8' });
  return { home, env, file, run, hooks, fire };
}

// The payloads below are the fields Codex 0.180.0 sent (adapters/NOTES.md, addendum of 2026-12-27).
const common = { session_id: '01a2b5cd-5349-7de1-aec2-b8223b3a303f', transcript_path: null, model: 'a-model', permission_mode: 'default' };
const turn = { ...common, turn_id: '01a2b5cd-5777-74d1-aba8-315b7e8361bd' };

test('each installer writes its hook into Codex\'s hooks.json, and nothing for Claude Code', async () => {
  const f = await fixture();
  await writeFile(f.file, JSON.stringify({ hooks: { Stop: [{ hooks: [{ type: 'command', command: 'true', timeout: 3 }] }] } }));
  for (const [name, [, , events]] of Object.entries(INSTALLERS)) {
    const result = f.run(name);
    assert.equal(result.status, 0, `${name}: ${result.stderr}`);
    assert.match(result.stdout, /CODEX DOES NOT RUN THIS UNTIL YOU APPROVE IT/, name);
    // A plain --remove takes out Claude Code's hook, so nothing printed for Codex may advise one.
    for (const [advice] of result.stdout.matchAll(/(?:[^\s]+\s+){0,3}--remove(?:\s+[^\s]+){0,2}/g)) assert.match(advice, /--agent codex/, `${name}: ${advice}`);
    for (const event of events) assert.ok(f.hooks()[event], `${name}: no ${event}`);
  }
  assert.equal(existsSync(path.join(f.home, '.claude', 'settings.json')), false);
  assert.deepEqual(f.hooks().Stop[0], { hooks: [{ type: 'command', command: 'true', timeout: 3 }] }, 'a hook that was there is untouched and first');
  // Codex's Stop carries no list of background work, so nothing is written for a resume to protect, and
  // it has neither tool the other arming hooks read.
  assert.equal(JSON.stringify(f.hooks().SessionStart).includes('report-progress-gate'), false);
  assert.equal(f.hooks().PostToolUse, undefined);

  const before = readFileSync(f.file, 'utf8');
  for (const name of Object.keys(INSTALLERS)) assert.equal(f.run(name).status, 0);
  const count = (text) => (text.match(/"command":/g) ?? []).length;
  assert.equal(count(readFileSync(f.file, 'utf8')), count(before), 'a second run stacked a copy');

  for (const name of Object.keys(INSTALLERS)) assert.equal(f.run(name, ['--remove']).status, 0, name);
  assert.deepEqual(f.hooks(), { Stop: [{ hooks: [{ type: 'command', command: 'true', timeout: 3 }] }] });
});

test('CODEX_HOME says where the file is, and an unknown agent is refused before anything is written', async () => {
  const f = await fixture();
  const elsewhere = path.join(f.home, 'other');
  for (const name of Object.keys(INSTALLERS)) {
    assert.equal(f.run(name, undefined, { CODEX_HOME: elsewhere }).status, 0, name);
    const wrong = spawnSync(process.execPath, [path.join(root, INSTALLERS[name][0]), '--agent', 'cursor'], { env: f.env, encoding: 'utf8' });
    assert.equal(wrong.status, 1, name);
    assert.match(wrong.stderr, /--agent must be/, name);
  }
  assert.ok(existsSync(path.join(elsewhere, 'hooks.json')));
  assert.equal(existsSync(f.file), false);
});

test('what Codex cannot do is refused, not written as a hook that does nothing', async () => {
  const f = await fixture();
  for (const [name, args, says] of [
    ['freshness', ['--mode', 'auto'], /Claude Code only/],
    ['progress', ['--coverage', '1'], /Agent tool, which Codex does not have/],
    ['progress', ['--skills', 'codex'], /Skill tool, which Codex does not have/],
  ]) {
    const result = f.run(name, args);
    assert.equal(result.status, 1, args.join(' '));
    assert.match(result.stderr, says);
  }
  assert.equal(existsSync(f.file), false);
});

test('the release gate refuses in Codex, looks in the command\'s own folder, and warns in observe mode', async () => {
  const f = await fixture();
  const repo = path.join(f.home, 'repo');
  await mkdir(path.join(repo, 'pkg'), { recursive: true });
  assert.equal(spawnSync('git', ['init', '-q', repo]).status, 0);
  await writeFile(path.join(repo, 'pkg', 'package.json'), '{"name":"a","version":"1.0.1"}');
  await writeFile(path.join(repo, 'pkg', 'CHANGELOG.md'), '# Changelog\n\n## 1.0.0\n');
  // Codex puts the folder a command runs in into the payload's cwd, not into the command.
  const payload = (command) => ({ ...turn, cwd: path.join(repo, 'pkg'), hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command }, tool_use_id: 'exec-1' });
  f.run('release');
  const refused = f.fire('PreToolUse', 'release-notes-gate', payload('npm publish'));
  assert.equal(JSON.parse(refused.stdout).hookSpecificOutput.permissionDecision, 'deny');
  assert.match(refused.stdout, /1\.0\.1/);
  assert.equal(f.fire('PreToolUse', 'release-notes-gate', payload('ls')).stdout, '');

  f.run('release', ['--mode', 'observe']);
  const seen = f.fire('PreToolUse', 'release-notes-gate', payload('npm publish'));
  assert.equal(seen.status, 0);
  assert.deepEqual(Object.keys(JSON.parse(seen.stdout)), ['systemMessage'], 'observe mode decides something');
  assert.match(JSON.parse(seen.stdout).systemMessage, /would have refused/);
  // Claude Code sends no turn_id, and what this gate prints there is unchanged.
  const { turn_id: _turn, ...claude } = payload('npm publish');
  assert.equal(f.fire('PreToolUse', 'release-notes-gate', claude).stdout, '');
});

test('the progress gate holds a Codex turn that started a subagent, once, and again in the next turn', async () => {
  const f = await fixture();
  f.run('progress');
  const gate = 'report-progress-gate';
  const stop = (message, active = false) => f.fire('Stop', gate, { ...turn, cwd: f.home, hook_event_name: 'Stop', stop_hook_active: active, last_assistant_message: message }).stdout;
  const prompt = () => f.fire('UserPromptSubmit', gate, { ...turn, cwd: f.home, hook_event_name: 'UserPromptSubmit', prompt: 'go' });
  const child = () => f.fire('SubagentStart', gate, { ...turn, cwd: f.home, hook_event_name: 'SubagentStart', agent_id: 'c1', agent_type: 'default' });

  assert.equal(prompt().stdout, '');
  assert.equal(stop('391'), '', 'a turn with no subagent was held');
  assert.equal(child().stdout, '');
  assert.equal(JSON.parse(stop('391')).decision, 'block');
  assert.equal(stop('391', true), '', 'held twice in one turn');
  prompt();
  child();
  assert.equal(JSON.parse(stop('391')).decision, 'block', 'the next turn can be held again');
  prompt();
  child();
  assert.equal(stop('**Done:** 1 answer, 391.\n\n**Running:** None.\n\n**Next:** Nothing remains.'), '', 'a report was refused');

  f.run('progress', ['--mode', 'observe']);
  prompt();
  child();
  const seen = JSON.parse(stop('391'));
  assert.deepEqual(Object.keys(seen), ['systemMessage']);
});

test('the two session-start checks answer Codex in the envelope it reads', async () => {
  const f = await fixture();
  const repo = path.join(f.home, 'repo');
  await mkdir(repo, { recursive: true });
  assert.equal(spawnSync('git', ['init', '-q', repo]).status, 0);
  await writeFile(path.join(repo, 'README.md'), '# r\n');
  f.run('onboard');
  const start = { ...common, cwd: repo, hook_event_name: 'SessionStart', source: 'startup' };
  const said = JSON.parse(f.fire('SessionStart', 'onboard.mjs', start).stdout);
  assert.equal(said.hookSpecificOutput.hookEventName, 'SessionStart');
  assert.match(said.hookSpecificOutput.additionalContext, /no skills profile/);
  f.run('freshness');
  assert.match(f.hooks().SessionStart.flatMap((group) => group.hooks).find((hook) => hook.command.includes('check-pack-freshness')).command, /--hook$/);
});
