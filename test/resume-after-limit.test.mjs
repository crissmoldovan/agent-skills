import assert from 'node:assert/strict';
import { mkdir, readFile, utimes, writeFile } from 'node:fs/promises';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import test from 'node:test';

import { availableAt, covered, effectiveGraceMs, evaluate, foldDetection, pickDue } from '../skills/resume-after-limit/scripts/decide.mjs';
import { askBoard, boardSetting, loopbackUrl } from '../skills/resume-after-limit/scripts/board.mjs';
import { inboxLines, permissionFlags, postToInbox, readPeerToken, resumeEnv, resumeInBackground } from '../skills/resume-after-limit/scripts/deliver.mjs';
import { accountFile, classifyEntry, currentAccount, findLimited, lastMainEntry, lastPermissionMode, liveSessions, permissionModeOf, sessionProgress } from '../skills/resume-after-limit/scripts/detect.mjs';
import { LABEL, MARKER, cronLine, editCrontab, install, launchdPlist, systemdQuote, systemdUnits } from '../skills/resume-after-limit/scripts/install-scheduler.mjs';
import { keychainService, probeUsage, windowOpen } from '../skills/resume-after-limit/scripts/quota.mjs';
import { main, renderStatus, statusData, tick } from '../skills/resume-after-limit/scripts/resume.mjs';
import { acquireLock, defaultConfig, loadConfig, loadRecords, paths, saveConfig, saveRecord } from '../skills/resume-after-limit/scripts/state.mjs';
import { tempDir } from './helpers/temp-dir.mjs';

/**
 * The fixtures are synthetic, built here in code. The limit entry copies the shape OBSERVED on
 * Claude Code 2.1.281 to 2.1.295 (skills/resume-after-limit/references/evidence.md) with every id,
 * path and time invented.
 */
const SID = '11111111-2222-4333-8444-555555555555';
const SID2 = '66666666-7777-4888-9999-aaaaaaaaaaaa';
const SID3 = 'bbbbbbbb-cccc-4ddd-8eee-ffffffffffff';
const HOUR = 60 * 60 * 1000;
const MIN = 60 * 1000;
const T0 = Date.parse('2026-10-10T10:00:00.000Z');

function limitEntry({ at = T0, resetsAt = T0 + 4 * HOUR, type = 'five_hour', uuid = 'limit-1', sidechain = false } = {}) {
  return {
    parentUuid: 'p', isSidechain: sidechain, type: 'assistant', uuid, timestamp: new Date(at).toISOString(),
    message: { model: '<synthetic>', role: 'assistant', stop_reason: 'stop_sequence', content: [{ type: 'text', text: "You've hit your session limit · resets 2pm (UTC)" }] },
    apiErrorParams: { rate_limit_info: { status: 'rejected', resetsAt: resetsAt / 1000, rateLimitType: type } },
    quotaLimits: { status: 'rejected', resetsAt: resetsAt / 1000, unifiedRateLimitFallbackAvailable: false, rateLimitType: type, overageStatus: 'rejected', overageDisabledReason: 'org_level_disabled', isUsingOverage: false },
    error: 'rate_limit', isApiErrorMessage: true, apiErrorStatus: 429, entrypoint: 'claude-vscode', cwd: '/srv/example/repo', sessionId: SID, version: '2.1.294',
  };
}

function userEntry(text, at, extra = {}) {
  return { type: 'user', uuid: `u-${at}`, timestamp: new Date(at).toISOString(), isSidechain: false, message: { role: 'user', content: text }, ...extra };
}

const jsonl = (...entries) => `${entries.map((e) => (typeof e === 'string' ? e : JSON.stringify(e))).join('\n')}\n`;

async function configDirWith(transcripts) {
  const dir = await tempDir('ral-config-');
  const project = path.join(dir, 'projects', '-srv-example-repo');
  await mkdir(path.join(project, SID, 'subagents'), { recursive: true });
  for (const [sessionId, text, mtime] of transcripts) {
    const file = path.join(project, `${sessionId}.jsonl`);
    await writeFile(file, text);
    if (mtime) await utimes(file, mtime / 1000, mtime / 1000);
  }
  return dir;
}

// ---------------------------------------------------------------------------------------------
// Detection

test('a rejected quotaLimits entry is a limit; a server throttle with the same error is not', () => {
  assert.deepEqual(classifyEntry(limitEntry()), { kind: 'limit', resetsAt: T0 + 4 * HOUR, rateLimitType: 'five_hour' });
  const throttle = { type: 'assistant', isApiErrorMessage: true, error: 'rate_limit', apiErrorStatus: 429, message: { content: [{ type: 'text', text: 'API Error: Server is temporarily limiting requests (not your usage limit)' }] } };
  assert.deepEqual(classifyEntry(throttle), { kind: 'none' });
  const allowed = limitEntry();
  allowed.quotaLimits.status = 'allowed';
  delete allowed.apiErrorParams;
  assert.notEqual(classifyEntry(allowed).kind, 'limit');
});

test('the older epoch format is a limit, and limit wording without a reset time is unparsed', () => {
  const old = { type: 'assistant', isApiErrorMessage: true, message: { content: [{ type: 'text', text: 'Claude AI usage limit reached|1753484400' }] } };
  assert.deepEqual(classifyEntry(old), { kind: 'limit', resetsAt: 1753484400000, rateLimitType: 'unknown' });
  const words = { type: 'assistant', isApiErrorMessage: true, message: { content: [{ type: 'text', text: "You've hit your limit · resets 3pm (UTC)" }] } };
  assert.deepEqual(classifyEntry(words), { kind: 'unparsed' });
  assert.equal(classifyEntry({ ...limitEntry(), isApiErrorMessage: false }).kind, 'none');
});

test('the last main-chain entry skips subagents, other record types and broken lines', () => {
  const text = jsonl(userEntry('go', T0 - HOUR), limitEntry(), { type: 'system', subtype: 'x' }, userEntry('sub', T0 + MIN, { isSidechain: true }), '{not json');
  assert.equal(lastMainEntry(text).uuid, 'limit-1');
});

test('findLimited finds a stopped session, and not one that moved on, a subagent, or an old one', async () => {
  const dir = await configDirWith([
    [SID, jsonl(userEntry('work', T0 - HOUR), limitEntry())],
    [SID2, jsonl(limitEntry({ uuid: 'other' }), userEntry('continue', T0 + 5 * HOUR))],
    [SID3, jsonl(limitEntry({ uuid: 'old' })), T0 - 48 * HOUR],
  ]);
  await writeFile(path.join(dir, 'projects', '-srv-example-repo', SID, 'subagents', 'agent-a1.jsonl'), jsonl(limitEntry({ sidechain: true })));
  const found = await findLimited(dir, T0 - 24 * HOUR);
  assert.deepEqual(found.map((f) => f.sessionId), [SID]);
  assert.equal(found[0].resetsAt, T0 + 4 * HOUR);
  assert.equal(found[0].hitAt, T0);
  assert.equal(found[0].cwd, '/srv/example/repo');
});

test('sessionProgress tells a quiet session, an active one and a new limit apart', async () => {
  const dir = await configDirWith([[SID, jsonl(limitEntry())]]);
  const file = path.join(dir, 'projects', '-srv-example-repo', `${SID}.jsonl`);
  assert.equal((await sessionProgress(file, T0, 'limit-1')).state, 'quiet');
  await writeFile(file, jsonl(limitEntry(), userEntry('continue', T0 + 5 * HOUR)));
  assert.equal((await sessionProgress(file, T0 + 4 * HOUR, 'limit-1')).state, 'active');
  await writeFile(file, jsonl(limitEntry(), limitEntry({ uuid: 'limit-2', at: T0 + 5 * HOUR })));
  assert.equal((await sessionProgress(file, T0 + 4 * HOUR, 'limit-1')).state, 'limit');
  assert.equal((await sessionProgress(path.join(dir, 'gone.jsonl'), T0, null)).state, 'missing');
});

