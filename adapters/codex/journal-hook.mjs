#!/usr/bin/env node
// The event -> observation mapping for the Codex adapter.
//
// VERIFIED on Codex 0.180.0, 2026-12-27: run in real sessions, every mapped event
// Codex sent was recorded with its fields (../NOTES.md, addendum of that date).
// It was first written from OpenAI's documentation alone, and every field name
// it had assumed turned out right.
//
// Codex has two extensibility surfaces. `notify` runs one program with the event
// as a CLI argument, for the end of a turn only. `hooks` (hooks.json, or [hooks]
// in config.toml) has the tool-level events and Claude Code's shape. This file
// is built on the second; the first adds nothing `Stop` does not give here.
//
// Three rules this file lives by (see ../README.md for the full versions,
// and for a Codex-specific sharpening of rule 1 that Claude Code's own
// adapter did not need to state, because Claude Code's documented hook
// output side was never exercised or confirmed to steer behaviour the way
// Codex's is explicitly documented to):
//   1. It never fails the call it observes -- every path ends in
//      process.exit(0), whatever happened along the way, and this script
//      never writes anything to its own stdout (see journal-hook.sh).
//   2. It never blocks -- bounded timeouts on both the stdin read and the
//      `agent-journal observe` spawn.
//   3. It bypasses nothing -- it always shells out to `agent-journal
//      observe`, which redacts. It never appends to the journal itself.

// Longest a single field value is allowed to be before this script
// truncates it itself. Mirrors the Claude Code adapter's own value and the
// same reasoning: a client-side courtesy ahead of redact.ts's own
// 262144-byte whole-event cap (src/redact.ts), not a substitute for it.
const MAX_FIELD_CHARS = 4000;

// How long to wait for the hook payload to fully arrive on stdin before
// giving up. Codex closes stdin promptly; this is a safety net against a
// harness that never does, per rule 2, at the Claude Code adapter's own value.
const STDIN_TIMEOUT_MS = 1500;

// How long `agent-journal observe` itself gets before this script stops
// waiting on it. Codex itself stops a SessionEnd hook after 1 s, or after up to
// 3 s when the hook asks for that, as hooks-fragment.json does; a whole call took
// about 0.1 s.
const OBSERVE_TIMEOUT_MS = 3000;

function truncate(value, max) {
  if (typeof value !== 'string' || value.length <= max) return value;
  return `${value.slice(0, max)}...(truncated ${value.length - max} more chars)`;
}

// Only for fields expected to arrive as plain strings. Anything else is a
// shape this script was not built against, and the field is dropped: absent
// stays absent, never a thrown error that could touch rule 1.
function str(value) {
  return typeof value === 'string' ? value : undefined;
}

// tool_input arrives as an object that varies by tool, and tool_response as a
// string for every tool seen so far. Rather than special-case any tool, this
// renders whatever came through, so the mapping does not depend on Codex's tool
// names.
function summarize(value) {
  if (value === undefined || value === null) return '';
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value);
  } catch {
    return '[unserializable]';
  }
}

/**
 * Map one Codex hook payload to an agent-journal observation, or `null` if
 * this event has nothing to record. `null` is the expected outcome for most
 * event names this adapter sees -- see the `default` case below for exactly
 * which, and why each is left unmapped on purpose.
 *
 * A mapping may also carry `subject`: what the observation is ABOUT, which is
 * the key `agent-journal trace` indexes it under. Four of the seven mapped
 * events set one (tool_call, tool_result, subagent_start, subagent_stop) and
 * three deliberately do not: session_start, session_end and turn_end are
 * about the session, which the envelope's own `session` field already
 * carries, and compact is about nothing a reader would search for by name.
 * An invented subject on those would be a key matching every one of them,
 * which is worse than no key at all.
 */
export function mapPayload(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;

  // On every payload, a subagent's included, where it is the parent's.
  const sessionId = str(payload.session_id)?.trim() || undefined;

  switch (payload.hook_event_name) {
    case 'SessionStart':
      // `harness` is hardcoded: nothing in the payload names it. Codex also
      // fires this after each compaction, with source "compact", so a long
      // session records more than one session_start, as in Claude Code.
      return { kind: 'session_start', sessionId, fields: { harness: 'codex', cwd: str(payload.cwd) } };

    case 'SessionEnd':
      return { kind: 'session_end', sessionId, fields: { reason: str(payload.reason) } };

    case 'Stop':
      // A turn another Stop hook sent back records one turn_end for each stop.
      return {
        kind: 'turn_end',
        sessionId,
        fields: { turn: truncate(str(payload.last_assistant_message), MAX_FIELD_CHARS) },
      };

    case 'PreToolUse':
      // A shell command is `Bash` with `tool_input.command`. `agent_id` is on
      // the payload only when a subagent made the call.
      return {
        kind: 'tool_call',
        sessionId,
        // The TOOL NAME, not the call id: it is the thing a later reader
        // actually knows to search for ("did I really run Bash here?"), and
        // `trace` matches a subject exactly, never as a substring, so
        // `Bash:toolu_01…` would be findable by nobody. The call id stays in
        // `data.callId`, which `show` now renders -- that is how a reader
        // picks the right one out of several Bash calls.
        subject: str(payload.tool_name),
        agentId: str(payload.agent_id),
        fields: {
          tool: str(payload.tool_name),
          input: truncate(summarize(payload.tool_input), MAX_FIELD_CHARS),
          callId: str(payload.tool_use_id),
        },
      };

    case 'PostToolUse':
      // Fires for a failed command too, with its error text and no exit code,
      // and not at all for one still running when the turn ends.
      return {
        kind: 'tool_result',
        sessionId,
        // Same subject as the matching tool_call, deliberately: one
        // `trace <tool>` lists the call and its result together, and
        // `data.callId` is what pairs a specific two.
        subject: str(payload.tool_name),
        agentId: str(payload.agent_id),
        fields: {
          tool: str(payload.tool_name),
          callId: str(payload.tool_use_id),
          summary: truncate(summarize(payload.tool_response), MAX_FIELD_CHARS),
        },
      };

    case 'SubagentStart':
      return {
        kind: 'subagent_start',
        sessionId,
        // The agent id, which is the only identifier on this payload a later
        // reader could hold -- `agent_type` names a class, not an instance.
        subject: str(payload.agent_id),
        agentId: str(payload.agent_id),
        fields: { agentId: str(payload.agent_id), purpose: str(payload.agent_type) },
      };

    case 'SubagentStop':
      // `status` is the fixed literal "stopped": the payload carries the
      // child's last message and nothing that says success or failure.
      return {
        kind: 'subagent_stop',
        sessionId,
        subject: str(payload.agent_id),
        agentId: str(payload.agent_id),
        fields: { agentId: str(payload.agent_id), status: 'stopped' },
      };

    case 'PostCompact':
      // PreCompact is not mapped: there is one `compact` kind, and recording
      // it before the compaction has happened risks one that never completed.
      return { kind: 'compact', sessionId, fields: { reason: str(payload.trigger) } };

    default:
      // Deliberately unmapped (README.md has the full accounting):
      //  - UserPromptSubmit: fires at the start of a turn, and no kind means that.
      //  - PreCompact: see PostCompact above.
      //  - PermissionRequest: its hook output chooses allow or deny, so an
      //    observer there could become the thing that denies the call.
      //  - Interrupt: a cutoff mid-turn, which no kind fits.
      //  - heartbeat: nothing Codex sends fires on a timer or on idle.
      //  - a tool-failure event: Codex has none; see PostToolUse above.
      //  - anything else, a future or renamed event included.
      return null;
  }
}

