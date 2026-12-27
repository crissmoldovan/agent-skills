#!/usr/bin/env node
/**
 * Install, or remove, the Claude Code hooks that make a progress report
 * non-skippable on turns that dispatched a subagent.
 *
 * A user runs this. Nothing runs it for them, and no skill may run it on their
 * behalf: a hook that can end a turn is the user's decision to arm, and a gate
 * installed by an agent on its own initiative is a gate nobody consented to.
 *
 * Four hooks at coverage 2, because the gate needs both halves, a turn boundary and,
 * where it reads background work, a resume boundary. There are five when the user
 * names skills to treat as external agents:
 *
 *   SubagentStart, matcher `*`    arms a per-session marker when a subagent is
 *                                 started, of any kind, foreground or
 *                                 backgrounded. This replaced `PostToolUse`
 *                                 matcher `Agent`, which saw only one of those.
 *   Stop, matcher `*`             reads the marker AND the harness's own list of
 *                                 background work, which arrives in this very
 *                                 payload. Refuses the turn's final message if it
 *                                 carries no report. Nothing armed, no gate —
 *                                 which is the difference between a guard people
 *                                 keep and one they rip out after it blocks "yes,
 *                                 that file is in src/".
 *   UserPromptSubmit, matcher `*` clears the Stop half's record of a block it spent
 *                                 in the previous turn, so each turn can block once
 *                                 and no more. Arms nothing, prints nothing.
 *   SessionStart, matcher `resume` notes that the session was resumed in a fresh CLI
 *                                 process, whose list of background work starts
 *                                 empty, so the next Stop does not read the old
 *                                 process's tasks as gone. Arms nothing, prints
 *                                 nothing.
 *   PostToolUse, matcher `Skill`  written ONLY when `--skills` named something.
 *                                 Arms on an exact skill name, never on command
 *                                 text. With no list this hook does not exist, so
 *                                 the default install gains no invocation here.
 *
 * That is the set at coverage 2. At coverage 1 the arming half is `PostToolUse` matcher
 * `Agent` in place of `SubagentStart`, and there is no `Skill` hook and no `SessionStart` hook —
 * see THE COVERAGE LEVEL. `UserPromptSubmit` is written at both.
 *
 * No hook arms on background work, and that is not an omission: the
 * `Stop` payload already carries `background_tasks[]`, so a workflow launched in
 * a turn is in that turn's own register and a finished task has left it by the
 * next one. The gate arms on the CHANGE, never on the presence — a dev server
 * left running does not make every turn owe a report.
 *
 * Two modes, and the distance between them is the point:
 *
 *   observe  The gate runs, checks the same message, and writes what it WOULD
 *            have blocked to stderr. The turn always ends. This is the mode to
 *            live with for a day before arming the other one.
 *   block    The gate returns `{"decision":"block"}` and the turn continues for
 *            one more round so the report can be written — at most once per turn.
 *
 * What the gate can and cannot do is fixed and small: it matches strings against
 * the turn's final message. It sees whether the three section labels are there
 * and whether a running row carries a state word and a freshness token. It
 * cannot tell whether a count is real, whether a child id exists, or whether
 * "40s ago" was ever observed. Nothing this script writes — command, describe, or
 * printed output — may imply otherwise.
 *
 * One number worth knowing before arming anything: Claude Code ends a turn after
 * 8 consecutive `Stop` blocks, and that budget is SHARED across every `Stop` hook
 * from every settings source (`adapters/HOOK-OUTPUT-NOTES.md`). When it runs out
 * the headless result is `subtype: "success"`, `is_error: false`, `result: ""` —
 * an empty answer reported as a clean run. The gate spends at most one block per turn
 * so that it is never the hook that walks a session into that: its record of a spent
 * block, which nothing inside the turn touches, and the `UserPromptSubmit` hook that
 * clears it at the next turn start, hold that line (the gate's own header, THE RECORD
 * OF A SPENT BLOCK). The commands declare that hook as
 * `AGENT_SKILLS_PROGRESS_GATE_TURN_HOOK=UserPromptSubmit`; a command without it, as
 * every installer through 0.19.0 wrote, runs the gate exactly as 0.19.0 did. It is
 * also why this is ONE gate rather than two: a second blocking `Stop` hook does not
 * get its own budget, it competes for this one, and two gates disagreeing about the
 * same turn can spend two blocks on one missing report.
 *
 * THE COVERAGE LEVEL, and why this script writes it into the command AND keeps it. The
 * two delegation hooks above cannot appear in a user's settings without them running
 * this script, so they cannot widen a gate on their own. The background-work half is
 * different: it rides on the `Stop` hook that is already installed, so updating the pack
 * alone would widen an armed gate silently — which breaks the rule that a hook able to
 * end a turn is off until a human arms it. So the command carries
 * `AGENT_SKILLS_PROGRESS_GATE_COVERAGE=<level>`, and a gate running under a settings entry
 * that lacks it behaves exactly as v0.16.1 did.
 *
 * That was half of it. This script used to write `2` on every run, so re-running it to
 * pick up a new version WAS the widening, and nothing it printed said so. The level is now
 * chosen with `--coverage 1|2`. With no flag, a re-run keeps the level of the gate already
 * in the settings file — read back out of its command by the gate's own `resolveCoverage`,
 * so a command naming no level, as v0.16.1 wrote it, is `1` — and a new install gets `1`.
 * Updating and changing enforcement are separate actions, and the output names which
 * one happened.
 *
 * WHY A NEW INSTALL GETS 1. Coverage 2 holds more turns: it arms on every subagent kind, on a named
 * skill, and on a change in the harness's list of background work, which arms a turn with no tool
 * call at all. Through 0.19.0 it also had more ways to spend a second block in a turn, and neither
 * level could prevent one without the harness's `stop_hook_active`. The record of a spent block now
 * closes that at both levels, but holding more turns is still a cost a user should choose, not
 * inherit.
 *
 * THE HOOK SET FOLLOWS THE LEVEL, or keeping a level would be a lie. Coverage 1 arms on one
 * signal, `PostToolUse` with `tool_name` `Agent`, and ignores `SubagentStart`. Measured:
 * coverage 1 written under the coverage-2 pair wrote no marker and never blocked — a gate
 * reporting itself installed while being off, which trades a silent widening for a silent
 * disarming. So coverage 1 writes `Stop` + `PostToolUse` matcher `Agent`, which is
 * v0.16.1's pair. Coverage 2 writes `Stop` + `SubagentStart`, plus `SessionStart` matcher
 * `resume` because that level reads the register, and `PostToolUse` matcher `Skill` for a
 * configured list. Both write `UserPromptSubmit`. A skill list at coverage 1 is refused rather
 * than written: the gate at that level never reads one.
 *
 * OWNERSHIP IS READ FROM THE COMMAND. Claude Code drops `describe` from every hook entry whenever
 * it writes a settings file, and keeps `command`, `matcher` and `timeout` byte for byte
 * (adapters/HOOK-OUTPUT-NOTES.md, third and fourth addenda of 2026-09-14). Through 0.19.0 this
 * installer recognised its hooks by `describe`, so after the first such write a bare re-run refused
 * and `--remove` exited 1 over a gate it had written itself. A hook is now this installer's, with no
 * flag, when its WHOLE command is exactly the shape its released versions wrote (`HOOK_IDENTITY`
 * below, checked by `./hook-ownership.mjs`): leading assignments to this gate's own variables only,
 * `AGENT_SKILLS_PROGRESS_GATE` among them and none twice; then the node binary, single-quoted, whose
 * basename is a Node-compatible runtime's name (`node`, `nodejs` or `bun`, an optional version, an
 * optional `.exe`) or that of the node binary running this installer; then the gate path, single-quoted,
 * whose basename is exactly `report-progress-gate.mjs`; and nothing after it. The harness keeps the
 * command byte for byte, so that shape survives every rewrite. In that shape the interpreter alone decides:
 * with a Node-compatible runtime written any other way it is adoptable; with a program that only prints, reads
 * or deletes files (`echo`, `unlink`, `xxd`) it is nobody's; with any other program (`deno`, a wrapper script,
 * a name outside that pattern) it is one this installer cannot fully read, which no run without `--adopt` takes.
 * Where the harness has not dropped it, this installer's own `describe` on a hook that runs the gate, in any
 * shape, makes that hook its own too, as it did through 0.19.0. A `describe` written by anything else is
 * a statement of ownership, and that hook is never taken, with or without a flag.
 *
 * ADOPTION is for a hook with no describe that RUNS this gate in any other shape — a hand-wiring, a
 * `cd … &&` or an `env` in front, a `&& …` after, or the shape above under an interpreter whose name this
 * installer does not know. It is refused on install and named on removal, because overwriting
 * somebody else's decision is how a settings file gets corrupted; `--remove` never reports the gate
 * gone while one it reads as running the gate is left, and exits 1 when one is. With `--adopt` it is removed by `--remove`
 * and replaced by an install, its level and mode read out of its command when no `--coverage` or
 * `--mode` is named.
 *
 * NEVER TAKEN, with any flag and whatever describe it wears, for four reasons and no other (`neverTakenReason`
 * in `./hook-ownership.mjs`), each applied as the reader judges the command, which can misjudge complex, hand-written
 * shell and read a hook that runs the gate as a mention (KNOWN MISREADS there; such a hook has to be removed by hand):
 * a MENTION, every place the gate file is named reaching only a program that does not run it
 * (echo, cat, wc, rm, unlink and the like) — as its argument, on its stdin via a pipe, a here-string, a here-document or a
 * `<` redirection, or in a shell comment — with nothing that program prints flowing on, and nowhere else in the command,
 * so `wc -l < '<gate>'` and `cat <<< '<gate>'` are mentions and `node <<< '<gate>'` is not; a WRITE TARGET, a redirection
 * that writes to the gate file, in `sh -c`, `eval`, a here-document or a substitution too; a DIFFERENT FILE, where every
 * path with the gate file's name in it ends in another name (`install-report-progress-gate.mjs`,
 * `/x/report-progress-gate.mjs/index.mjs`); and a describe somebody else wrote. A reason holds only when the command holds no
 * expansion this installer does not resolve (the CERTAINTY rule, checked over the whole command) — a parameter expansion
 * with an operator (`${G%.bak}`), indirection, brace expansion or arithmetic, or a command substitution feeding an executing
 * program — may turn a lookalike into the gate (`G=<gate>.bak; node "${G%.bak}"` runs it), so such a hook is unclear, not a
 * reason. A hook where this installer cannot tell whether the gate runs is named, like a hand-wiring,
 * and a run without `--adopt` never takes it, describe or not: over-reporting a hook is recoverable, and deleting
 * one that is not the gate is not. `--adopt` is the explicit override for such a hook: 0.19.0 matched the gate
 * file's name anywhere in a command, option values included, so it takes over every one that does not write to
 * the gate file, whatever leads the command and wherever the gate path sits, and so is a hook under this
 * installer's own describe whose command never names the gate file. It reads the level and mode out of the
 * command as it does a hand-wiring's, and prints each hook it took that way, by event and matcher, on a line of
 * its own (THE OVERRIDE in `./hook-ownership.mjs`). `--remove` names every hook it leaves that names the gate
 * file, and why, and never says no gate was installed while one is in the file. A hook in KNOWN MISREADS is named
 * as a mention and left, with exit 0, although it runs the gate: such a hook has to be removed by hand.
 *
 * THE MODE IS KEPT THE WAY THE LEVEL IS. With no `--mode`, a re-run writes the mode of the gate already in
 * the file — `off` too, for a gate disarmed by hand — and says so; only `--mode` changes it, and only a new
 * install gets `observe` by default. Before, `--mode` defaulted to observe on every run, so a user who
 * re-ran this installer to update, as a release note tells them to, switched a block gate to observe.
 */
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