test('the account is read from the config directory, and the default directory keeps it beside itself', async () => {
  const home = await tempDir('ral-home-');
  await mkdir(path.join(home, '.claude'), { recursive: true });
  assert.equal(accountFile(path.join(home, '.claude'), home), path.join(home, '.claude.json'));
  assert.equal(accountFile(path.join(home, 'work-claude'), home), path.join(home, 'work-claude', '.claude.json'));
  await writeFile(path.join(home, '.claude.json'), JSON.stringify({ oauthAccount: { accountUuid: 'acct-a' } }));
  assert.equal(await currentAccount(path.join(home, '.claude'), home), 'acct-a');
  assert.equal(await currentAccount(path.join(home, 'nowhere'), home), null);
});

test('live sessions skip a dead pid and a reused one, and carry the socket and key paths', async () => {
  const dir = await tempDir('ral-sessions-');
  await mkdir(path.join(dir, 'sessions'));
  const key = `${'a'.repeat(64)}`;
  await writeFile(path.join(dir, 'sessions', '101.json'), JSON.stringify({ pid: 101, sessionId: SID, status: 'idle', messagingSocketPath: '/tmp/x.sock', procStart: '500' }));
  await writeFile(path.join(dir, 'sessions', `101.${key}.key`), '{}');
  await writeFile(path.join(dir, 'sessions', '102.json'), JSON.stringify({ pid: 102, sessionId: SID2, procStart: '500' }));
  await writeFile(path.join(dir, 'sessions', '103.json'), JSON.stringify({ pid: 103, sessionId: SID3, procStart: '500' }));
  const live = await liveSessions(dir, { alive: (pid) => pid !== 102, procStartOf: async (pid) => (pid === 103 ? '999' : '500') });
  assert.deepEqual(live.map((s) => s.sessionId), [SID]);
  assert.equal(live[0].socketPath, '/tmp/x.sock');
  assert.equal(live[0].keyPath, path.join(dir, 'sessions', `101.${key}.key`));
});

// ---------------------------------------------------------------------------------------------
// Decisions

const baseConfig = () => ({ ...defaultConfig(), mode: 'all' });
const detected = (extra = {}) => ({ sessionId: SID, configDir: '/c', transcriptPath: '/c/t.jsonl', kind: 'limit', resetsAt: T0 + 4 * HOUR, rateLimitType: 'five_hour', hitAt: T0, limitUuid: 'limit-1', cwd: '/srv/example/repo', ...extra });

test('a first limit parks; the same entry again changes nothing; a new one after delivery bounces', () => {
  const first = foldDetection(undefined, detected(), { now: T0, account: 'a', maxAttempts: 2 });
  assert.equal(first.record.state, 'parked');
  assert.equal(first.record.account, 'a');
  assert.equal(foldDetection(first.record, detected(), { now: T0 + MIN, account: 'a', maxAttempts: 2 }).changed, false);
  const delivered = { ...first.record, state: 'delivered', attempts: 1 };
  const bounce = foldDetection(delivered, detected({ limitUuid: 'limit-2', resetsAt: T0 + 9 * HOUR }), { now: T0 + 5 * HOUR, account: 'a', maxAttempts: 2 });
  assert.equal(bounce.bounced, true);
  assert.equal(bounce.record.state, 'parked');
  assert.equal(bounce.record.attempts, 1);
  const last = foldDetection({ ...delivered, attempts: 2 }, detected({ limitUuid: 'limit-3' }), { now: T0, account: 'a', maxAttempts: 2 });
  assert.equal(last.record.state, 'failed');
  assert.equal(foldDetection(undefined, detected({ kind: 'unparsed', resetsAt: null }), { now: T0, account: 'a', maxAttempts: 2 }).record.state, 'unparsed');
});

function parked(extra = {}) {
  return { ...foldDetection(undefined, detected(), { now: T0, account: 'a', maxAttempts: 2 }).record, ...extra };
}
const ctx = (extra = {}) => ({ now: T0, config: baseConfig(), isCovered: true, accountNow: 'a', probe: null, hold: null, ...extra });

test('a record waits for its reset plus a margin, then is due while the tick is on time', () => {
  assert.equal(evaluate(parked(), ctx({ now: T0 + 4 * HOUR })).state, 'parked');
  const due = evaluate(parked(), ctx({ now: T0 + 4 * HOUR + 5 * MIN }));
  assert.equal(due.state, 'due');
  assert.equal(due.availableAt, T0 + 4 * HOUR);
});

test('a tick that runs too late after the reset expires the record instead of resuming stale work', () => {
  const late = evaluate(parked(), ctx({ now: T0 + 4 * HOUR + 45 * MIN }));
  assert.equal(late.state, 'expired');
  assert.equal(late.reason, 'checked-too-late');
});

test('a weekly reset days away is outside the window and expires without resuming', () => {
  const weekly = parked({ resetsAt: T0 + 3 * 24 * HOUR, rateLimitType: 'seven_day' });
  assert.equal(evaluate(weekly, ctx({ now: T0 + HOUR })).state, 'parked');
  assert.equal(evaluate(weekly, ctx({ now: T0 + 6 * HOUR })).reason, 'dormant');
});

test('the default five-hour window admits every session-limit reset', () => {
  const edge = parked({ resetsAt: T0 + 5 * HOUR });
  assert.equal(evaluate(edge, ctx({ now: T0 + 5 * HOUR + 3 * MIN })).state, 'due');
  const config = { ...baseConfig(), maxDormancyHours: 4 };
  assert.equal(evaluate(edge, ctx({ now: T0 + 5 * HOUR + 3 * MIN, config })).state, 'expired');
  assert.equal(evaluate(edge, ctx({ now: T0 + 5 * HOUR + 3 * MIN, config: { ...config, lateGraceMinutes: 90 } })).reason, 'reset-beyond-window');
});

test('an account switch is the signal when probing is off, and needs an open window when it is on', () => {
  const weekly = parked({ resetsAt: T0 + 3 * 24 * HOUR, rateLimitType: 'seven_day' });
  const switched = evaluate(weekly, ctx({ now: T0 + HOUR, accountNow: 'b' }));
  assert.equal(switched.state, 'due');
  assert.equal(switched.accountChangeSeenAt, T0 + HOUR);
  const probing = { ...baseConfig(), probe: { enabled: true, everyMinutes: 60 } };
  assert.equal(evaluate(weekly, ctx({ now: T0 + HOUR, accountNow: 'b', config: probing, probe: { open: false, at: T0 + HOUR } })).state, 'parked');
  assert.equal(evaluate(weekly, ctx({ now: T0 + HOUR, accountNow: 'b', config: probing, probe: { open: true, at: T0 + HOUR } })).state, 'due');
});

test('an early reset seen by a probe makes a record due before its recorded reset', () => {
  const probing = { ...baseConfig(), probe: { enabled: true, everyMinutes: 60 } };
  assert.equal(evaluate(parked(), ctx({ now: T0 + 2 * HOUR, config: probing, probe: { open: true, at: T0 + 2 * HOUR } })).state, 'due');
});

test('a hold from a sibling bounce postpones availability; an uncovered record stays parked', () => {
  assert.equal(availableAt(parked(), { now: T0 + 4 * HOUR + 5 * MIN, hold: T0 + 9 * HOUR }), null);
  assert.equal(evaluate(parked(), ctx({ now: T0 + 4 * HOUR + 5 * MIN, isCovered: false })).state, 'parked');
});