async function readStdin(timeoutMs) {
  const reader = (async () => {
    const chunks = [];
    for await (const chunk of process.stdin) chunks.push(chunk);
    return Buffer.concat(chunks).toString('utf8');
  })();
  const timeout = new Promise((resolve) => {
    setTimeout(() => resolve(''), timeoutMs).unref?.();
  });
  return Promise.race([reader, timeout]).catch(() => '');
}

async function main() {
  const workspace = process.env.AGENT_JOURNAL_WORKSPACE;
  if (!workspace || !workspace.trim()) return; // unconfigured: nothing to do

  const raw = await readStdin(STDIN_TIMEOUT_MS);
  if (!raw || !raw.trim()) return;

  let payload;
  try {
    payload = JSON.parse(raw);
  } catch {
    return; // malformed payload: nothing to observe, nothing to report
  }

  const mapped = mapPayload(payload);
  if (!mapped) return;

  const { spawnSync } = await import('node:child_process');

  // AGENT_JOURNAL_CMD lets this run before `agent-journal` is on PATH --
  // e.g. in a dev checkout, `AGENT_JOURNAL_CMD="node /abs/path/to/packages/agent-journal/dist/bin.js"`.
  // Split on whitespace only: no support for an argument containing one.
  const commandSpec = (process.env.AGENT_JOURNAL_CMD || 'agent-journal').trim().split(/\s+/);
  const [bin, ...preArgs] = commandSpec;
  if (!bin) return;

  // Every flag goes out as `--flag=value`, never as `--flag value`. In the
  // space-separated form a value that itself begins with `--` parses as the
  // NEXT flag name, agent-journal reports a valueless flag and exits 2, and
  // the whole observation is lost. A markdown horizontal rule opening an
  // assistant message (`---`) is the everyday way that happens, and it is
  // not confined to `turn`: `reason`, `trigger` and a string-valued
  // `tool_input` all come from harness text this script does not control.
  // Rule 1 means this script ignores that exit code, so the loss would be
  // silent AND leave no `void` behind for `coverage` to show -- the one
  // failure mode the observation plane exists to prevent. `--flag=value`
  // cannot be misread: the name ends at the first `=`, and everything after
  // it is the value, `--` prefix, embedded `=`, newlines and all. See
  // `flags()` in src/cli.ts.
  const args = [...preArgs, 'observe', `--workspace=${workspace}`, `--kind=${mapped.kind}`];
  // `--subject` is what makes an observation FINDABLE. `agent-journal trace`
  // indexes an event's subject, so `trace Bash` lists every Bash tool_call and
  // tool_result; without one, an observation can only be reached by a uuid no
  // command prints, which made the cite-an-observation loop unreachable in
  // practice. Only set where the payload carries something a later reader
  // would actually search for -- absent stays absent, never a placeholder.
  if (typeof mapped.subject === 'string' && mapped.subject.trim()) {
    args.push(`--subject=${mapped.subject}`);
  }
  for (const [field, value] of Object.entries(mapped.fields)) {
    if (typeof value !== 'string' || !value.trim()) continue; // absent stays absent
    args.push(`--${field}=${value}`);
  }

  const childEnv = { ...process.env };
  if (mapped.sessionId) childEnv.AGENT_JOURNAL_SESSION = mapped.sessionId;
  if (mapped.agentId) childEnv.AGENT_JOURNAL_AGENT = mapped.agentId;

  // The result -- exit code, stdout, stderr, even a spawn error such as an
  // unresolvable `bin` -- is deliberately never inspected. Rule 1 applies
  // to a redaction refusal (agent-journal's own exit 1) exactly as much as
  // to a missing binary: this script does not get to fail the call either
  // way.
  spawnSync(bin, args, { env: childEnv, stdio: 'ignore', timeout: OBSERVE_TIMEOUT_MS });
}

main()
  .catch(() => {})
  .finally(() => process.exit(0));