import { AGENTS, TRUST_AFTER_INSTALL, TRUST_AFTER_REMOVE, readAgent, resolveCodexHooksPath } from '../codex/target.mjs';

import {
  COVERAGE_ENV_FLAG,
  GATE_ENV_FLAG,
  GATE_MODES,
  RESUME_SOURCE,
  SESSION_START_EVENT,
  SKILLS_ENV_FLAG,
  TURN_HOOK_ENV_FLAG,
  TURN_HOOK_EVENT,
  isEntrypoint,
  resolveCoverage,
  resolveMode,
  resolveWatchedSkills,
} from './report-progress-gate.mjs';
import {
  NODE_RUNTIME_NAME,
  eventKeys,
  findHooksNamingGate,
  findUnownedHooks,
  hookLabel,
  isReadableGroup,
  leadingAssignments,
  leftAloneReport,
  plainObject,
  readableGroups,
  takenAs,
  tookOverLine,
  unownedReason,
} from './hook-ownership.mjs';

export { hookLabel };

/** The gate file: the exact basename of the path every command this installer writes runs. */
export const HOOK_MARKER = 'report-progress-gate.mjs';
/** Still starts every `describe` written; a describe that does not start with it vetoes ownership. */
export const DESCRIBE_PREFIX = 'agent-skills report-progress gate';
/** The two armed modes `--mode` takes. */
export const MODES = GATE_MODES;
/** Every mode a hook this installer writes can carry: `off` too, which only a re-run keeping a gate that was
 *  disarmed by hand writes, because a re-run keeps the mode it finds. */
export const WRITABLE_MODES = Object.freeze([...GATE_MODES, 'off']);
/** What a NEW install gets when `--mode` is not given: the mode that cannot cost anyone a turn. An existing
 *  install keeps its own mode instead, the way it keeps its level. */
export const DEFAULT_MODE = 'observe';

/**
 * What `./hook-ownership.mjs` needs to tell this installer's hooks from anybody else's, including the
 * exact shape of every command a released version wrote, from `git log -p` on this file across the tags:
 *   v0.13.0–v0.16.1  AGENT_SKILLS_PROGRESS_GATE=<mode> '<node>' '<gate>'
 *   v0.17.0–v0.18.0  …=<mode> AGENT_SKILLS_PROGRESS_GATE_COVERAGE=2 [AGENT_SKILLS_PROGRESS_GATE_SKILLS='<list>'] '<node>' '<gate>'
 *   v0.19.0          …=<mode> AGENT_SKILLS_PROGRESS_GATE_COVERAGE=<level> [… _SKILLS='<list>'] '<node>' '<gate>'
 *   this version     …=<mode> … _COVERAGE=<level> AGENT_SKILLS_PROGRESS_GATE_TURN_HOOK=UserPromptSubmit [… _SKILLS='<list>'] '<node>' '<gate>'
 * `<node>` is `process.execPath` and `<gate>` this file's sibling, each through `shellQuote`. That path ends
 * in whatever the binary that ran the installer was called, on that machine, when it ran, and the hooks
 * outlive both. So the interpreter this installer owns is a single-quoted path whose basename is a
 * Node-compatible runtime's name — `NODE_RUNTIME_NAME`: `node`, `nodejs` or `bun`, an optional version, an
 * optional `.exe`; its own comment says why that pattern — or is the name of the binary running this
 * installer now, which wrote any hook it is about to read back. Measured before this: hooks written under
 * `node-20` and re-read under `node-22` were unclear, which no flag takes, and hooks written under `bun`
 * needed `--adopt`, where 0.19.0 took both by their describe. A Node-compatible runtime written another way in
 * that shape (bare `node`) runs the gate: adoptable, and under this installer's own describe its own. A program
 * that only reads or deletes files there runs nothing of it; any other program is one the reader does not know
 * runs it (`runs` below), so no run without `--adopt` takes that hook.
 */
export const HOOK_IDENTITY = Object.freeze({
  envFlag: GATE_ENV_FLAG,
  gateFile: HOOK_MARKER,
  describePrefix: DESCRIBE_PREFIX,
  variables: Object.freeze([GATE_ENV_FLAG, COVERAGE_ENV_FLAG, TURN_HOOK_ENV_FLAG, SKILLS_ENV_FLAG]),
  interpreter: Object.freeze({ quoted: true, pattern: NODE_RUNTIME_NAME, names: Object.freeze([path.basename(process.execPath)]), runs: NODE_RUNTIME_NAME }),
});
const IDENTITY = HOOK_IDENTITY;
/** How an unowned hook's line describes the shape it is not. */
const OWN_SHAPE = `the gate's own ${GATE_ENV_FLAG}= assignments, a Node-compatible runtime (node, nodejs or bun) and the gate path, single-quoted`;