test('coverage follows the mode, the watch list and the exclusions', () => {
  const sessions = { watched: [SID], excluded: [SID2] };
  assert.equal(covered(SID, 'selected', sessions), true);
  assert.equal(covered(SID3, 'selected', sessions), false);
  assert.equal(covered(SID3, 'all', sessions), true);
  assert.equal(covered(SID2, 'all', sessions), false);
  assert.equal(covered(SID, 'off', sessions), false);
});

test('due records go oldest first, a limited number per account per tick', () => {
  const records = [
    { sessionId: '1', state: 'due', hitAt: 3, account: 'a' },
    { sessionId: '2', state: 'due', hitAt: 1, account: 'a' },
    { sessionId: '3', state: 'due', hitAt: 2, account: 'a' },
    { sessionId: '4', state: 'due', hitAt: 4, account: 'b' },
    { sessionId: '5', state: 'parked', hitAt: 0, account: 'b' },
  ];
  assert.deepEqual(pickDue(records, 2).map((r) => r.sessionId), ['2', '3', '4']);
});

// ---------------------------------------------------------------------------------------------
// The tick, end to end, with the outside world replaced

async function harness({ config = {}, live = [], account = 'a', transcripts, board = { owner: null } } = {}) {
  const home = await tempDir('ral-state-');
  const p = paths(home);
  const configDir = await configDirWith(transcripts ?? [[SID, jsonl(userEntry('work', T0 - HOUR), limitEntry())]]);
  await saveConfig({ ...defaultConfig(), mode: 'all', observe: false, staggerSeconds: 0, configDirs: [configDir], paths: { scheduler: 'launchd', claude: '/usr/local/bin/claude' }, ...config }, p);
  const calls = { inbox: [], background: [], notify: [], board: [], live: 0 };
  let clock = T0 + 4 * HOUR + 5 * MIN;
  const deps = {
    now: () => clock,
    findLimited,
    sessionProgress,
    currentAccount: async () => account,
    liveSessions: async () => { calls.live += 1; return live; },
    permissionModeOf,
    askBoard: async (sessionId, options) => { calls.board.push({ sessionId, url: options?.url }); return board; },
    probeUsage: async () => ({ ok: false, reason: 'off' }),
    postToInbox: async (socket, payload) => { calls.inbox.push({ socket, payload }); return { ok: true }; },
    readPeerToken: async () => 'f'.repeat(32),
    resumeInBackground: async (args) => { calls.background.push(args); return { ok: true }; },
    notify: async (title, message) => { calls.notify.push(message); },
  };
  return { p, deps, calls, configDir, setNow: (ms) => { clock = ms; }, file: path.join(configDir, 'projects', '-srv-example-repo', `${SID}.jsonl`) };
}

test('observe mode logs what it would do and resumes nothing', async () => {
  const h = await harness({ config: { observe: true } });
  const summary = await tick({ p: h.p, deps: h.deps });
  assert.equal(summary.observed, 1);
  assert.equal(h.calls.background.length + h.calls.inbox.length, 0);
  const [record] = await loadRecords(h.p);
  assert.equal(record.state, 'observed');
  assert.equal(record.reason, 'would-resume-via-background');
  assert.match(await readFile(h.p.events, 'utf8'), /"event":"would-resume"/);
});

test('an exited session is resumed in the background, in its own directory, with no permission flag when its transcript names no mode', async () => {
  const h = await harness();
  const summary = await tick({ p: h.p, deps: h.deps });
  assert.equal(summary.delivered, 1);
  assert.deepEqual(h.calls.background, [{ claudePath: '/usr/local/bin/claude', sessionId: SID, prompt: defaultConfig().prompt, cwd: '/srv/example/repo', configDir: h.configDir, flags: [] }]);
  const [record] = await loadRecords(h.p);
  assert.equal(record.state, 'delivered');
  assert.equal(record.attempts, 1);
  // The next tick sees the session working and calls it confirmed.
  await writeFile(h.file, jsonl(limitEntry(), userEntry(defaultConfig().prompt, T0 + 4 * HOUR + 6 * MIN)));
  h.setNow(T0 + 4 * HOUR + 16 * MIN);
  assert.equal((await tick({ p: h.p, deps: h.deps })).confirmed, 1);
});

test('a live idle session gets the prompt on its inbox, authenticated with its peer token', async () => {
  const h = await harness({ live: [{ sessionId: SID, status: 'idle', socketPath: '/tmp/s.sock', keyPath: '/tmp/k.key' }] });
  await tick({ p: h.p, deps: h.deps });
  assert.equal(h.calls.background.length, 0);
  assert.equal(h.calls.inbox.length, 1);
  const [auth, message] = h.calls.inbox[0].payload.trim().split('\n').map((line) => JSON.parse(line));
  assert.deepEqual(auth, { type: 'auth', token: 'f'.repeat(32) });
  assert.deepEqual(message, { type: 'user', message: { role: 'user', content: defaultConfig().prompt } });
});

test('a live busy session is left alone: something already resumed it', async () => {
  const h = await harness({ live: [{ sessionId: SID, status: 'busy', socketPath: '/tmp/s.sock' }] });
  const summary = await tick({ p: h.p, deps: h.deps });
  assert.equal(summary.superseded, 1);
  assert.equal(h.calls.inbox.length, 0);
});

test('a session that hits the limit again after a resume is re-parked once, then given up on', async () => {
  const h = await harness();
  await tick({ p: h.p, deps: h.deps });
  await writeFile(h.file, jsonl(limitEntry(), userEntry('continue', T0 + 4 * HOUR + 6 * MIN), limitEntry({ uuid: 'limit-2', at: T0 + 4 * HOUR + 7 * MIN, resetsAt: T0 + 4 * HOUR + 30 * MIN })));
  h.setNow(T0 + 4 * HOUR + 16 * MIN);
  const second = await tick({ p: h.p, deps: h.deps });
  assert.equal(second.bounced, 1);
  let [record] = await loadRecords(h.p);
  assert.equal(record.state, 'parked');
  h.setNow(T0 + 4 * HOUR + 35 * MIN);
  await tick({ p: h.p, deps: h.deps });
  [record] = await loadRecords(h.p);
  assert.equal(record.state, 'delivered');
  assert.equal(record.attempts, 2);
  await writeFile(h.file, jsonl(limitEntry({ uuid: 'limit-3', at: T0 + 4 * HOUR + 40 * MIN })));
  h.setNow(T0 + 4 * HOUR + 45 * MIN);
  await tick({ p: h.p, deps: h.deps });
  [record] = await loadRecords(h.p);
  assert.equal(record.state, 'failed');
  assert.equal(h.calls.background.length, 2);
});

test('a delivery a crash interrupted is never sent again', async () => {
  const h = await harness();
  await saveRecord({ ...foldDetection(undefined, { ...detected(), configDir: h.configDir, transcriptPath: h.file }, { now: T0, account: 'a', maxAttempts: 2 }).record, state: 'delivering', updatedAt: T0 + 4 * HOUR, attempts: 1 }, h.p);
  h.setNow(T0 + 4 * HOUR + 30 * MIN);
  await tick({ p: h.p, deps: h.deps });
  const [record] = await loadRecords(h.p);
  assert.equal(record.state, 'failed');
  assert.equal(record.reason, 'interrupted-delivery');
  assert.equal(h.calls.background.length, 0);
});