/** The events the gate needs, with the matcher each is scoped by. */
export const STOP_MATCHER = '*';
export const SUBAGENT_MATCHER = '*';
export const SKILL_MATCHER = 'Skill';
/** `UserPromptSubmit` takes no matcher; `*` is what the `Stop` half, which takes none either, was
 *  observed working with. */
export const TURN_MATCHER = '*';
/** `SessionStart` matcher `resume`: observed firing on `--resume` and not on a fresh start
 *  (adapters/HOOK-OUTPUT-NOTES.md, fifth addendum of 2026-09-14). The gate checks `source` again. */
export const RESUME_MATCHER = RESUME_SOURCE;
/** `PostToolUse` matcher `Agent`: v0.16.1's arming half, and coverage 1's — the one signal
 *  that level reads. Coverage 2 writes `SubagentStart` in its place. */
export const AGENT_MATCHER = 'Agent';

/** The levels `--coverage` accepts. Written into the command so an installed settings entry
 *  cannot be widened by updating the pack alone, and read back out of it so re-running this
 *  script to update keeps the level already chosen. */
export const COVERAGE_LEVELS = Object.freeze([1, 2]);
/** What a NEW install gets when `--coverage` is not given. The header says why it is the
 *  narrower one. An existing install keeps its own level instead. */
export const DEFAULT_COVERAGE_LEVEL = 1;

/** A skill name is a slug. Anything else is refused rather than quoted into a command line:
 *  this script builds a shell command, and the one thing it will not do is build one out of
 *  text it did not check. */
export const SKILL_NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,63}$/;

/**
 * The session waits on both of these, so both ceilings are small. The gate makes no
 * network call and spawns no process: it reads one small file and matches strings, so a
 * hook that has not finished in these budgets is a wedged hook, and killing it is right.
 */
export const STOP_TIMEOUT_SECONDS = 10;
export const POST_TOOL_TIMEOUT_SECONDS = 5;

const USAGE = `Usage: install-report-progress-gate.mjs [--agent claude|codex] [--mode observe|block] [--coverage 1|2] [--skills <names>] [--adopt] [--settings <path>]
       install-report-progress-gate.mjs --remove [--agent claude|codex] [--adopt] [--settings <path>]

--agent  whose hooks to write: claude (the default), in ~/.claude/settings.json, or codex, in
         hooks.json under CODEX_HOME or ~/.codex. Codex runs a hook only after you approve it. In
         Codex the gate arms on one thing, a subagent starting, so --coverage 1 and --skills, which
         read tools Codex does not have, are refused there.

observe  report to stderr what the gate would have blocked; never ends a turn. (default)
block    hold the turn for one more round when an armed turn ends without a progress
         report, at most once per turn at either level. A UserPromptSubmit hook, written
         beside the others, clears the record of the spent block when the next turn starts.

--coverage 1  arm on one thing: a subagent dispatched through the Agent tool. What a new
              install gets when no level is given.
--coverage 2  arm on a subagent of any kind starting, on a skill named in --skills, and on
              a change in the harness's own list of background work.
         With no --coverage, re-running this script keeps the level of the gate already
         in the settings file, and with no --mode it keeps that gate's mode — off too, if
         you disarmed it by hand — so updating the pack never changes what the gate
         enforces: "Kept mode block (already installed in this file)". A new install with
         no --mode gets observe. --skills is not carried over: a re-run that drops a skill
         list says so.

--skills a comma-separated list of skill names to treat as external agents, matched by
         EXACT name (e.g. --skills codex,gpt-researcher). Coverage 2 only. Empty by
         default, and when it is empty no hook is written for it at all. There is no
         matching of command text here, for any binary, ever.

--adopt  also take a hook that RUNS this gate in a shape this installer never writes — a
         hand-wiring, or its own shape with a bare node: --remove removes it, and an install
         replaces it, keeping the level and mode its command runs at when no --coverage or
         --mode is given. It also takes over every hook this installer cannot fully read — a
         wrapper form it does not recognise, the gate file in an option's value or read on the
         stdin of an interpreter or shell (node <<< '<gate>', bash < '<gate>'), a hook whose
         gate name passes through an expansion it does not resolve (G=<gate>.bak; node
         "\${G%.bak}"), its own shape run by a program it does not know (deno, a wrapper script),
         or this installer's own describe over a command that never names the gate file — and
         prints each one: "Took over 1 hook this installer could not fully read: Stop
         (matcher *)." Not needed for this installer's own hooks: a hook whose whole command
         is exactly what a version of it wrote — this gate's own AGENT_SKILLS_PROGRESS_GATE
         assignments, a Node-compatible runtime (node, nodejs or bun, versioned or .exe, or
         the binary running this script) and the gate path, each single-quoted, and nothing
         else — is recognised with no flag, including after Claude Code has dropped its
         describe, and so is a hook that runs the gate under this installer's own describe.
         Never taken, with or without --adopt, for four reasons, each as this installer reads
         the command: a mention (the gate file reaching only a program that does not run it,
         as echo, cat, wc, rm or unlink do — as its argument, on its stdin via a pipe, a
         here-string, a here-document or a < redirection, or in a shell comment, and nowhere
         else in the command, so wc -l < '<gate>' is a mention and node <<< '<gate>' is not);
         a write target (a redirection writes to the gate file, in sh -c, eval, a
         here-document or a substitution too, even in a hook that also runs it); a different
         file (every path with the gate file's name in it ends in another name:
         install-report-progress-gate.mjs, /x/report-progress-gate.mjs/index.mjs); and a
         describe something else wrote. A reason holds only when the command holds no
         expansion this installer does not resolve (the certainty rule, over the whole
         command): a hook with a parameter-expansion operator, indirection, brace expansion or
         arithmetic in it, or whose gate name passes through a substitution feeding a program
         that runs it, is left unclear, taken only by --adopt.
         Known limitation: the reader can misjudge complex, hand-written shell and read a hook
         that runs the gate as a mention: a here-document body that runs it through $(…) or
         backticks, a group or compound command piped into a shell ({ cat '<gate>'; } | bash),
         $'…' quoting, $_ (test -f '<gate>' && node "$_"), arithmetic inside [[, zsh process
         substitution, or a launcher or copy written to another file and run. --remove then
         leaves the hook and exits 0, and no flag takes it. If a hook wraps the gate in shell
         like this, remove it by hand; do not rely on --remove.
         Other known limits: a gate name not written out literally (a glob such as
         [r]eport-progress-gate.mjs, a path read from a file, a symlink under another name) is
         not read as naming it; a group whose hooks is not an array is not read; control flow
         is read by structure (false && node '<gate>' reads as running it); a write through a
         program's argument (sed -i, dd of=, curl -o) is not a write target, so --adopt may
         take it; under --adopt a hook it did not write and cannot fully read is taken, and
         named; a plain mention beside an unrelated \${…} is unclear; and printf -v is handled
         only as unclear. The full list is in adapters/claude-code/README.md, under "Known
         limits of the reading".
         Without --adopt a hook it cannot fully read is never taken, and an install refuses
         and names it. --remove names every hook it leaves that names the gate file, with the
         reason and its kind, and exits 1 while one of them reads as running the gate, or as
         possibly running it.

The gate checks the SHAPE of the report — three section labels, and a state and a
freshness on a running row. It cannot check whether anything in the report is true.`;