test('a tick does nothing when off, before its interval, or while another holds the lock', async () => {
  const off = await harness({ config: { mode: 'off' } });
  assert.deepEqual(await tick({ p: off.p, deps: off.deps }), { skipped: 'off' });
  const h = await harness({ config: { observe: true } });
  await tick({ p: h.p, deps: h.deps });
  h.setNow(T0 + 4 * HOUR + 10 * MIN);
  assert.deepEqual(await tick({ p: h.p, deps: h.deps }), { skipped: 'interval' });
  const lock = await acquireLock(h.p);
  assert.deepEqual(await tick({ p: h.p, deps: h.deps, force: true }), { skipped: 'locked' });
  await lock.release();
});

test('in selected mode an unwatched session is never resumed', async () => {
  const h = await harness({ config: { mode: 'selected' } });
  await tick({ p: h.p, deps: h.deps });
  assert.equal(h.calls.background.length, 0);
  const [record] = await loadRecords(h.p);
  assert.equal(record.state, 'parked');
});

// ---------------------------------------------------------------------------------------------
// Commands

test('on refuses while no scheduler is installed, and names the installer the user runs', async () => {
  const p = paths(await tempDir('ral-cmd-'));
  const result = await main(['on'], { p, env: {} });
  assert.equal(result.code, 1);
  assert.match(result.out, /install-scheduler\.mjs --install/);
  assert.equal((await loadConfig(p)).mode, 'off');
});

test('the commands set the mode, the watch list, the interval and the window, within bounds', async () => {
  const p = paths(await tempDir('ral-cmd-'));
  await saveConfig({ ...defaultConfig(), paths: { scheduler: 'launchd' } }, p);
  const env = { CLAUDE_CODE_SESSION_ID: SID };
  assert.equal((await main(['on', 'selected'], { p, env })).code, 0);
  assert.equal((await loadConfig(p)).mode, 'selected');
  assert.match((await main(['watch'], { p, env })).out, /covered/);
  assert.equal((await main(['interval', '7m'], { p, env })).code, 2);
  assert.equal((await main(['interval', '15m'], { p, env })).code, 0);
  assert.equal((await main(['dormancy', '30h'], { p, env })).code, 2);
  assert.equal((await main(['dormancy', '3h'], { p, env })).code, 0);
  assert.equal((await main(['observe', 'off'], { p, env })).code, 0);
  const config = await loadConfig(p);
  assert.equal(config.intervalMinutes, 15);
  assert.equal(config.maxDormancyHours, 3);
  assert.equal(config.observe, false);
  const data = await statusData({ p, env, now: T0 });
  assert.equal(data.currentSession.covered, true);
  const text = renderStatus(data);
  assert.match(text, /mode: +on, watched sessions only/);
  assert.match(text, /every 15 min · resume only within 3 h/);
  assert.match(text, /this session 11111111: covered/);
  assert.equal((await main(['off'], { p, env })).code, 0);
  assert.match(renderStatus(await statusData({ p, env, now: T0 })), /mode: +off/);
  assert.equal((await main(['watch'], { p, env: {} })).code, 2);
});

// ---------------------------------------------------------------------------------------------
// Delivery and probing

test('the inbox payload is an auth line, when a token is known, then one user message line', () => {
  assert.equal(inboxLines('go on', null), '{"type":"user","message":{"role":"user","content":"go on"}}\n');
  assert.equal(inboxLines('go on', 'abc').split('\n')[0], '{"type":"auth","token":"abc"}');
});

test('a post reaches a real unix socket byte for byte, and a missing socket is a failure, not a throw', async () => {
  const dir = await tempDir('ral-sock-');
  const socketPath = path.join(dir, 's.sock');
  let received = '';
  const server = net.createServer((socket) => socket.on('data', (d) => { received += d; }));
  await new Promise((resolve) => server.listen(socketPath, resolve));
  const payload = inboxLines('hello', 'f'.repeat(32));
  assert.deepEqual(await postToInbox(socketPath, payload), { ok: true });
  await new Promise((resolve) => server.close(resolve));
  assert.equal(received, payload);
  assert.equal((await postToInbox(path.join(dir, 'none.sock'), payload)).ok, false);
});

test('a peer token is read only in its published shape', async () => {
  const dir = await tempDir('ral-key-');
  await writeFile(path.join(dir, 'good.key'), JSON.stringify({ peerToken: 'a'.repeat(32), procStart: '1' }));
  await writeFile(path.join(dir, 'bad.key'), JSON.stringify({ peerToken: 'not-hex' }));
  assert.equal(await readPeerToken(path.join(dir, 'good.key')), 'a'.repeat(32));
  assert.equal(await readPeerToken(path.join(dir, 'bad.key')), null);
  assert.equal(await readPeerToken(null), null);
});

test('a background resume passes only --bg --resume and the prompt, and a copy is a failure', async () => {
  let seen;
  const run = (file, args, options, callback) => { seen = { file, args, cwd: options.cwd }; callback(null, 'Started in background: abc\n', ''); };
  const ok = await resumeInBackground({ claudePath: '/bin/claude', sessionId: SID, prompt: 'go', cwd: '/srv/example/repo', configDir: '/c' }, { run });
  assert.deepEqual(seen, { file: '/bin/claude', args: ['--bg', '--resume', SID, 'go'], cwd: '/srv/example/repo' });
  assert.equal(ok.ok, true);
  const copy = await resumeInBackground({ claudePath: '/bin/claude', sessionId: SID, prompt: 'go', cwd: '/', configDir: '/c' }, { run: (f, a, o, cb) => cb(null, 'Session is already running; started a copy as def\n', '') });
  assert.deepEqual([copy.ok, copy.reason], [false, 'started-a-copy']);
  assert.equal(resumeEnv('/elsewhere', {}, '/srv/u').CLAUDE_CONFIG_DIR, '/elsewhere');
  assert.equal(resumeEnv('/srv/u/.claude', { CLAUDE_CONFIG_DIR: '/x' }, '/srv/u').CLAUDE_CONFIG_DIR, undefined);
});