function shellQuote(value) {
  return `'${String(value).split("'").join(`'\\''`)}'`;
}

export function resolveHome(env = process.env) {
  return env.HOME || homedir();
}

export function resolveSettingsPath(env = process.env) {
  return path.join(resolveHome(env), '.claude', 'settings.json');
}

export function resolveGatePath() {
  return path.join(path.dirname(fileURLToPath(import.meta.url)), HOOK_MARKER);
}

/**
 * The hook entries, built together because installing one without the other is a
 * broken gate: a Stop hook with nothing to arm it never fires, and a marker writer with
 * no Stop hook writes files nobody reads.
 *
 * The arming flag is written into the command itself rather than left to the ambient
 * environment. Hooks inherit whatever environment Claude Code happened to launch with —
 * a desktop launch inherits no shell profile at all — so a gate that depended on an
 * exported variable would be armed in a terminal session and silently inert in every
 * other one. Here the mode is visible in `settings.json`, on the line that runs it, and
 * editing that one word is how a user disarms the gate without uninstalling it.
 */
export function buildHookEntries({ mode, gatePath, nodePath = process.execPath, skills = [], coverage, agent = 'claude' }) {
  if (!AGENTS.includes(agent)) throw new Error(`agent must be one of: ${AGENTS.join(', ')}`);
  const codex = agent === 'codex';
  // Codex names no `Agent` or `Skill` tool, so the level and the list that read them would arm nothing.
  if (codex && (coverage !== 2 || skills.length > 0)) throw new Error('refusing to write: in Codex the gate reads subagents starting, which is coverage 2, and no skill list');
  if (!WRITABLE_MODES.includes(mode)) throw new Error(`mode must be one of: ${WRITABLE_MODES.join(', ')}`);
  // No default here on purpose. The installer resolves the level from the flag, then the
  // installed gate, then DEFAULT_COVERAGE_LEVEL; a second, silent default in the builder is
  // how a caller would write a level nobody chose.
  if (!COVERAGE_LEVELS.includes(coverage)) throw new Error(`coverage must be one of: ${COVERAGE_LEVELS.join(', ')}`);
  const watched = normaliseSkills(skills);
  if (coverage === 1 && watched.length > 0) {
    throw new Error('refusing to write: --skills needs coverage 2 — the gate at coverage 1 never reads a skill list');
  }

  // The turn hook is declared in every command, so the Stop half knows a UserPromptSubmit half was
  // written beside it — and a command from an older installer, which does not declare it, keeps the
  // behaviour it was installed with.
  const base = `${GATE_ENV_FLAG}=${mode} ${COVERAGE_ENV_FLAG}=${coverage} ${TURN_HOOK_ENV_FLAG}=${TURN_HOOK_EVENT}`;
  const command = `${base} ${shellQuote(nodePath)} ${shellQuote(gatePath)}`;
  // The allowlist rides only on the hook that reads it, so the Stop and SubagentStart
  // commands stay identical whether or not a list was configured.
  const skillCommand = `${base} ${SKILLS_ENV_FLAG}=${shellQuote(watched.join(','))} ${shellQuote(nodePath)} ${shellQuote(gatePath)}`;
  const removal = `remove it by running this installer with ${codex ? '--agent codex ' : ''}--remove`;
  const armed = codex ? 'a turn that started a subagent' : coverage === 2
    ? 'a turn that started a subagent, invoked a listed external-agent skill, or in which the harness started or stopped listing a background task'
    : 'a turn that dispatched a subagent through the Agent tool';

  return {
    stop: {
      type: 'command',
      command,
      timeout: STOP_TIMEOUT_SECONDS,
      describe: {
        block: `${DESCRIBE_PREFIX} (block): on ${armed}, holds the turn for one more round when the final message has no "what is done / what is running / what is next" report, once per turn — the spent block is recorded where nothing inside the turn touches it, and the UserPromptSubmit half clears that record when the next turn starts; it matches the report's shape only and cannot verify anything in it, and ${removal}.`,
        observe: `${DESCRIBE_PREFIX} (observe): on ${armed}, writes to stderr what a blocking gate would have refused in the final message and never holds the turn; it matches the report's shape only and cannot verify anything in it, and ${removal}.`,
        off: `${DESCRIBE_PREFIX} (off): disarmed — it holds no turn and reports nothing until ${GATE_ENV_FLAG} in this command is block or observe, which this installer's --mode sets; ${removal}.`,
      }[mode],
    },
    // The turn boundary, at both levels: what lets the Stop half keep its record of a spent block for
    // exactly one turn.
    turnStart: {
      type: 'command',
      command,
      timeout: POST_TOOL_TIMEOUT_SECONDS,
      describe: `${DESCRIBE_PREFIX} (${mode}, turn start): clears the Stop half's record of a block it spent in the previous turn, so it can block once in this one; it arms nothing and prints nothing, and ${removal}.`,
    },
    // A resume, at coverage 2 only: the level that reads the register is the only level a resume can mislead.
    // Codex's Stop carries no register, so nothing there can be misled.
    sessionStart: coverage !== 2 || codex ? null : {
      type: 'command',
      command,
      timeout: POST_TOOL_TIMEOUT_SECONDS,
      describe: `${DESCRIBE_PREFIX} (${mode}, resume): notes that this session was resumed in a fresh process, whose list of background work starts empty, so the next Stop does not read the old process's tasks as gone; it arms nothing and prints nothing, and ${removal}.`,
    },
    // Exactly one arming half per level. Writing the half a level ignores would cost a Node
    // start per event for nothing; omitting the half it reads would leave a gate that never fires.
    subagentStart: coverage !== 2 ? null : {
      type: 'command',
      command,
      timeout: POST_TOOL_TIMEOUT_SECONDS,
      describe: codex
        ? `${DESCRIBE_PREFIX} (${mode}, arming half): records that this turn started a subagent, which in Codex is the only thing that lets the Stop half fire at all, and ${removal}.`
        : `${DESCRIBE_PREFIX} (${mode}, arming half): records that this turn started a subagent, which is one of the two things that let the Stop half fire at all — the other needs no hook of its own, because the harness hands the Stop payload its own list of background work, and ${removal}.`,
    },
    agentTool: coverage !== 1 ? null : {
      type: 'command',
      command,
      timeout: POST_TOOL_TIMEOUT_SECONDS,
      describe: `${DESCRIBE_PREFIX} (${mode}, arming half): records that this turn dispatched a subagent through the Agent tool, which at coverage 1 is the only thing that lets the Stop half fire at all, and ${removal}.`,
    },
    // Written ONLY when the user named skills. An empty list means no hook at all, so the
    // default install gains no invocation on the `Skill` path.
    skill: watched.length === 0 ? null : {
      type: 'command',
      command: skillCommand,
      timeout: POST_TOOL_TIMEOUT_SECONDS,
      describe: `${DESCRIBE_PREFIX} (${mode}, arming half): records that this turn invoked one of the skills you listed as an external agent (${watched.join(', ')}) — matched by exact name, never by command text, and ${removal}.`,
    },
  };
}

/** Validated, trimmed, de-duplicated, lower-cased. Throws rather than quoting anything
 *  surprising into the command line it is about to write into a settings file. */
export function normaliseSkills(skills) {
  const list = Array.isArray(skills) ? skills : String(skills ?? '').split(',');
  const seen = [];
  for (const raw of list) {
    const name = String(raw).trim();
    if (name === '') continue;
    if (!SKILL_NAME_PATTERN.test(name)) {
      throw new Error(`refusing to write: ${JSON.stringify(name)} is not a plain skill name (letters, digits, and _ . : - only)`);
    }
    const lowered = name.toLowerCase();
    if (!seen.includes(lowered)) seen.push(lowered);
  }
  return seen;
}

/**
 * Every hook that runs this gate, or may, but is not this installer's: where it sits, and which kind
 * it is — `adoptable` (it runs the gate in a shape this installer never writes; `--adopt` can take
 * it), `unclear` (it names the gate file where this installer cannot tell whether the gate runs;
 * never adopted) or `foreign` (a describe something else wrote; never adopted). Scanned over every
 * event key, as removal is, because a hook nobody can see is a hook nobody can remove.
 */
export function findUnownedGateHooks(settings) {
  return findUnownedHooks(settings, IDENTITY);
}

/** One line per unowned hook, saying what it is and what can be done about it. */
function unownedLines(unowned) {
  return unowned.map((hook) => `  - ${hookLabel(hook)}: ${unownedReason(hook.kind, OWN_SHAPE, { why: hook.why })}`);
}

/** What `--adopt` took a hook it could not fully read on, printed under the line naming each one (THE OVERRIDE in `./hook-ownership.mjs`). */
const OVERRIDE_BASIS = '--adopt took each because this installer could not tell whether it ran the gate: it names the gate file, or carries this installer\'s own describe, and writes nothing to the gate file.';
/** How to take such a hook over, where a run without `--adopt` left it. */
const OVERRIDE_ADVICE = 'each hook above that this installer cannot fully read and that does not write to the gate file';

function countOf(count, noun) {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}


/** The groups for one event this script intends to WRITE into, validated. Anything shaped
 *  unexpectedly is refused rather than reshaped: this file is editing a settings file it
 *  does not own, and writing into a shape it misread is how it would corrupt one. */
function eventGroups(settings, event) {
  if (!Object.hasOwn(settings, 'hooks')) return [];
  if (!plainObject(settings.hooks)) throw new Error('refusing to write: the settings "hooks" key is not an object');
  if (!Object.hasOwn(settings.hooks, event)) return [];
  if (!Array.isArray(settings.hooks[event])) throw new Error(`refusing to write: "hooks.${event}" is not an array`);
  for (const group of settings.hooks[event]) {
    if (!plainObject(group) || !Array.isArray(group.hooks)) throw new Error(`refusing to write: a ${event} entry has an unexpected shape`);
  }
  return settings.hooks[event];
}

/**
 * Every place this version can write, and the level decides which: `buildHookEntries` returns
 * `null` for each entry the chosen level does not read, and a null row is not written.
 * Coverage 1 is `Stop` plus `PostToolUse` matcher `Agent`, which is v0.16.1's pair, plus
 * `UserPromptSubmit`. Coverage 2 is `Stop` plus `SubagentStart`, one event that covers every
 * subagent kind, foreground and backgrounded alike. It adds `UserPromptSubmit`, `SessionStart`
 * matcher `resume`, and `PostToolUse` matcher `Skill` only for a configured list. The second
 * family, work in flight at a turn end, needs no ARMING event of its own, because the harness
 * already hands the `Stop` payload its own register of it.
 *
 * `removeHooks` deliberately does NOT read this list. See its own comment.
 */
const HOOK_PLAN = Object.freeze([
  { event: 'Stop', matcher: STOP_MATCHER, key: 'stop' },
  { event: TURN_HOOK_EVENT, matcher: TURN_MATCHER, key: 'turnStart' },
  { event: SESSION_START_EVENT, matcher: RESUME_MATCHER, key: 'sessionStart' },
  { event: 'SubagentStart', matcher: SUBAGENT_MATCHER, key: 'subagentStart' },
  { event: 'PostToolUse', matcher: AGENT_MATCHER, key: 'agentTool' },
  { event: 'PostToolUse', matcher: SKILL_MATCHER, key: 'skill' },
]);

/**
 * Merge both hooks into a parsed settings object without disturbing anything else in it.
 * A hook that wears our name but that we did not write is somebody else's decision, so it
 * is refused rather than replaced.
 */
export function installHooks(settings, { entries, adopt = false }) {
  if (!plainObject(settings)) throw new Error('refusing to write: settings must be a JSON object');

  // Scanned over EVERY event key, not only the ones this version writes: a hook running the
  // gate under an event we no longer touch is still somebody's decision, and stacking a second
  // gate beside it would spend two of the eight shared blocks on one missing report. Every such
  // hook is named, so the refusal is something a user can act on, and `--adopt` lifts it for a
  // hand-wiring and for a hook it cannot fully read that THE OVERRIDE takes — never for any other hook it
  // cannot tell runs the gate, nor one under somebody else's describe.
  const blockers = findUnownedGateHooks(settings).filter((hook) => !(adopt && (hook.kind === 'adoptable' || hook.overridable)));
  if (blockers.length > 0) {
    const lines = ['refusing to write: each hook below already runs this gate, or may, and was not written by this installer.', ...unownedLines(blockers)];
    if (blockers.some((hook) => hook.kind === 'adoptable')) {
      lines.push('Run this script again with --adopt to replace each hook above that runs this gate in a shape this installer never writes with this installer\'s own.');
    }
    if (blockers.some((hook) => hook.overridable)) {
      lines.push(`Run this script again with --adopt to take over ${OVERRIDE_ADVICE} — check first that each is the gate.`);
    }
    throw new Error(lines.join('\n'));
  }
  // Validated only where we are about to WRITE. A shape we misread is a settings file we
  // could corrupt, and these three are the only keys this script edits.
  for (const { event, key } of HOOK_PLAN) {
    if (entries[key]) eventGroups(settings, event);
  }

  // Drop any previous copy of ours wherever it sits, so re-running this to change mode or
  // level replaces the gate instead of stacking a second one beside it, and so the arming
  // half of the level being left does not survive as an orphan beside the new one.
  const { settings: cleaned } = removeHooks(settings, { adopt });
  const hooks = plainObject(cleaned.hooks) ? cleaned.hooks : {};
  for (const { event, matcher, key } of HOOK_PLAN) {
    if (!entries[key]) continue;
    const groups = Array.isArray(hooks[event]) ? hooks[event] : [];
    let group = groups.find((candidate) => candidate.matcher === matcher);
    if (!group) {
      group = { matcher, hooks: [] };
      groups.push(group);
    }
    group.hooks.push(entries[key]);
    hooks[event] = groups;
  }
  cleaned.hooks = hooks;
  return cleaned;
}

/**
 * Remove only our own hooks, and leave the file exactly as we found it otherwise.
 *
 * EVENT-AGNOSTIC ON PURPOSE. It scans every key under `settings.hooks` for a hook in this
 * installer's exact shape (`./hook-ownership.mjs`), rather than iterating the event list this version
 * happens to write. The version before this one did the latter, and the moment that list
 * stopped naming `PostToolUse` — which this version's default install no longer writes —
 * every already-installed user's `PostToolUse` hook became unremovable by `--remove`:
 * left in their settings forever, arming a marker nothing reads.
 *
 * With `adopt`, a hook that runs this gate in any other shape goes too, unless a describe somebody
 * else wrote vetoes it, and so does a hook it cannot fully read that THE OVERRIDE takes. Any other hook it
 * cannot tell runs the gate never goes. `removed` counts every hook taken out; `adopted` and `tookOver`
 * count those two kinds; `unowned` is what still runs the gate afterwards, or may, so no caller can report
 * the gate gone while a hook is still running it.
 */
export function removeHooks(settings, { adopt = false } = {}) {
  if (!plainObject(settings)) throw new Error('refusing to write: settings must be a JSON object');
  let removed = 0;
  let adopted = 0;
  let tookOver = 0;
  for (const event of eventKeys(settings)) {
    const groups = readableGroups(settings, event);
    if (groups === null || groups.length === 0) continue;
    for (const group of groups) {
      const kept = group.hooks.filter((hook) => {
        const taken = takenAs(hook, IDENTITY, { adopt });
        if (taken === 'adopted') adopted += 1;
        if (taken === 'override') tookOver += 1;
        return taken === null;
      });
      removed += group.hooks.length - kept.length;
      group.hooks = kept;
    }
    // Prune what we emptied, so removing leaves no residue behind — and only what we emptied.
    // A group this script could not read is somebody else's, and is put back untouched.
    settings.hooks[event] = settings.hooks[event].filter((group) => !isReadableGroup(group) || group.hooks.length > 0);
    if (settings.hooks[event].length === 0) delete settings.hooks[event];
  }
  if (plainObject(settings.hooks) && Object.keys(settings.hooks).length === 0) delete settings.hooks;
  return { settings, removed, adopted, tookOver, unowned: findUnownedGateHooks(settings) };
}


/**
 * What a command sets one of the gate's variables to, read the way the shell hands it to the gate —
 * or `legible: false` when the command sets it anywhere this reader cannot follow: after `env`,
 * `cd … &&` or `export`, from an expansion, or anywhere else the leading assignments do not account
 * for. Measured before this existed: `env …COVERAGE=2`, a `cd … &&` in front, an `export`, and a
 * double-quoted `"2"` each ran the gate at coverage 2 and were each read as 1, so adopting them
 * narrowed the gate while printing "Kept coverage 1". A level that cannot be read cannot be kept.
 */
function readAssignment(command, name) {
  const assigned = leadingAssignments(command).filter((entry) => entry.name === name);
  const mentions = String(command).match(new RegExp(`(?<![A-Za-z0-9_])${name}=`, 'g'))?.length ?? 0;
  if (mentions !== assigned.length) return { legible: false, value: undefined };
  return { legible: true, value: assigned.at(-1)?.value };
}

/**
 * The gate this installer already wrote into a settings file, read the way the running gate
 * reads its own command: the level and mode come from the assignments in front of it and are
 * resolved by the gate's own `resolveCoverage` and `resolveMode`, not a restatement of them.
 * So a command naming no level — as v0.16.1 wrote it — or an unrecognised one is coverage 1,
 * which is exactly what that gate is running at.
 *
 * Only hooks this installer wrote are read — plus, under `--adopt`, the hooks it is about to
 * adopt or take over, so adopting with no `--coverage` keeps the level the adopted command was running at,
 * exactly as a bare re-run keeps its own. The mode is read from `Stop` by preference, because
 * that is the hook that holds a turn; any other of ours stands in when there is no `Stop`.
 *
 * THE LEVEL IS KEPT ONLY WHEN THERE IS ONE LEVEL TO KEEP. If any of those hooks sets the level
 * where `readAssignment` cannot follow it, or two of them run at different levels, `coverage` is
 * `null` and `unknown` says why: the caller then needs `--coverage`, because any level it picked
 * would be a guess printed as "Kept". Returns `null` when the file holds no gate of ours.
 */