test('the probe says who it is, never sends Claude Code\'s name, and a 429 just skips', async () => {
  let headers;
  const fetchImpl = async (url, init) => {
    headers = init.headers;
    return { status: 200, json: async () => ({ five_hour: { utilization: 40, resets_at: '2026-10-10T15:00:00+00:00' }, seven_day: { utilization: 100, resets_at: '2026-10-15T14:00:00+00:00' }, seven_day_opus: null }) };
  };
  const token = async () => ({ accessToken: 'example-token', expiresAt: T0 + HOUR });
  const probe = await probeUsage('/c', { fetchImpl, now: T0, readTokenImpl: token });
  assert.equal(probe.ok, true);
  assert.equal(windowOpen(probe, 'five_hour'), true);
  assert.equal(windowOpen(probe, 'seven_day'), false);
  assert.equal(windowOpen(probe, 'seven_day_opus'), null);
  assert.match(headers['user-agent'], /^agent-skills-resume-after-limit\//);
  assert.doesNotMatch(headers['user-agent'], /claude-code/i);
  const limited = await probeUsage('/c', { fetchImpl: async () => ({ status: 429 }), now: T0, readTokenImpl: token });
  assert.deepEqual(limited, { ok: false, reason: 'http-429' });
  assert.doesNotMatch(JSON.stringify(limited), /example-token/);
  assert.deepEqual(await probeUsage('/c', { fetchImpl, now: T0 + 2 * HOUR, readTokenImpl: token }), { ok: false, reason: 'token-expired' });
  assert.equal(keychainService('/srv/u/.claude', '/srv/u'), 'Claude Code-credentials');
  assert.match(keychainService('/srv/u/other', '/srv/u'), /^Claude Code-credentials-[0-9a-f]{8}$/);
});

// ---------------------------------------------------------------------------------------------
// The scheduler installer

const spec = { node: '/opt/node/bin/node', script: '/srv/u/.claude/skills/resume-after-limit/scripts/resume.mjs', claude: '/srv/u/.local/bin/claude', stateHome: '/srv/u/.claude/resume-after-limit', logFile: '/srv/u/.claude/resume-after-limit/scheduler.log' };

test('the launchd agent runs the tick every five minutes, with the paths it needs and nothing at load', () => {
  const plist = launchdPlist(spec);
  assert.match(plist, new RegExp(`<string>${LABEL}</string>`));
  assert.match(plist, /<key>StartInterval<\/key>\n  <integer>300<\/integer>/);
  assert.match(plist, /<key>RunAtLoad<\/key>\n  <false\/>/);
  assert.match(plist, /<string>\/opt\/node\/bin\/node<\/string>\n    <string>[^<]+resume\.mjs<\/string>\n    <string>tick<\/string>/);
  assert.match(plist, /<string>\/opt\/node\/bin:\/srv\/u\/\.local\/bin:/);
});

test('the crontab line is marked, added once, and removal takes only that line', () => {
  const line = cronLine(spec);
  assert.ok(line.endsWith(MARKER));
  const before = '0 * * * * echo keep\n';
  const added = editCrontab(before, line);
  assert.equal(editCrontab(added, line), added);
  assert.equal(editCrontab(added, null), before);
  assert.match(systemdUnits(spec).timer, /OnUnitActiveSec=300\nPersistent=true/);
});

test('installing records the paths, keeps the watcher off, and states its limits; removal turns it off', async () => {
  const home = await tempDir('ral-install-');
  const p = paths(path.join(home, 'state'));
  const ran = [];
  const run = async (file, args) => { ran.push([file, ...args].join(' ')); return { stdout: '/usr/local/bin/claude\n' }; };
  const result = await install({ platform: 'darwin', home, run, p, node: '/opt/node/bin/node', script: '/x/resume.mjs' });
  assert.equal(result.code, 0);
  assert.match(result.out.join('\n'), /The watcher is OFF and in observe mode/);
  assert.match(result.out.join('\n'), /cannot answer a\npermission prompt/);
  assert.ok(ran.some((line) => line.startsWith('launchctl bootstrap gui/')));
  const plist = await readFile(path.join(home, 'Library', 'LaunchAgents', `${LABEL}.plist`), 'utf8');
  assert.match(plist, /resume\.mjs/);
  let config = await loadConfig(p);
  assert.deepEqual([config.mode, config.paths.scheduler, config.paths.claude], ['off', 'launchd', '/usr/local/bin/claude']);
  await install({ remove: true, platform: 'darwin', home, run, p });
  config = await loadConfig(p);
  assert.equal(config.paths.scheduler, undefined);
  assert.equal(config.mode, 'off');
  const dry = await install({ platform: 'darwin', home, run: async () => ({ stdout: '' }), p, dryRun: true });
  assert.match(dry.out.join('\n'), /Dry run: nothing was written/);
  assert.match(dry.out.join('\n'), /claude was not found/);
  assert.doesNotMatch(dry.out.join('\n'), /Installed/);
});

// ---------------------------------------------------------------------------------------------
// What the skill and the catalogue say about it

test('the skill says what it does not own, never arms itself, and carries no real machine detail', async () => {
  const root = new URL('../', import.meta.url);
  const read = (file) => readFile(new URL(file, root), 'utf8');
  const skill = await read('skills/resume-after-limit/SKILL.md');
  const evidence = await read('skills/resume-after-limit/references/evidence.md');
  const decides = await read('skills/resume-after-limit/references/how-it-decides.md');
  const fit = JSON.parse(await read('skills/resume-after-limit/references/fit.json'));
  const readme = await read('README.md');
  const contributing = await read('CONTRIBUTING.md');
  const releases = await read('docs/releases.md');

  assert.equal(fit.kind, 'requestOnly');
  for (const sibling of ['report-progress', 'agent-lifecycle', 'handoff-prompt']) assert.match(skill, new RegExp(sibling));
  // Arming the scheduler is the user's own act (CONTRIBUTING, "Adapters and hooks").
  assert.match(skill, /Do not run it for them/);
  assert.match(skill, /\*\*off and in observe mode\*\*/);
  assert.equal(defaultConfig().mode, 'off');
  assert.equal(defaultConfig().observe, true);
  assert.equal(defaultConfig().probe.enabled, false);
  assert.equal(defaultConfig().maxDormancyHours, 5);
  assert.equal(defaultConfig().intervalMinutes, 10);
  // Observed, documented or not: each tagged, with the versions named.
  assert.match(evidence, /## The limit record — OBSERVED/);
  assert.match(evidence, /\*\*Claude Code 2\.1\.281 to 2\.1\.295\*\*/);
  assert.match(evidence, /\*\*NOT OBSERVED:\*\* a post from a detached process into a session that prompts for permissions/);
  for (const reason of ['dormant', 'reset-beyond-window', 'checked-too-late', 'already-busy', 'interrupted-delivery']) assert.match(decides, new RegExp(`\`${reason}\``));
  for (const text of [skill, evidence, decides]) {
    assert.doesNotMatch(text, /~\/work\//);
    assert.doesNotMatch(text, /\b(?:Africa|America|Antarctica|Asia|Atlantic|Australia|Europe|Indian|Pacific)\/[A-Za-z_]+/);
    for (const address of text.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g) ?? []) assert.match(address, /@example\.com$/);
  }
  // Registered everywhere a skill is.
  assert.ok(readme.includes(skill.match(/^description: "(.+)"$/m)[1]), 'README carries the exact description');
  assert.match(readme, /\[How it decides\]\(skills\/resume-after-limit\/references\/how-it-decides\.md\)/);
  assert.match(readme, /One skill carries a scheduler rather than a hook/);
  assert.match(contributing, /`resume-after-limit` owns continuing a Claude Code session/);
  assert.match(releases, /`resume-after-limit` continues a Claude Code session/);
});

// Blocks caught this on #92: removal probed `systemctl --user` again, so from a shell without the
// user bus it fell through to cron, reported success, and left the timer enabled.
test('removal on Linux takes out the systemd timer even when systemd does not answer, and our cron line only', async () => {
  const home = await tempDir('ral-linux-');
  const p = paths(path.join(home, 'state'));
  const unitDir = path.join(home, '.config', 'systemd', 'user');
  await mkdir(unitDir, { recursive: true });
  await writeFile(path.join(unitDir, `${LABEL}.service`), 'x');
  await writeFile(path.join(unitDir, `${LABEL}.timer`), 'x');
  let crontab = `0 * * * * echo keep\n${cronLine(spec)}\n`;
  const ran = [];
  const run = async (file, args) => {
    ran.push([file, ...args].join(' '));
    if (file === 'systemctl') throw new Error('Failed to connect to bus');
    if (file === 'crontab' && args[0] === '-l') return { stdout: crontab };
    if (file === 'crontab') { crontab = await readFile(args[0], 'utf8'); return { stdout: '' }; }
    return { stdout: '' };
  };
  const saved = process.env.XDG_CONFIG_HOME;
  delete process.env.XDG_CONFIG_HOME;
  try {
    await saveConfig({ ...defaultConfig(), mode: 'all', paths: { scheduler: 'systemd' } }, p);
    const result = await install({ remove: true, platform: 'linux', home, run, p });
    assert.equal(result.code, 0);
    await assert.rejects(readFile(path.join(unitDir, `${LABEL}.timer`)));
    await assert.rejects(readFile(path.join(unitDir, `${LABEL}.service`)));
    assert.ok(ran.includes(`systemctl --user disable --now ${LABEL}.timer`));
    assert.equal(crontab, '0 * * * * echo keep\n');
    const config = await loadConfig(p);
    assert.deepEqual([config.mode, config.paths.scheduler], ['off', undefined]);
    // A crontab without our line is never rewritten.
    ran.length = 0;
    await install({ remove: true, platform: 'linux', home, run, p });
    assert.ok(!ran.some((line) => /^crontab \S+crontab\.tmp$/.test(line)));
    // Installing where systemd does not answer writes the cron line, once.
    await install({ platform: 'linux', home, run, p, node: '/opt/node/bin/node', script: '/x/resume.mjs', claude: '/x/claude' });
    assert.equal(crontab.split('\n').filter((line) => line.includes(MARKER)).length, 1);
    assert.equal((await loadConfig(p)).paths.scheduler, 'cron');
  } finally {
    if (saved !== undefined) process.env.XDG_CONFIG_HOME = saved;
  }
});

// Blocks caught these three on #92.
test('a hold from a bounce is a floor for every signal on that account, an open probe included', () => {
  const probing = { ...baseConfig(), probe: { enabled: true, everyMinutes: 60 } };
  const held = evaluate(parked(), ctx({ now: T0 + 4 * HOUR + 5 * MIN, config: probing, probe: { open: true, at: T0 + 4 * HOUR + 5 * MIN }, hold: T0 + 9 * HOUR }));
  assert.equal(held.state, 'parked');
  // A different account is not what the hold is about.
  assert.equal(evaluate(parked(), ctx({ now: T0 + HOUR, accountNow: 'b', hold: T0 + 9 * HOUR })).state, 'due');
});

test('systemd unit words are quoted, so a path with a space or a % stays one word and no specifier', () => {
  const odd = { ...spec, node: '/opt/my node/bin/node', script: '/srv/u/100% skills/resume.mjs', stateHome: '/srv/u/state dir' };
  const { service } = systemdUnits(odd);
  assert.match(service, /^ExecStart="\/opt\/my node\/bin\/node" "\/srv\/u\/100%% skills\/resume\.mjs" "tick"$/m);
  assert.match(service, /^Environment="RESUME_AFTER_LIMIT_HOME=\/srv\/u\/state dir"$/m);
  assert.equal(systemdQuote('a"b\\c'), '"a\\"b\\\\c"');
});

test('a reinstall leaves an armed watcher off and in observe mode again', async () => {
  const home = await tempDir('ral-reinstall-');
  const p = paths(path.join(home, 'state'));
  await saveConfig({ ...defaultConfig(), mode: 'all', observe: false, intervalMinutes: 15, paths: { scheduler: 'launchd' } }, p);
  await install({ platform: 'darwin', home, run: async () => ({ stdout: '/x/claude\n' }), p, node: '/opt/node/bin/node', script: '/x/resume.mjs' });
  const config = await loadConfig(p);
  assert.deepEqual([config.mode, config.observe, config.intervalMinutes], ['off', true, 15]);
});

test('a probe taken before a limit was hit never resolves that limit', () => {
  const probing = { ...baseConfig(), probe: { enabled: true, everyMinutes: 60 } };
  const stale = evaluate(parked({ hitAt: T0 + 30 * MIN }), ctx({ now: T0 + 35 * MIN, config: probing, probe: { open: true, at: T0 } }));
  assert.equal(stale.state, 'parked');
  const fresh = evaluate(parked({ hitAt: T0 + 30 * MIN }), ctx({ now: T0 + 40 * MIN, config: probing, probe: { open: true, at: T0 + 40 * MIN } }));
  assert.equal(fresh.state, 'due');
});

test('a limit newer than the cached probe gets a fresh probe within five minutes, not an hour', async () => {
  const h = await harness({ config: { probe: { enabled: true, everyMinutes: 60 }, observe: true } });
  let probes = 0;
  h.deps.probeUsage = async () => { probes += 1; return { ok: true, windows: { five_hour: { utilization: 100, resetsAt: T0 + 4 * HOUR } } }; };
  h.setNow(T0 + 10 * MIN);
  await tick({ p: h.p, deps: h.deps, force: true });
  assert.equal(probes, 1);
  await writeFile(h.file, jsonl(limitEntry(), userEntry('continue', T0 + 15 * MIN), limitEntry({ uuid: 'limit-2', at: T0 + 20 * MIN })));
  h.setNow(T0 + 25 * MIN);
  await tick({ p: h.p, deps: h.deps, force: true });
  assert.equal(probes, 2);
});

// Found by a second review of #92, each pinned here.
test('a record left due by an earlier tick is checked again: a sleep past the grace expires it, a new hold parks it', () => {
  const due = evaluate(parked(), ctx({ now: T0 + 4 * HOUR + 5 * MIN }));
  assert.equal(due.state, 'due');
  assert.equal(evaluate(due, ctx({ now: T0 + 4 * HOUR + 15 * MIN })).state, 'due');
  const slept = evaluate(due, ctx({ now: T0 + 12 * HOUR }));
  assert.deepEqual([slept.state, slept.reason], ['expired', 'dormant']);
  const late = evaluate(due, ctx({ now: T0 + 4 * HOUR + 50 * MIN }));
  assert.deepEqual([late.state, late.reason], ['expired', 'checked-too-late']);
  const held = evaluate(due, ctx({ now: T0 + 4 * HOUR + 15 * MIN, hold: T0 + 9 * HOUR }));
  assert.deepEqual([held.state, held.reason], ['parked', 'held']);
});

test('a switch to an account that is itself held does not make a session due', () => {
  const weekly = parked({ resetsAt: T0 + 3 * 24 * HOUR, rateLimitType: 'seven_day' });
  assert.equal(evaluate(weekly, ctx({ now: T0 + HOUR, accountNow: 'b', holdNow: T0 + 3 * HOUR })).state, 'parked');
});

test('quota is never said to be back earlier than a hold that applies', () => {
  const at = availableAt(parked({ hitAt: T0 }), { now: T0 + 6 * HOUR, probe: { open: true, at: T0 + HOUR }, hold: T0 + 5 * HOUR });
  assert.equal(at, T0 + 5 * HOUR);
});

test('the late grace is never shorter than an interval plus five minutes', () => {
  const config = { ...baseConfig(), intervalMinutes: 45 };
  assert.equal(effectiveGraceMs(config), 50 * MIN);
  assert.equal(evaluate(parked(), ctx({ now: T0 + 4 * HOUR + 33 * MIN, config })).state, 'due');
});

test('a bounce with no reset time is unparsed, never parked', () => {
  const delivered = { ...parked(), state: 'delivered', attempts: 1 };
  const bounce = foldDetection(delivered, detected({ kind: 'unparsed', resetsAt: null, limitUuid: 'limit-9' }), { now: T0, account: 'a', maxAttempts: 2 });
  assert.equal(bounce.record.state, 'unparsed');
});

test('a live lock is honoured until it is an hour old; a dead one is taken at once', async () => {
  const p = paths(await tempDir('ral-lock-'));
  await mkdir(p.home, { recursive: true });
  await writeFile(p.lock, JSON.stringify({ pid: process.pid, at: T0 }));
  assert.equal(await acquireLock(p, T0 + 30 * MIN), null);
  const taken = await acquireLock(p, T0 + 61 * MIN);
  assert.ok(taken);
  await taken.release();
  await writeFile(p.lock, JSON.stringify({ pid: 2 ** 22 + 12345, at: T0 }));
  const dead = await acquireLock(p, T0 + MIN);
  assert.ok(dead);
  await dead.release();
});

test('a session that is neither idle nor busy is left due for the next tick', async () => {
  const h = await harness({ live: [{ sessionId: SID, status: 'waiting', socketPath: '/tmp/s.sock' }] });
  await tick({ p: h.p, deps: h.deps });
  assert.equal(h.calls.inbox.length + h.calls.background.length, 0);
  assert.equal((await loadRecords(h.p))[0].state, 'due');
});

test('the installer disarms before it touches a scheduler, and a % in a path cannot break the cron line', async () => {
  const home = await tempDir('ral-order-');
  const p = paths(path.join(home, 'state'));
  await saveConfig({ ...defaultConfig(), mode: 'all', observe: false }, p);
  const seen = [];
  const run = async (file, args) => {
    if (file === 'launchctl' && args[0] === 'bootstrap') seen.push(await loadConfig(p));
    return { stdout: '/x/claude\n' };
  };
  await install({ platform: 'darwin', home, run, p, node: '/opt/node/bin/node', script: '/x/resume.mjs' });
  assert.deepEqual(seen.map((c) => [c.mode, c.observe]), [['off', true]]);
  const line = cronLine({ ...spec, script: '/srv/u/100% skills/resume.mjs' });
  assert.match(line, /100\\% skills/);
  assert.doesNotMatch(line.replace(/\\%/g, ''), /%/);
});

// Blocks caught this on #92.
test('after a switch, records hit under different accounts share the batch of the account they resume under', () => {
  const records = [1, 2, 3, 4, 5, 6].map((n) => ({ sessionId: String(n), state: 'due', hitAt: n, account: n <= 3 ? 'a' : 'b', configDir: '/c' }));
  assert.equal(pickDue(records, 3).length, 6);
  assert.deepEqual(pickDue(records, 3, () => 'account:c').map((r) => r.sessionId), ['1', '2', '3']);
});

test('with no readable current account, a config directory is one batch however many accounts its records were hit under', async () => {
  const transcripts = [SID, SID2, SID3, '11111111-2222-4333-8444-000000000004'].map((id, n) => [id, jsonl(limitEntry({ uuid: `l${n}`, at: T0 + n * MIN }))]);
  const h = await harness({ transcripts, account: null });
  // Records first seen under two different accounts, then the account becomes unreadable.
  let first = true;
  h.deps.currentAccount = async () => (first ? 'a' : null);
  h.setNow(T0 + MIN * 5);
  await tick({ p: h.p, deps: h.deps, force: true });
  first = false;
  const stored = await loadRecords(h.p);
  for (const record of stored.slice(2)) await saveRecord({ ...record, account: 'b' }, h.p);
  h.setNow(T0 + 4 * HOUR + 6 * MIN);
  const summary = await tick({ p: h.p, deps: h.deps, force: true });
  assert.equal(summary.delivered, 3);
  assert.equal((await loadRecords(h.p)).filter((r) => r.state === 'due').length, 1);
});

// ---------------------------------------------------------------------------------------------
// One owner of resumes: session-board continues the sessions it drives itself, in their own mode

const events = async (p) => (await readFile(p.events, 'utf8')).trim().split('\n').map((line) => JSON.parse(line));

test('a session session-board drives is left to it: superseded, logged and never resumed, before any live-session read', async () => {
  const h = await harness({ board: { owner: 'board', mode: 'bypassPermissions' }, live: [{ sessionId: SID, status: 'idle', socketPath: '/tmp/s.sock' }] });
  const summary = await tick({ p: h.p, deps: h.deps });
  assert.deepEqual(h.calls.board, [{ sessionId: SID, url: 'http://127.0.0.1:4318' }]);
  assert.equal(h.calls.live, 0, 'the board is asked before the live-session read');
  assert.equal(h.calls.background.length + h.calls.inbox.length, 0);
  assert.equal(summary.superseded, 1);
  assert.equal(summary.leftToBoard, 1);
  const [record] = await loadRecords(h.p);
  assert.deepEqual([record.state, record.reason], ['superseded', 'board-owns']);
  const left = (await events(h.p)).filter((e) => e.event === 'left-to-board');
  assert.deepEqual(left.map(({ event, session }) => ({ event, session })), [{ event: 'left-to-board', session: SID }]);
  assert.deepEqual(h.calls.notify, ['Left a session in repo to session-board.']);
  const quiet = await harness({ board: { owner: 'board' }, config: { notify: false } });
  await tick({ p: quiet.p, deps: quiet.deps });
  assert.deepEqual(quiet.calls.notify, []);
});

test('any answer but the board\'s own goes on exactly as today: none, refused, timed out, not JSON, a throw', async () => {
  for (const answer of [{ owner: null }, { owner: null, reason: 'unreachable' }, { owner: null, reason: 'timeout' }, { owner: 'someone-else' }, null, 'board']) {
    const h = await harness({ board: answer });
    const summary = await tick({ p: h.p, deps: h.deps });
    assert.equal(summary.delivered, 1, JSON.stringify(answer));
    assert.equal(h.calls.board.length, 1);
    assert.equal(h.calls.background.length, 1);
  }
  const h = await harness();
  h.deps.askBoard = async () => { throw new Error('boom'); };
  assert.equal((await tick({ p: h.p, deps: h.deps })).delivered, 1, 'a board that throws is a board that did not answer');
});

test('the board is not asked when asking is off, or when its url is not on this machine', async () => {
  const off = await harness({ config: { board: { ask: false } }, board: { owner: 'board' } });
  assert.equal((await tick({ p: off.p, deps: off.deps })).delivered, 1);
  assert.equal(off.calls.board.length, 0);
  for (const url of ['http://10.0.0.5:4318', 'http://board.example.com:4318', 'http://127.0.0.1.example.com:4318', 'file:///tmp/board']) {
    const away = await harness({ config: { board: { ask: true, url } }, board: { owner: 'board' } });
    assert.equal((await tick({ p: away.p, deps: away.deps })).delivered, 1, url);
    assert.equal(away.calls.board.length, 0, `${url} is refused: the session id never leaves the machine`);
  }
});

test('the board setting defaults to asking 127.0.0.1:4318, takes only loopback, and status says which', async () => {
  assert.deepEqual(defaultConfig().board, { ask: true, url: 'http://127.0.0.1:4318' });
  assert.equal(defaultConfig().allowBypass, false);
  for (const url of ['http://127.0.0.1:4318', 'http://localhost:4318', 'http://[::1]:4318', 'http://LOCALHOST:9/x']) assert.ok(loopbackUrl(url), url);
  for (const url of ['http://10.0.0.1:4318', 'http://localhost.example.com', 'http://user:pw@127.0.0.1:4318', 'ftp://127.0.0.1', 'not a url', '', null, undefined]) assert.equal(loopbackUrl(url), null, String(url));
  assert.deepEqual(boardSetting({ board: { ask: true, url: 'http://10.0.0.1:4318' } }), { ask: false, url: 'http://10.0.0.1:4318', refused: true });
  assert.deepEqual(boardSetting({ board: { ask: false, url: 'http://127.0.0.1:4318' } }), { ask: false, url: 'http://127.0.0.1:4318', refused: false });

  const home = await tempDir('ral-board-');
  const p = paths(home);
  await saveConfig({ ...defaultConfig(), board: { url: 'http://localhost:4400' } }, p);
  const merged = await loadConfig(p);
  assert.deepEqual(merged.board, { ask: true, url: 'http://localhost:4400' }, 'a stored board key gains the defaults it lacks');
  const status = renderStatus(await statusData({ p, env: {}, now: T0 }));
  assert.match(status, /board: +asks session-board first \(http:\/\/localhost:4400\)/);
  await saveConfig({ ...defaultConfig(), board: { ask: true, url: 'http://10.0.0.1:4318' } }, p);
  assert.match(renderStatus(await statusData({ p, env: {}, now: T0 })), /board: +does not ask session-board: http:\/\/10\.0\.0\.1:4318 is not on this machine/);
  await saveConfig({ ...defaultConfig(), board: { ask: false } }, p);
  assert.match(renderStatus(await statusData({ p, env: {}, now: T0 })), /board: +does not ask session-board/);
});

test('the real board question goes to the owner route with a two-second limit, and only "board" counts', async (t) => {
  let reply = (req, res) => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ owner: 'board', mode: 'plan' })); };
  const seen = [];
  const server = http.createServer((req, res) => { seen.push(req.url); reply(req, res); });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => { server.closeAllConnections?.(); server.close(resolve); }));
  const url = `http://127.0.0.1:${server.address().port}`;

  assert.deepEqual(await askBoard(SID, { url }), { owner: 'board', mode: 'plan' });
  assert.deepEqual(seen, [`/api/resumes/owner?session=${SID}`]);
  reply = (req, res) => res.end(JSON.stringify({ owner: null }));
  assert.equal((await askBoard(SID, { url })).owner, null);
  reply = (req, res) => res.end('<html>not json</html>');
  assert.equal((await askBoard(SID, { url })).owner, null);
  reply = (req, res) => { res.statusCode = 500; res.end(JSON.stringify({ owner: 'board' })); };
  assert.equal((await askBoard(SID, { url })).owner, null, 'an error status is no answer, whatever its body says');
  reply = () => {}; // never answers
  const started = Date.now();
  assert.deepEqual(await askBoard(SID, { url, timeoutMs: 150 }), { owner: null, reason: 'timeout' });
  assert.ok(Date.now() - started < 2000);

  const closed = http.createServer();
  await new Promise((resolve) => closed.listen(0, '127.0.0.1', resolve));
  const gone = `http://127.0.0.1:${closed.address().port}`;
  await new Promise((resolve) => closed.close(resolve));
  assert.equal((await askBoard(SID, { url: gone })).owner, null, 'a board that is not running is no answer');

  let fetched = 0;
  const spy = async () => { fetched += 1; return new Response('{"owner":"board"}'); };
  assert.equal((await askBoard(SID, { url: 'http://10.0.0.1:4318', fetchImpl: spy })).owner, null);
  assert.equal((await askBoard('not-a-session', { url, fetchImpl: spy })).owner, null);
  assert.equal(fetched, 0, 'a url off this machine, or a malformed id, is never sent');
});