export function readInstalledGate(settings, { adopt = false } = {}) {
  if (!plainObject(settings)) return null;
  const candidates = [];
  for (const event of eventKeys(settings)) {
    for (const group of readableGroups(settings, event) ?? []) {
      for (const hook of group.hooks) {
        const taken = takenAs(hook, IDENTITY, { adopt });
        if (taken === null) continue;
        const adopted = taken !== 'own';
        const level = readAssignment(hook.command, COVERAGE_ENV_FLAG);
        const mode = readAssignment(hook.command, GATE_ENV_FLAG);
        const watched = readAssignment(hook.command, SKILLS_ENV_FLAG);
        candidates.push({
          event,
          matcher: group.matcher,
          adopted,
          coverage: level.legible ? resolveCoverage({ [COVERAGE_ENV_FLAG]: level.value }) : null,
          mode: mode.legible ? resolveMode({ [GATE_ENV_FLAG]: mode.value }) : null,
          // Read only to say, on a re-run that names no --skills, which list it is dropping.
          skills: watched.legible && watched.value !== undefined ? resolveWatchedSkills({ [SKILLS_ENV_FLAG]: watched.value }) : [],
        });
      }
    }
  }
  if (candidates.length === 0) return null;
  // `Stop` first; within an event, a hook this installer wrote over one it is adopting.
  const stops = candidates.filter((entry) => entry.event === 'Stop');
  const lead = stops.find((entry) => !entry.adopted) ?? stops[0]
    ?? candidates.find((entry) => !entry.adopted) ?? candidates[0];
  const unreadable = candidates.find((entry) => entry.coverage === null);
  const levels = new Set(candidates.map((entry) => entry.coverage));
  let unknown = null;
  if (unreadable) {
    unknown = `the command of its ${hookLabel(unreadable)} hook sets ${COVERAGE_ENV_FLAG} somewhere other than a plain assignment at the start of the command — after env, cd … &&, or export, or from an expansion — so this installer cannot read the level the gate really runs at`;
  } else if (levels.size > 1) {
    unknown = `its hooks run at different levels: ${candidates.map((entry) => `${hookLabel(entry)} at ${entry.coverage}`).join(', ')}`;
  }
  const skills = [...new Set(candidates.flatMap((entry) => entry.skills))];
  const events = [...new Set(candidates.map((entry) => entry.event))];
  return { coverage: unknown ? null : lead.coverage, mode: lead.mode, adopted: lead.adopted, unknown, skills, events };
}

/** One line naming where the level came from. A silent level is the defect this replaced. */
function describeLevel({ named, existing, coverage }) {
  const other = coverage === 1 ? 2 : 1;
  const change = `Pass --coverage ${other} to ${other > coverage ? 'widen' : 'narrow'} it`;
  if (named !== null) {
    if (!existing) return `Set coverage ${coverage}.`;
    if (existing.coverage === null) return `Set coverage ${coverage} (no single level could be read from the gate already in this file).`;
    return existing.coverage === coverage
      ? `Set coverage ${coverage} (unchanged).`
      : `Set coverage ${coverage} (was ${existing.coverage}).`;
  }
  if (existing) {
    const source = existing.adopted ? 'read from the adopted hook' : 'already installed in this file';
    return `Kept coverage ${coverage} (${source}). ${change}.`;
  }
  return `Set coverage ${coverage} (the default for a new install). ${change} — what that adds, and what it costs, is below.`;
}

/**
 * The mode this run writes, KEPT THE WAY THE LEVEL IS: the one `--mode` names; with none, the mode of the gate
 * already in the file — `off` included, so a gate disarmed by hand stays disarmed; with neither, `DEFAULT_MODE`.
 * Through 0.19.0 `--mode` defaulted to observe on every run, so re-running this installer to update,
 * which is what a release note tells a user to do, switched a block gate to observe. A mode that cannot be read from
 * the installed hooks is not guessed at: that run gets the default, and says so.
 */
export function resolveInstallMode({ named = null, existing = null } = {}) {
  return named ?? existing?.mode ?? DEFAULT_MODE;
}

/** One line saying which mode this run wrote and where it came from, when a gate was already in the file. */
function describeMode({ named, existing, mode }) {
  if (!existing) return null;
  if (named === null) {
    if (existing.mode === null) {
      return `Mode ${mode}, the default — the mode the gate already in this file ran in could not be read from its command. Pass --mode observe or --mode block to choose it.`;
    }
    const source = existing.adopted ? 'read from the adopted hook' : 'already installed in this file';
    if (mode === 'off') return `Kept mode off (${source}): the gate is disarmed, and holds no turn and reports nothing. Pass --mode observe or --mode block to arm it.`;
    return `Kept mode ${mode} (${source}). Pass --mode ${mode === 'block' ? 'observe' : 'block'} to change it.`;
  }
  if (existing.mode === null || existing.mode === mode) return null;
  return `Set mode ${mode} (was ${existing.mode}).`;
}

async function readSettings(settingsPath) {
  let raw;
  try {
    raw = await readFile(settingsPath, 'utf8');
  } catch (error) {
    if (error && error.code === 'ENOENT') return {};
    throw new Error(`refusing to write: settings file is unreadable (${error.message})`);
  }
  if (raw.trim() === '') return {};
  try {
    const parsed = JSON.parse(raw);
    if (!plainObject(parsed)) throw new Error('settings file is not a JSON object');
    return parsed;
  } catch (error) {
    // Never clobber a file we could not understand.
    throw new Error(`refusing to write: settings file is not valid JSON (${error.message})`);
  }
}

async function writeSettings(settingsPath, settings) {
  await mkdir(path.dirname(settingsPath), { recursive: true });
  const temporary = `${settingsPath}.${process.pid}.tmp`;
  await writeFile(temporary, `${JSON.stringify(settings, null, 2)}\n`);
  await rename(temporary, settingsPath);
}

/** What the gate does in Codex, and what it cannot see there. Observed on 0.180.0 (`../NOTES.md`). */
const CODEX_LIMITS = [
  '',
  'ARMED ON ONE THING, and on nothing else: a subagent started in this turn (SubagentStart).',
  'Every other turn ends exactly as it would with the gate absent.',
  '',
  'It checks the SHAPE of the final message: that a "what is done", a "what is running" and a',
  '"what is next" section are present, and that a running row carries a literal state and a',
  'freshness. It cannot check whether anything in the report is true.',
  '',
  'WHAT IT CANNOT SEE IN CODEX, and can in Claude Code:',
  '  - a command left running in the background: Codex does not list background work when a turn',
  '    ends, so nothing arms on it, and a report that denies it is not refused;',
  '  - a skill you would name with --skills: Codex reads a skill as a file and has no tool for it.',
  '',
  '',
];

function parseArguments(argv) {
  const options = { agent: 'claude', mode: null, modeGiven: false, coverage: null, settingsPath: null, skills: [], skillsGiven: false, remove: false, adopt: false, help: false };
  let skillsGiven = false;
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--mode') {
      index += 1;
      options.mode = argv[index] ?? '';
    } else if (argument === '--coverage') {
      index += 1;
      const value = argv[index] ?? '';
      // Compared as exact text, so `2.0`, ` 2` and `02` are refused rather than read as a
      // number: this flag decides how often a turn can be held, and a guess is not good enough.
      if (value !== '1' && value !== '2') throw new Error('--coverage must be 1 or 2');
      options.coverage = Number(value);
    } else if (argument === '--agent') {
      index += 1;
      options.agent = readAgent(argv[index]);
    } else if (argument === '--settings') {
      index += 1;
      options.settingsPath = argv[index] ?? '';
    } else if (argument === '--skills') {
      index += 1;
      skillsGiven = true;
      options.skillsGiven = true;
      options.skills = normaliseSkills(argv[index] ?? '');
    } else if (argument === '--remove') options.remove = true;
    else if (argument === '--adopt') options.adopt = true;
    else if (argument === '--help' || argument === '-h') options.help = true;
    else throw new Error(`unknown argument: ${argument}`);
  }
  if (options.help) return options;
  if (options.remove) {
    if (options.mode) throw new Error('--remove takes no --mode');
    if (skillsGiven) throw new Error('--remove takes no --skills');
    if (options.coverage !== null) throw new Error('--remove takes no --coverage');
    return options;
  }
  if (options.agent === 'codex') {
    if (options.coverage === 1) throw new Error('--coverage 1 reads the Agent tool, which Codex does not have, so it would arm nothing there');
    if (skillsGiven) throw new Error('--skills reads the Skill tool, which Codex does not have, so it would arm nothing there');
    options.coverage = 2;
  }
  // No default here: a re-run keeps the mode of the gate already in the file, as it keeps the level, so the
  // default — for a new install only — is resolved once the file has been read (`resolveInstallMode`).
  options.modeGiven = options.mode !== null;
  if (options.modeGiven && !MODES.includes(options.mode)) throw new Error(`--mode must be one of: ${MODES.join(', ')}`);
  return options;
}

export async function main(argv = process.argv.slice(2), context = {}) {
  const { env = process.env, stdout = process.stdout, stderr = process.stderr } = context;
  let options;
  try {
    options = parseArguments(argv);
  } catch (error) {
    stderr.write(`${error.message}\n${USAGE}\n`);
    return 1;
  }
  if (options.help) {
    stdout.write(`${USAGE}\n`);
    return 0;
  }

  const codex = options.agent === 'codex';
  const settingsPath = options.settingsPath || (codex ? resolveCodexHooksPath(env) : resolveSettingsPath(env));
  try {
    const settings = await readSettings(settingsPath);
    if (options.remove) {
      // Named before removal, because removal edits `settings` in place.
      const unownedBefore = options.adopt ? findUnownedGateHooks(settings) : [];
      const adoptable = unownedBefore.filter((hook) => hook.kind === 'adoptable');
      const takenOver = unownedBefore.filter((hook) => hook.overridable);
      const { settings: pruned, removed, adopted, tookOver, unowned } = removeHooks(settings, { adopt: options.adopt });
      // Every hook still naming the gate file that this installer reads as not running it: named below, so that no run calls a
      // file clean while one is in it (LEFT ALONE in `./hook-ownership.mjs`).
      const leftAlone = findHooksNamingGate(pruned, IDENTITY);
      // Written only when something was removed: a run that removed nothing leaves the file byte
      // for byte as it found it.
      if (removed > 0) await writeSettings(settingsPath, pruned);
      const report = [];
      if (removed > 0) report.push(`Removed ${countOf(removed, 'report-progress gate hook')} from ${settingsPath}.`);
      if (options.adopt) {
        if (adopted > 0) report.push(`Adopted ${adopted} of them: ${adopted === 1 ? 'a hook' : 'hooks'} that ran this gate in a shape this installer never writes — ${adoptable.map(hookLabel).join(', ')}.`);
        // A hook taken although it could not be fully read is said out loud, on a line of its own.
        if (tookOver > 0) report.push(tookOverLine(takenOver), OVERRIDE_BASIS);
        if (adopted === 0 && tookOver === 0) report.push('Adopted none: no hook in this file ran this gate in a shape this installer never writes.');
      }
      // THE GATE IS GONE ONLY WHEN NOTHING RUNS IT. This branch once printed "No report-progress
      // gate was installed … Nothing changed." and exited 0 while two hooks the harness had stripped
      // of describe kept running the gate. So every hook left running it is named, with what can be done about it,
      // and the run fails: what was asked for — the gate out of this file — did not happen.
      if (unowned.length === 0) {
        if (leftAlone.length > 0) {
          report.push(...leftAloneReport(leftAlone, { removed, settingsPath }));
        } else {
          report.push(removed > 0
            ? 'No turn will be held again unless you install it back.'
            : `No report-progress gate was installed in ${settingsPath}. Nothing changed.`);
        }
        stdout.write(`${report.join('\n')}\n`);
        if (codex && removed > 0) stdout.write(TRUST_AFTER_REMOVE);
        return 0;
      }
      if (report.length > 0) stdout.write(`${report.join('\n')}\n`);
      const still = [
        `${removed > 0 ? 'The gate is not gone' : 'Nothing was removed, and the gate is not gone'}: ${countOf(unowned.length, 'hook')} in ${settingsPath} still ${unowned.length === 1 ? 'runs' : 'run'} it, or may, and this installer did not write ${unowned.length === 1 ? 'it' : 'them'}.`,
        ...unownedLines(unowned),
      ];
      if (unowned.some((hook) => hook.kind === 'adoptable')) {
        still.push(`To remove each hook above that runs this gate in a shape this installer never writes, run this script again with ${codex ? '--agent codex ' : ''}--remove --adopt.`);
      }
      if (unowned.some((hook) => hook.overridable)) {
        still.push(`To take over ${OVERRIDE_ADVICE}, run this script again with ${codex ? '--agent codex ' : ''}--remove --adopt — check first that each is the gate.`);
      }
      still.push(...leftAloneReport(leftAlone));
      stderr.write(`${still.join('\n')}\n`);
      return 1;
    }

    // Named, then installed, then the default. The middle step is the point: re-running this
    // script to pick up a new version must never be the thing that changes what it enforces.
    const existing = readInstalledGate(settings, { adopt: options.adopt });
    // Checked before the fallback below, which would otherwise turn an unreadable level into the
    // default and print it as kept.
    if (options.coverage === null && existing && existing.coverage === null) {
      throw new Error(`refusing to write: there is no single coverage level to keep in ${settingsPath}: ${existing.unknown}. Name the level with --coverage 1 or --coverage 2.`);
    }
    const coverage = options.coverage ?? existing?.coverage ?? DEFAULT_COVERAGE_LEVEL;
    if (coverage === 1 && options.skills.length > 0) {
      const source = options.coverage !== null
        ? 'You named --coverage 1.'
        : existing
          ? `The gate already installed in ${settingsPath} runs at coverage 1, and a re-run keeps that.`
          : 'Coverage 1 is what a new install gets.';
      throw new Error(`refusing to write: --skills needs coverage 2. ${source} At coverage 1 the gate never reads a skill list, so that hook would run on every Skill call and arm nothing. Add --coverage 2 to widen it.`);
    }

    // The mode the same way as the level: named, then installed, then the default.
    const mode = resolveInstallMode({ named: options.mode, existing });
    const entries = buildHookEntries({ mode, gatePath: resolveGatePath(), skills: options.skills, coverage, agent: options.agent });
    // Named before installing, because installing edits `settings` in place.
    const unownedBefore = options.adopt ? findUnownedGateHooks(settings) : [];
    const adoptable = unownedBefore.filter((hook) => hook.kind === 'adoptable');
    const takenOver = unownedBefore.filter((hook) => hook.overridable);
    const updated = installHooks(settings, { entries, adopt: options.adopt });
    await writeSettings(settingsPath, updated);

    stdout.write(mode === 'off'
      ? `Installed the report-progress gate into ${settingsPath}, disarmed (off), as the gate already there was.\n`
      : `Installed the ${mode} report-progress gate into ${settingsPath}.\n`);
    if (options.adopt) {
      if (adoptable.length > 0) {
        stdout.write(`Adopted ${countOf(adoptable.length, 'hook')} that ran this gate in a shape this installer never writes, and replaced ${adoptable.length === 1 ? 'it' : 'them'}: ${adoptable.map(hookLabel).join(', ')}.\n`);
      }
      // A hook replaced although it could not be fully read is said out loud, on a line of its own.
      if (takenOver.length > 0) stdout.write(`${tookOverLine(takenOver)}\n${OVERRIDE_BASIS}\n`);
      if (adoptable.length === 0 && takenOver.length === 0) stdout.write('Adopted none: no hook in this file ran this gate in a shape this installer never writes.\n');
    }
    if (!codex) stdout.write(`${describeLevel({ named: options.coverage, existing, coverage })}\n`);
    const modeLine = describeMode({ named: options.mode, existing, mode });
    if (modeLine) stdout.write(`${modeLine}\n`);
    // Like the mode, a skill list is not carried over, so an update that drops one says so rather
    // than narrowing what arms the gate in silence.
    if (!options.skillsGiven && existing && existing.skills.length > 0) {
      const count = existing.skills.length;
      stdout.write(`Skill list not kept — the gate already in this file treated ${existing.skills.join(', ')} as external agent${count === 1 ? '' : 's'}, and this run named no --skills. Pass --skills ${existing.skills.join(',')}${coverage === 1 ? ' --coverage 2' : ''} to keep ${count === 1 ? 'it' : 'them'}.\n`);
    }
    // The hook that makes "once per turn" true is new, and an update that adds it says so.
    if (existing && !existing.events.includes(TURN_HOOK_EVENT)) {
      stdout.write(`Added a ${TURN_HOOK_EVENT} hook: the gate already in this file had none, so its record of a spent block did not outlast a re-arm later in the same turn. With it, the gate blocks at most once per turn.\n`);
    }
    if (!codex && coverage === 2 && existing && !existing.events.includes(SESSION_START_EVENT)) {
      stdout.write(`Added a ${SESSION_START_EVENT} hook (matcher ${RESUME_MATCHER}): without it, the first turn after resuming a session in a fresh process read the old process's background work as gone, and cost one block.\n`);
    }
    stdout.write((codex ? CODEX_LIMITS : coverage === 1 ? [
      '',
      'ARMED ON ONE THING, and on nothing else:',
      '  - a subagent dispatched through the Agent tool in this turn (PostToolUse, matcher',
      '    Agent). That is v0.16.1\'s arming signal exactly.',
      '',
      'Every other turn ends exactly as it would with the gate absent — with one exception,',
      'costing one block, once: the marker is per session and is cleared by the Stop that',
      'ends the turn, so a turn that armed and then died without one (a crash, a kill)',
      'leaves it behind.',
      '',
      'It checks the SHAPE of the final message: that a "what is done", a "what is',
      'running" and a "what is next" section are present, and that a running row carries',
      'a literal state and a freshness. It cannot check whether a count is real, whether a',
      'child id exists, or whether an observation ever happened — a message that satisfies',
      'this gate can still be wrong, and only a reader can catch that.',
      '',
      'WHAT IT CANNOT SEE AT THIS LEVEL, stated plainly because the alternative is finding out later:',
      '  - a subagent started by anything but an Agent tool call — SubagentStart is not read;',
      '  - an external agent, including one a skill runs — --skills is a coverage 2 option;',
      '  - the harness\'s own list of background work, which this level never reads: a',
      '    workflow or a background shell launched in a turn arms nothing, and a report',
      '    saying "Running: none" beside work the harness lists as running is not refused.',
      '',
      'WHAT --coverage 2 ADDS, AND WHAT IT COSTS. It arms on a subagent of any kind starting,',
      'on a skill you name, and on a change in the harness\'s list of background work. The',
      'cost: more turns are held — a change in that list arms a turn with no tool call at',
      'all. Neither level blocks more than once in a turn.',
      '',
    ] : [
      '',
      'ARMED ON THREE THINGS, and on nothing else:',
      '  - a subagent started in this turn (SubagentStart, any kind except a workflow\'s own',
      '    children, which the third item covers at a better moment);',
      options.skills.length > 0
        ? `  - one of the skills you listed as an external agent: ${options.skills.join(', ')};`
        : '  - a skill you have listed as an external agent — none listed, so nothing here;',
      '  - a CHANGE in the harness\'s own list of background work between this turn\'s end and',
      '    the last one — something new appeared, or something that was running is no longer',
      '    listed. A task that is merely still running arms nothing, so a dev server left in',
      '    the background does not make every turn for the rest of the session owe a report.',
      '',
      'Every other turn ends exactly as it would with the gate absent — with two exceptions,',
      'each costing one block, once, and each worth hearing about before rather than after:',
      '  - the marker is per session and is cleared by the Stop that ends the turn, so a turn',
      '    that armed and then died without one (a crash, a kill) leaves it behind;',
      '  - a background result arriving while you ask something trivial arms that trivial turn.',
      'Resuming a session in a fresh CLI process starts the background list empty again. The',
      'SessionStart hook written beside the gate (matcher resume) notes the resume, so that',
      'first turn does not read the old process\'s work as gone.',
      '',
      'It checks the SHAPE of the final message: that a "what is done", a "what is',
      'running" and a "what is next" section are present, and that a running row carries',
      'a literal state and a freshness. Where the harness listed work as still running, it',
      'also refuses a report that says "Running: none" or claims there is no lifecycle',
      'evidence — that is contradiction detection, not verification. It still',
      'cannot check whether a count is real, whether a child id exists, or whether an',
      'observation ever happened — a message that satisfies this gate can still be wrong,',
      'and only a reader can catch that.',
      '',
      'WHAT IT STILL CANNOT SEE, stated plainly because the alternative is finding out later:',
      '  - a foreground external agent — a bare `codex exec` in a Bash call — unless you have',
      '    listed the skill that runs it. There is no command-text matching here, deliberately:',
      '    a false positive would demand a progress report because a commit message mentioned',
      '    codex. Backgrounding such a call makes it visible, exactly, with no guessing;',
      '  - the individual children of a workflow. A workflow of twelve agents is one entry in',
      '    the harness\'s list and owes one row, not twelve;',
      '  - background work that starts and finishes inside one turn, which the list is never',
      '    sampled in time to see.',
      '',
    ]).join('\n'));
    if (codex) {
      stdout.write(`${{
        block: 'Block mode holds the turn for one more round, at most once per turn, and then stands down.',
        observe: 'Observe mode never holds a turn. It hands Codex what it would have blocked as a warning for\nyou, which the terminal app shows and codex exec does not print.',
        off: 'Off: every hook this wrote still runs on its event and does nothing.',
      }[mode]}\n\n`);
    } else if (mode === 'block') {
      stdout.write([
        'Block mode holds the turn for one more round, at most once per turn, and then stands',
        'down: if the next message still has no report, the turn ends anyway. That ceiling is',
        'not politeness. Claude Code ends a turn after 8 consecutive Stop blocks, the budget is',
        'shared with every other Stop hook you have installed, and when it runs out the',
        'result comes back as a success with an empty answer.',
        'What keeps it to once is a record of the spent block that nothing inside the turn',
        'touches, and the UserPromptSubmit hook written beside the gate, which clears that',
        'record when the next turn starts. UserPromptSubmit was observed firing at every turn',
        'start and never inside a continuation. A turn it does not fire for (slash-command',
        'turns are untested) cannot block while an earlier turn\'s block is still on record,',
        'rather than blocking twice. Keep the hooks together: without that one, the gate',
        'blocks once per session, not once per turn.',
        '',
      ].join('\n'));
    } else if (mode === 'observe') {
      stdout.write([
        'Observe mode never holds a turn. It writes what it would have blocked to stderr,',
        'which Claude Code shows you and does not deliver to the model. Read a day of that',
        'before arming --mode block.',
        '',
      ].join('\n'));
    } else {
      stdout.write([
        'Off: every hook this wrote still runs on its event and does nothing, as before this',
        'run. Arm it with --mode observe or --mode block.',
        '',
      ].join('\n'));
    }
    stdout.write((mode === 'off' ? [
      `Remove it entirely: run this script with ${codex ? '--agent codex ' : ''}--remove.`,
      '',
    ] : [
      `Disarm without uninstalling: change ${GATE_ENV_FLAG}=${mode} to`,
      `${GATE_ENV_FLAG}=off in the commands this wrote, and change nothing else in them: a`,
      'command that is no longer exactly what this installer writes is not recognised as its',
      'own, and a re-run keeps the gate off. Remove it entirely: run this script with',
      `${codex ? '--agent codex ' : ''}--remove.`,
      '',
    ]).join('\n'));
    const written = Object.fromEntries(Object.entries(entries).filter(([, entry]) => entry !== null));
    stdout.write(`\nHooks written:\n${JSON.stringify(written, null, 2)}\n`);
    if (codex) stdout.write(TRUST_AFTER_INSTALL);
    return 0;
  } catch (error) {
    stderr.write(`${error.message}\n`);
    return 1;
  }
}

// Imported from the gate rather than restated: the two files ship side by side, and two
// copies of this decision are how one of them drifts back. Restated as a raw path
// comparison, it was false through the symlink the Skills CLI installs — this installer
// wrote no settings, printed nothing, and exited 0, which reads exactly like success.
if (isEntrypoint(import.meta.url)) {
  process.exitCode = await main();
}