test('the permission mode is the last one a person\'s message ran in, never a subagent\'s or one inside a text', async () => {
  const text = jsonl(
    userEntry('one', T0 - 3 * HOUR, { permissionMode: 'default' }),
    userEntry('two', T0 - 2 * HOUR, { permissionMode: 'acceptEdits' }),
    userEntry('sub', T0 - HOUR, { permissionMode: 'plan', isSidechain: true }),
    { type: 'assistant', uuid: 'a', permissionMode: 'auto', message: { content: [{ type: 'text', text: '"permissionMode":"bypassPermissions"' }] } },
    userEntry('result', T0 - 30 * MIN),
    limitEntry(),
  );
  assert.equal(lastPermissionMode(text), 'acceptEdits');
  assert.equal(lastPermissionMode(jsonl(userEntry('x', T0), limitEntry())), null);
  const dir = await configDirWith([[SID, text]]);
  const file = path.join(dir, 'projects', '-srv-example-repo', `${SID}.jsonl`);
  assert.equal(await permissionModeOf(file), 'acceptEdits');
  // The person's last message can sit far back behind tool results: the read grows to find it.
  const filler = Array.from({ length: 400 }, (_, n) => userEntry('x'.repeat(400), T0 - 20 * MIN + n)).map((e) => JSON.stringify(e)).join('\n');
  await writeFile(file, `${jsonl(userEntry('far', T0 - HOUR, { permissionMode: 'plan' }))}${filler}\n${JSON.stringify(limitEntry())}\n`);
  assert.equal(await permissionModeOf(file), 'plan');
  assert.equal(await permissionModeOf(path.join(dir, 'gone.jsonl')), null);
});

test('the flags carry default, acceptEdits, plan and auto; Bypass only when allowed; anything else none', () => {
  for (const mode of ['default', 'acceptEdits', 'plan', 'auto']) assert.deepEqual(permissionFlags(mode), { flags: ['--permission-mode', mode], bypass: null });
  assert.deepEqual(permissionFlags('bypassPermissions'), { flags: [], bypass: 'not-carried' });
  assert.deepEqual(permissionFlags('bypassPermissions', { allowBypass: 'yes' }), { flags: [], bypass: 'not-carried' }, 'only a real true allows it');
  assert.deepEqual(permissionFlags('bypassPermissions', { allowBypass: true }), { flags: ['--permission-mode', 'bypassPermissions', '--allow-dangerously-skip-permissions'], bypass: 'carried' });
  for (const mode of ['dontAsk', 'weird', '', null, undefined, 42]) assert.deepEqual(permissionFlags(mode), { flags: [], bypass: null }, String(mode));
});

test('a background resume keeps the session\'s permission mode, and says when Bypass was not carried', async () => {
  const withMode = (mode) => [[SID, jsonl(userEntry('work', T0 - HOUR, { permissionMode: mode }), limitEntry())]];
  const plan = await harness({ transcripts: withMode('plan') });
  await tick({ p: plan.p, deps: plan.deps });
  assert.deepEqual(plan.calls.background[0].flags, ['--permission-mode', 'plan']);

  const bypass = await harness({ transcripts: withMode('bypassPermissions') });
  await tick({ p: bypass.p, deps: bypass.deps });
  assert.deepEqual(bypass.calls.background[0].flags, [], 'the default is to resume without Bypass');
  const [resumed] = (await events(bypass.p)).filter((e) => e.event === 'resumed');
  assert.equal(resumed.bypass, 'not-carried');
  assert.equal(resumed.mode, 'bypassPermissions');

  const allowed = await harness({ transcripts: withMode('bypassPermissions'), config: { allowBypass: true } });
  await tick({ p: allowed.p, deps: allowed.deps });
  assert.deepEqual(allowed.calls.background[0].flags, ['--permission-mode', 'bypassPermissions', '--allow-dangerously-skip-permissions']);

  const odd = await harness({ transcripts: withMode('dontAsk') });
  await tick({ p: odd.p, deps: odd.deps });
  assert.deepEqual(odd.calls.background[0].flags, []);
  const [plain] = (await events(odd.p)).filter((e) => e.event === 'resumed');
  assert.equal(plain.bypass, undefined);
});

test('the flags sit between the session id and the prompt', async () => {
  let seen;
  const run = (file, args, options, callback) => { seen = args; callback(null, 'Started in background: abc\n', ''); };
  await resumeInBackground({ claudePath: '/bin/claude', sessionId: SID, prompt: 'go', cwd: '/srv/example/repo', configDir: '/c', flags: ['--permission-mode', 'plan'] }, { run });
  assert.deepEqual(seen, ['--bg', '--resume', SID, '--permission-mode', 'plan', 'go']);
});

test('the skill says sessions session-board drives are left to it, and versions agree', async () => {
  const root = new URL('../', import.meta.url);
  const skill = await readFile(new URL('skills/resume-after-limit/SKILL.md', root), 'utf8');
  const decides = await readFile(new URL('skills/resume-after-limit/references/how-it-decides.md', root), 'utf8');
  for (const text of [skill, decides]) assert.match(text, /Sessions session-board drives are left to it: the tick asks the board first\./);
  assert.match(decides, /`board-owns`/);
  const { VERSION } = await import('../skills/resume-after-limit/scripts/resume.mjs');
  assert.equal(skill.match(/^ {2}version: "(.+)"$/m)[1], VERSION);
  assert.equal(VERSION, '1.1.0');
});
