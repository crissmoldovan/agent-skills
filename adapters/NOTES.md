# Hook contract notes — observed, not assumed

Dated 2026-09-08. Written for Tasks 5 and 6 (the Claude Code and Codex adapters).

**How to read this file.** Every claim below is tagged:

- **OBSERVED** — I captured this myself: a real `claude -p` headless run, in a
  throwaway project, piping its hook payload to a logging script, and I read the
  resulting log with my own eyes. The JSON shown is copy-pasted from that log
  (home-directory path segments masked — see "Masking" below).
- **DOCUMENTED (in-binary)** — found via `strings` on the installed Claude Code
  binary itself (`/opt/homebrew/Caskroom/claude-code@latest/2.1.258/claude`),
  which has its own hook-reference text and error messages baked in. This is the
  vendor's own current documentation for the exact build installed on this
  machine — more reliable than external docs or memory, but **not** something I
  triggered and watched fire. Treat as a strong hint, not a verified contract.
- **NOT OBSERVED** — attempted and did not fire, or not attempted, with what I
  tried noted. Absence here is evidence of absence *in this environment*, not
  proof the event doesn't exist.

Tasks 5/6: build the OBSERVED events with confidence. Treat DOCUMENTED-only
events as unverified in your README/reference, per the brief. Do not treat a
NOT-OBSERVED event as nonexistent — say so, the way this file does.

**Masking.** Several captured payloads carry `transcript_path` under
the user's home directory (`.../.claude/projects/...`). I have replaced the
home prefix with `~` below
and note it here rather than reproduce a real home path. One captured
`compact_summary` also echoed the user's own email address from ambient system
context; I have not reproduced that field's full text for this reason (its
existence and shape are described in prose instead). No API keys, tokens, or
other credentials appeared in anything captured.

---

## Step 1 — the configuration shape, read from `~/.claude/settings.json`

**OBSERVED** (read-only — this file was never modified; see "Cleanup" at the
bottom for the byte-for-byte check).

Top-level structure:

```json
{
  "hooks": {
    "SessionStart": [
      {
        "matcher": "startup",
        "hooks": [
          { "type": "command", "command": "...", "timeout": 300, "statusMessage": "...", "async": true, "asyncRewake": true, "rewakeMessage": "...", "rewakeSummary": "..." }
        ]
      }
    ]
  }
}
```

- Hooks live under a top-level `"hooks"` key.
- Each event name (`"SessionStart"` here) maps to an **array of matcher
  groups**. Each group has a `"matcher"` (a string — here `"startup"`, one of
  the values documented for `SessionStart`'s source) and a `"hooks"` array.
- Each entry in that array is one hook definition. The one on this machine has
  `"type": "command"` and a `"command"` string. Beyond the two required fields,
  this real example also carries `timeout` (seconds), `statusMessage` (shown
  while running), `async`/`asyncRewake` (let the hook keep running after the
  turn and wake the session later), and `rewakeMessage`/`rewakeSummary` (text
  injected on wake). Not all of these are documented as hook-input fields; they
  configure the hook's own execution, separate from what the hook receives.
- The real `command` is a `sh -c '<script>' <arg0> <arg1> <arg2>` invocation.
  **Important nuance, confirmed by Step 2/3 below:** the `$0`/`$1`/`$2`
  positional arguments in that command are *literal strings the settings
  author baked into the command string* (a node binary path and a package
  name) — **not** values the harness injects from the hook payload. In every
  payload I captured, `ARGS` (the command's own `argv`, i.e. `$*` inside the
  probe script) was **empty**. The harness's own contribution to a command hook
  is JSON on stdin; anything appearing as positional args comes only from what
  the settings author wrote into the `command` string itself. This matters for
  Task 5: don't expect the harness to append CLI arguments for you.

## Step 2/3 — Claude Code: events actually triggered

Method: built a throwaway project at `$(mktemp -d)/probe` (outside this repo,
outside `~/.claude/`), with its own `.claude/settings.json` wiring every
candidate event name to a logging script (`journal-probe.sh`, exactly as given
in the brief — captures ARGS and STDIN with a timestamp). Ran multiple
`claude -p "..."` headless invocations with `cwd` inside that project (plus
`-c`/`--permission-mode` variants to reach subagents and compaction), then read
the resulting log. Project-scoped `.claude/settings.json` **was** honoured for
hooks — no fallback to `--settings` was needed. Everything below is from that
log.

### hook_event_name values seen (own eyes, exact spelling)

```
SessionStart   (12x)   UserPromptSubmit (9x)   PreToolUse   (7x)
PostToolUse    (5x)    Stop              (9x)   SessionEnd  (11x)
SubagentStart  (1x)    SubagentStop      (2x)   PreCompact  (2x)
PostCompact    (1x)
```

All arrived as **JSON on stdin**, never as ARGS. This holds across every event
type observed.

### SessionStart — OBSERVED, 3 distinct `source` values seen

```json
{"session_id":"fe8266f9-...","transcript_path":"~/.claude/projects/.../fe8266f9-....jsonl",
 "cwd":"/private/var/.../probe","scratchpad_dir":"/private/tmp/.../scratchpad",
 "hook_event_name":"SessionStart","source":"startup"}
```

- `source:"startup"` — a fresh `claude -p` invocation.
- `source:"resume"` — a `claude -p -c "..."` continuing a prior session. This
  variant also carried extra keys not present on `"startup"`:
  `seconds_since_last_response`, `context_tokens`, `prompt_cache_likely_expired`,
  `estimated_cache_write_usd`.
- `source:"compact"` — fired automatically as a new "leg" the instant
  compaction finished (see PostCompact below); carried a `model` key instead of
  the resume-specific ones.

Keys common to all three: `session_id`, `transcript_path`, `cwd`,
`scratchpad_dir`, `hook_event_name`, `source`.

**Caveat on `scratchpad_dir`:** this key was present on *every* event in every
run, always pointing at a path under `/private/tmp/...`. I cannot confirm
whether this is a standard Claude Code hook field or an artifact of the sandbox
this probing session itself runs inside (this conversation's own system prompt
describes a "scratchpad directory" concept, and the nested `claude -p` process
may be inheriting something from that environment). Task 5 should not build a
hard dependency on `scratchpad_dir` being present in an ordinary user
environment without re-checking there.

### UserPromptSubmit — OBSERVED

```json
{"session_id":"...","transcript_path":"~/...","cwd":"...","scratchpad_dir":"...",
 "prompt_id":"1599a89e-...","permission_mode":"default",
 "hook_event_name":"UserPromptSubmit","prompt":"List the files in this directory..."}
```

Adds `prompt_id`, `permission_mode` (seen value: `"default"` — `manual` was
requested via `--permission-mode manual` on one run but the payload still read
`"default"`; inconclusive, see "Not observed" below), and `prompt` (the raw
user text).

**Mapping note:** `UserPromptSubmit` is OBSERVED and real, but it maps to
**none of the fourteen `OBSERVATION_KINDS`** (`session_start`, `session_end`,
`turn_end`, `tool_call`, `tool_result`, `tool_failure`, `permission`,
`subagent_start`, `subagent_stop`, `compact`, `heartbeat`, `environment`,
`path_claim`, `void`). It fires at the *start* of a turn, before the model has
done anything — `turn_end` is the nearest kind by name but is defined as the
end of a turn, not its start, so this is not a fuzzy-match case. This is an
event available on the wire and deliberately left unwired, not one that was
missed: Task 5/6 should not invent a kind for it, and a future reader should
not assume its absence from the adapter means it wasn't seen.

### PreToolUse / PostToolUse — OBSERVED, all three pasted (fix round 1: `Read`
and `Agent` were previously asserted in prose only — re-ran the probe and
captured all three verbatim, per the review finding)

**`Bash`:**

```json
{"session_id":"...","...":"...","prompt_id":"...","permission_mode":"default",
 "effort":{"level":"xhigh"},
 "hook_event_name":"PreToolUse","tool_name":"Bash",
 "tool_input":{"command":"ls -la \"...\"","description":"List files in the working directory"},
 "tool_use_id":"toolu_01Dz6TmJrR6pixJyKLFYaGw2"}
```

```json
{"...":"...","hook_event_name":"PostToolUse","tool_name":"Bash",
 "tool_input":{"command":"ls -la \"...\"","description":"..."},
 "tool_response":{"stdout":"total 24\n...","stderr":"","interrupted":false,"isImage":false,"noOutputExpected":false},
 "tool_use_id":"toolu_01Dz6TmJrR6pixJyKLFYaGw2","duration_ms":617}
```

**`Read`:**

```json
{"session_id":"...","transcript_path":"~/.claude/projects/.../....jsonl",
 "cwd":"/private/var/.../probe","scratchpad_dir":"...","prompt_id":"...",
 "permission_mode":"default","effort":{"level":"xhigh"},
 "hook_event_name":"PreToolUse","tool_name":"Read",
 "tool_input":{"file_path":"/private/var/.../probe/sample2.txt"},
 "tool_use_id":"toolu_0177u7zmDjqyasqxn7wKKa53"}
```

```json
{"...":"...","hook_event_name":"PostToolUse","tool_name":"Read",
 "tool_input":{"file_path":"/private/var/.../probe/sample2.txt"},
 "tool_response":{"type":"text","file":{
   "filePath":"/private/var/.../probe/sample2.txt",
   "content":"hello from probe two\n","numLines":2,"startLine":1,"totalLines":2}},
 "tool_use_id":"toolu_0177u7zmDjqyasqxn7wKKa53","duration_ms":2}
```

**`Agent`** (a subagent dispatch):

```json
{"...":"...","hook_event_name":"PreToolUse","tool_name":"Agent",
 "tool_input":{"description":"Reply with done","prompt":"reply with the word done",
   "subagent_type":"general-purpose","run_in_background":false},
 "tool_use_id":"toolu_01DMBHktLa6zCZCvVtXivE98"}
```

```json
{"...":"...","hook_event_name":"PostToolUse","tool_name":"Agent",
 "tool_input":{"description":"Reply with done","prompt":"reply with the word done",
   "subagent_type":"general-purpose","run_in_background":false},
 "tool_response":{"status":"completed","prompt":"reply with the word done",
   "agentId":"aca300ad1ae87e8bc","agentType":"general-purpose",
   "harnessNoteCount":0,"harnessTailCount":0,"harnessSectionHash":"ef3f4d58fd63c712",
   "content":[{"type":"text","text":"done"}],
   "resolvedModel":"claude-opus-5[1m]","totalDurationMs":1536,"totalTokens":40912,
   "totalToolUseCount":0,"usage":{"input_tokens":2,"cache_creation_input_tokens":40907,
   "cache_read_input_tokens":0,"output_tokens":3,"output_tokens_details":{"thinking_tokens":0},
   "server_tool_use":{"web_search_requests":0,"web_fetch_requests":0},"service_tier":"standard",
   "cache_creation":{"ephemeral_1h_input_tokens":0,"ephemeral_5m_input_tokens":40907},
   "inference_geo":"not_available","iterations":[{"input_tokens":2,"output_tokens":3,
   "cache_read_input_tokens":0,"cache_creation_input_tokens":40907,
   "cache_creation":{"ephemeral_5m_input_tokens":40907,"ephemeral_1h_input_tokens":0},
   "type":"message"}],"speed":"standard"}},
 "tool_use_id":"toolu_01DMBHktLa6zCZCvVtXivE98","duration_ms":1537}
```

- `tool_name` and `tool_input` are present and shaped exactly like the tool's
  own arguments.
- `tool_use_id` is present on both `PreToolUse` and the matching `PostToolUse`
  for the same call — confirmed identical across all three tool types above.
- `effort` is present (an object, `{"level": "xhigh"}` here) on tool-context
  hooks; **absent** on session-lifecycle events like `SessionStart`/`SessionEnd`
  — matches an in-binary doc string found separately (see Documented section).
- `tool_response` is tool-specific: Bash gets
  `{stdout,stderr,interrupted,isImage,noOutputExpected}`; Read gets
  `{type,file:{filePath,content,numLines,startLine,totalLines}}`; Agent gets
  `{status,prompt,agentId,agentType,content,resolvedModel,totalDurationMs,
  totalTokens,totalToolUseCount,usage:{...}}` — all pasted above, not inferred.
- **Important negative case, itself an observation:** when a tool call is
  denied at the permission layer before it runs (e.g. `Read` on a path outside
  the project directory, or `Bash "exit 7"` under default permissions), the
  `PreToolUse` event still fires with the same shape, but **no matching
  `PostToolUse` follows** — the harness fires PreToolUse before the permission
  check resolves, not after. Task 5 must not assume every `PreToolUse`
  `tool_use_id` gets a paired `PostToolUse`.

### SubagentStart / SubagentStop — OBSERVED

Triggered by prompting the top-level session to "use the Task tool to launch a
general-purpose subagent." The tool the model actually calls for this is named
**`Agent`** in `tool_name` (not `Task`) — confirmed directly in the
`PreToolUse`/`PostToolUse` pair that bracket the subagent's own
`SubagentStart`/`SubagentStop`.

```json
{"session_id":"...","...":"...","prompt_id":"...","agent_id":"a73cac92a2fbb653e",
 "agent_type":"general-purpose","hook_event_name":"SubagentStart"}
```

```json
{"...":"...","agent_id":"a73cac92a2fbb653e","agent_type":"general-purpose",
 "permission_mode":"default","effort":{"level":"xhigh"},
 "hook_event_name":"SubagentStop","stop_hook_active":false,
 "agent_transcript_path":"~/.claude/projects/.../subagents/agent-a73cac92a2fbb653e.jsonl",
 "last_assistant_message":"done","background_tasks":[],"session_crons":[]}
```

- `SubagentStart` is lean: `agent_id`, `agent_type`, plus the common session
  fields. No `tool_name`/`tool_input` here — that lives on the parent's
  `PreToolUse` for the `Agent` tool call, not on `SubagentStart` itself.
- `SubagentStop` adds `agent_transcript_path` (the subagent's own transcript,
  separate from the parent's), `last_assistant_message` (the subagent's final
  text), `stop_hook_active`, `background_tasks`, `session_crons`.
- **A surprising, confirmed finding:** internal compaction summarisation is
  itself implemented as a subagent dispatch. During a real `/compact`, I
  observed a `SubagentStop` with `"agent_type": ""` (empty string) sandwiched
  between `PreCompact` and the post-compaction `SessionStart`. Its
  `last_assistant_message` was the `<analysis>…<summary>…</summary>` text that
  then reappears verbatim as `PostCompact`'s `compact_summary`. No matching
  `SubagentStart` was logged for this one — worth flagging to Task 5/6 as an
  event pairing that isn't always 1:1.

### PreCompact / PostCompact — OBSERVED (trigger: manual)

Reached by chaining several `claude -p -c "..."` turns to build up context,
then issuing `claude -p -c "/compact"`.

```json
{"session_id":"...","...":"...","prompt_id":"...",
 "hook_event_name":"PreCompact","trigger":"manual","custom_instructions":null}
```

```json
{"...":"...","hook_event_name":"PostCompact","trigger":"manual",
 "compact_summary":"<analysis>\n...\n</analysis>\n\n<summary>\n...\n</summary>"}
```

- `trigger` was `"manual"` both times I saw it (I only exercised `/compact`
  explicitly; never got a real auto-compact to fire — the one automatic
  attempt via a small `--autocompact` budget wasn't tried, noted under "Not
  observed"). The in-binary docs (see below) list `"manual"`/`"auto"` as the
  two values.
- `custom_instructions` was present and `null` on `PreCompact` (a `/compact`
  with no extra instructions).
- **A real trap I hit and Task 5/6 should design around:** issuing `/compact`
  when the CLI itself judges there isn't enough conversation to compact
  (its own reply was literally "Not enough messages to compact.") **still
  fired `PreCompact`** — but no `PostCompact` followed, and the session ended
  normally right after. A hook that assumes `PreCompact` implies compaction
  actually happens will be wrong some of the time; only `PostCompact` (or the
  next `SessionStart` with `source:"compact"`) confirms it went through.
- `PostCompact` fires, then a fresh `SessionStart` with `source:"compact"`
  fires in the same instant (same `session_id`, same `prompt_id`), then
  `SessionEnd`. Order observed: `PreCompact` → (internal `SubagentStop`) →
  `SessionStart(source=compact)` → `PostCompact` → `SessionEnd`.

### Stop — OBSERVED

```json
{"...":"...","hook_event_name":"Stop","stop_hook_active":false,
 "last_assistant_message":"...","background_tasks":[],"session_crons":[]}
```

No `tool_name`/`tool_input` — this is a session-lifecycle event, confirmed
absent every time.

### SessionEnd — OBSERVED

```json
{"session_id":"...","transcript_path":"~/...","cwd":"...","scratchpad_dir":"...",
 "prompt_id":"...","hook_event_name":"SessionEnd","reason":"other"}
```

Only `reason` value seen was `"other"` (every headless `-p` run ends this way).
Never saw `permission_mode` on this event. Did not observe any other `reason`
value — a normal interactive `/exit` or Ctrl-C might produce a different one;
not tested here.

## Events attempted but NOT OBSERVED to fire

- **`PermissionRequest`** — attempted twice: (1) asking for a `Read` outside
  the project directory and a `Bash "exit 7"` under default permissions — both
  were denied client-side (the model was told "requires approval" / "haven't
  granted it yet" in its own reply) with **no corresponding hook event at all**
  in the log, just a `PreToolUse` with nothing after it; (2) re-running with
  `--permission-mode manual` — the flag did not change the `permission_mode`
  value seen in payloads (`"default"` throughout) and no `PermissionRequest`
  fired. Headless mode may resolve permission entirely without going through
  this hook (there is no human to prompt), or it may require an interactive
  TTY. **Do not treat this event as verified for a headless/CI adapter.**
- **`PostToolUseFailure`** — attempted twice: a `Bash "exit 7"` (never actually
  ran — blocked at the permission layer, see above) and an `Edit` with an
  `old_string` guaranteed absent from the target file. In the second case the
  model's own reply claimed it made the call and got the exact error text back
  ("String to replace not found in file...") — **but no `PreToolUse`,
  `PostToolUse`, or `PostToolUseFailure` at all appears in the log for that
  turn.** I cannot tell whether the harness suppressed the hook for a
  client-side-validated tool error, or whether the model asserted a tool call
  it did not actually make (self-reported behaviour with no corroborating
  event — precisely the gap this task exists to catch). Either way: **not
  observed**, and Task 5/6 must not assume this event exists or is named this
  way without further testing in an environment that can watch the raw
  transcript, not just the model's prose.
- **`Notification`** — not attempted; no reliable way found to force one from
  a scripted headless run (the in-binary docs describe it as tied to
  interactive-session notifications).
- **`PostToolBatch`** — named in the in-binary docs (see below) but never seen
  fire in any run; not deliberately attempted (unclear how to force a batched
  tool call from a text prompt).
- **A real auto-triggered `PreCompact`** (`trigger:"auto"`) — only reached
  compaction via the explicit `/compact` command; never drove context high
  enough (or found the right `--autocompact` flag combination) to observe an
  automatic one. Documented as a valid `trigger` value; not personally
  observed.

## `heartbeat` — not a gap, structurally unavailable from a hook surface

This is stronger than "not observed" and belongs in its own section so a
future reader doesn't go looking for a `heartbeat` hook that could plausibly
exist and simply wasn't tried yet. It cannot.

Spec §7.3 makes `heartbeat` load-bearing: session liveness is classified
active/stale/ended from "recent appends *and* fresh heartbeat" — i.e. it needs
a signal that keeps arriving even when the agent is doing nothing, to tell a
genuinely-idle-but-still-attached session apart from one that's gone.

No harness event surveyed here (OBSERVED or DOCUMENTED) fires on a timer or on
idle. Every event this file records — `SessionStart`, `UserPromptSubmit`,
`PreToolUse`/`PostToolUse`, `SubagentStart`/`SubagentStop`,
`PreCompact`/`PostCompact`, `Stop`, `SessionEnd` — fires **only when the agent
takes an action or the session changes phase.** A hook fires only when the
agent acts. There is no hook that fires *because time passed and nothing
happened*, because a hook is, by construction, a reaction to something the
harness just did — it has no independent clock and no notion of "still here,
just thinking."

Concretely: the closest thing to a periodic signal in everything captured here
is `Stop` (fires once per turn, when the agent stops responding) — but a
`heartbeat` synthesised from `Stop` would be indistinguishable from
`turn_end`, and would go silent for exactly the case §7.3 cares about: a
session that is open and attached but between turns, or waiting on something
that isn't a tool call. A hook-derived "heartbeat" proves the agent *acted
recently*, which is already `turn_end`'s job — it proves nothing about whether
the session is still alive *right now*, which is the only thing `heartbeat`
was for.

This is why §7.3 already carries a stale-before-lost rule, and why §7.6 gives
path claims a TTL "rather than relying on liveness alone" — both provisions
read as the spec already having conceded this limitation without naming its
mechanical cause. The cause, confirmed here: **no hook-based harness can emit
a true heartbeat, because a hook only exists to answer "the agent just did
something," never "the agent is still there and hasn't done anything."**

**Consequence for Tasks 5/6: do not wire `heartbeat`.** It is not deferred to
a later plan, not a TODO, not something a smarter adapter could add later from
the same hook surface. A real fix would need a harness capability that isn't a
hook at all (e.g. a supervising process polling the session, or the harness
itself emitting an idle-timer event neither Claude Code nor Codex is
documented or observed to have) — out of scope for an hooks-only adapter by
construction, not by oversight. Say this plainly in the adapter READMEs
(`adapters/*/README.md`) and in `references/adapters.md` (Task 6) so nobody
re-derives this from scratch later.

## DOCUMENTED (in-binary strings, not triggered) — Claude Code

Found via `strings` on the installed CLI binary
(`/opt/homebrew/Caskroom/claude-code@latest/2.1.258/claude`), which has
embedded reference text (apparently used for an internal help/skill surface)
and its own error messages. Quoted verbatim from the binary, not from memory or
external web docs:

- The binary's own error for a bad hook name: *"Not a recognized hook event.
  Common events: PreToolUse, PostToolUse, UserPromptSubmit, SessionStart,
  SessionEnd, Stop."*
- An embedded hooks reference table lists these event names (Event | Matcher |
  Purpose), several of which I did not trigger above:

  | Event | Matcher | Purpose (as documented in-binary) |
  |---|---|---|
  | PermissionRequest | Tool name | Run before permission prompt |
  | PreToolUse | Tool name | Run before tool, can block |
  | PostToolUse | Tool name | Run after successful tool |
  | PostToolUseFailure | Tool name | Run after tool fails |
  | Notification | Notification type | Run on notifications |
  | Stop | - | Run when Claude stops (including clear, resume, compact) |
  | PreCompact | "manual"/"auto" | Before compaction |
  | PostCompact | "manual"/"auto" | After compaction (receives summary) |
  | UserPromptSubmit | - | When user submits |
  | SessionStart | - | When session starts |

- Also present as valid tool-lifecycle values in the binary's own hook-output
  validation strings: `"PostToolBatch"`, and `"Stop" | "SubagentStop"` (grouped
  together in output-schema docs, confirming `SubagentStop` is a recognised
  sibling of `Stop` rather than a separate ad hoc name). One string reads:
  *"Converting Stop hook to SubagentStop for ... (subagents trigger
  SubagentStop)"* — i.e. internally a subagent's own Stop is renamed
  SubagentStop before dispatch. This matches what I separately observed live.
- `executeSubagentStartHooks` and `executeSessionStartHooks` both exist as
  named functions in the binary, consistent with `SubagentStart` and
  `SessionStart` both being real, harness-invoked hook points (not just
  vocabulary).
- Documented hook-input stdin JSON shape (from the same embedded text):
  `session_id`, `tool_name`, `tool_input`, `tool_response` (PostToolUse only) —
  all of which match what I actually captured above.
- Documented hook JSON **output** schema (i.e. what a hook may print to stdout
  to influence the harness) includes `continue`, `stopReason`,
  `suppressOutput`, `decision`, `reason`, `hookSpecificOutput.hookEventName`,
  `hookSpecificOutput.additionalContext`, and a newer
  `hookSpecificOutput.permissionDecision` (`allow`/`deny`/`ask`/`defer`) for
  `PreToolUse`/`PermissionRequest`. **I did not test any of this output side —
  everything above is about what a hook receives, not what Task 5/6's script
  should return.** If the adapter ever needs to block or annotate (it
  shouldn't, per its own "never fails the call it observes" rule), this is
  documentation only, not verified behaviour.
- One string explicitly ties `effort` to tool-context hooks: *"Present for
  hooks that fire within a tool-use context (PreToolUse, PostToolUse, Stop,
  SubagentStop, etc.) ... absent for session-lifecycle hooks."* — matches the
  observation above.

## Addendum, 2026-09-14 — the in-flight register, `SubagentStart`, settings-key tolerance

**OBSERVED.** Five headless runs on Claude Code 2.1.181, macOS, in a throwaway
directory outside any repository, with `--setting-sources project` (so none of
the machine's own hooks loaded) and a `--settings` file whose only hooks appended
their raw payload to a log. Run to answer probes P1–P4 of
`docs/superpowers/notes/2026-09-14-report-progress-gate-coverage.md`, which
blocked the `report-progress` gate's register work on them. Three of the runs
were driven over `--input-format stream-json` on a single process, because of
the first finding below.

### `background_tasks[]` belongs to the PROCESS, not to the session id

A `claude -p` run that starts background work, followed by `claude -p --resume
<the same session id>`, reports the **same `session_id`** on both `Stop` payloads
and an **empty `background_tasks[]`** on the second one. Three `sleep` shells
listed as `running` at the first `Stop` were simply not there at the next.

The register is the live CLI process's own list. Resuming a session in a new
process starts it empty, and anything a hook remembered under that session id
from the previous process describes work that process took with it. A hook that
keys state by `session_id` — every hook in this repository does — must treat the
first `Stop` after a resume as a fresh start rather than as evidence that
something ended.

Multi-turn observation of a live register therefore needs one process:
`--input-format stream-json`, writing one user message per turn and waiting for
each `result` line before sending the next.

### P1 — ids ARE stable across `Stop`s within one process

Two background shells launched in turn 1 kept byte-identical `id`s across four
consecutive `Stop` payloads in the same process:

```
STOP#1 msg="READY" ids= bejhcps9x:shell:running bf5ghd4gt:shell:running
STOP#2 msg="TWO"   ids= bejhcps9x:shell:running bf5ghd4gt:shell:running
STOP#3 msg="THREE" ids= bejhcps9x:shell:running bf5ghd4gt:shell:running
STOP#4 msg="FOUR"  ids= bejhcps9x:shell:running bf5ghd4gt:shell:running
```

Repeated in a second run with a third shell (`bwcx6g2up`, identical over three
`Stop`s). An id-set comparison between consecutive `Stop`s is therefore sound
**within a process**, and says nothing across one.

### P2 — the register matched every launch, and completion REMOVES the entry

The register was compared against the only independent source of the same ids:
the launch's own `PostToolUse`. A backgrounded `Bash` call returns
`tool_response.backgroundTaskId`; a backgrounded `Agent` call has its
`SubagentStart.agent_id`. Across the runs, **six launches produced six register
entries with exactly those ids** — none missing, none extra, no filtering seen:

```
post Bash bgId=bkmqf9cbf cmd=sleep 420        (tool_response keys: stdout,
post Bash bgId=bm85swcf3 cmd=sleep 421         stderr, interrupted, isImage,
post Bash bgId=bo5202l4p cmd=sleep 422         noOutputExpected, backgroundTaskId)
STOP#1 ids= bkmqf9cbf bm85swcf3 bo5202l4p
```

**A completed task disappears from the array rather than changing status.**
Observed twice, for both kinds:

```
STOP#1 tasks=[{"id":"bwcx6g2up","type":"shell","status":"running", ...},
              {"id":"ab23da7e0210096d6","type":"subagent","status":"running", ...}]
STOP#2 tasks=[{"id":"bwcx6g2up","type":"shell","status":"running", ...}]
```

and, for a shell that finished between two turns:

```
STOP#1 "READY" tasks=[{"id":"b8lbyvudm","type":"shell","status":"running", ...}]
STOP#2          tasks=[]
```

`status` was the string `"running"` on **every** entry in every payload captured.
No terminal status value was ever seen on this array, so a consumer cannot learn
from it that anything completed — only that it is no longer listed. Absence is
not a terminal state and must not be reported as one.

### `type` has a third value, and a `subagent` entry's `id` is its `agent_id`

`../NOTES.md` and the 2026-09-14 probe both recorded `type` as `"shell"` or
`"workflow"`. A **backgrounded `Agent`-tool subagent** is a third shape:

```json
{"id":"ab23da7e0210096d6","type":"subagent","status":"running",
 "description":"Reply with pong","agent_type":"general-purpose"}
```

Its `id` is the same value as the `agent_id` on that subagent's own
`SubagentStart`/`SubagentStop`, and the entry carries `agent_type` where a shell
carries `command`. So a backgrounded subagent is visible **twice** — once as a
`SubagentStart`, once as a register entry. Do not enumerate the `type` values in
code: count entries by `status` and `id` and let an unknown `type` through.

### A background completion produces a turn of its own

Confirmed, and it matters to anything that acts at `Stop`. When the backgrounded
subagent finished, the harness delivered a `UserPromptSubmit` whose `prompt` was
a `<task-notification>` block (`<task-id>`, `<tool-use-id>`, `<output>` …), the
model answered it, and a **full `Stop` fired for that answer** — ahead of the
next real user message, which arrived as its own `UserPromptSubmit` afterwards:

```
SubagentStop  id=ab23da7e0210096d6
UserPromptSubmit prompt="<task-notification>…"
STOP#2 msg="The subagent replied: **pong**"    tasks=[…the shell only…]
UserPromptSubmit prompt="Use the Bash tool in the foreground to run sleep 45…"
STOP#3 …
```

A `Stop` hook therefore sees the arrival of a background result as an ordinary
turn end, one turn after the fact at the latest, with the finished entry already
gone from the register.

### P3 — `SubagentStart` is a valid settings key, and an unknown key did not poison the file

`SubagentStart` in `settings.json` under matcher `*` was accepted and fired, with
exactly these keys (lean, as `../NOTES.md` already records):

```
SubagentStart agent_id=a8ac5a4997d438a4a agent_type="general-purpose"
  keys=session_id,transcript_path,cwd,agent_id,agent_type,hook_event_name
```

A settings file carrying a **deliberately invented** event key beside a real one:

```json
{"hooks": {"Stop": [ … ], "ThisEventDoesNotExistAtAll": [ … ]}}
```

still fired its `Stop` hook. So an unknown event key was tolerated rather than
invalidating the file on this build. Two limits on that result: it is one build
(2.1.181), and `--help` states that in print mode "settings files that fail
validation are silently ignored (no error dialog is shown)" — the failure this
probe was checking for is silent by design, which is exactly why it was checked
by whether a *sibling* hook still fired rather than by looking for an error.

### P4 — matcher `*` works for `SubagentStart`

Every `SubagentStart` above was installed under `matcher: "*"`, the same matcher
the `Stop` half already uses. No event-specific matcher syntax was needed.

### Still open

- **P5, the per-invocation cost of a Node hook process on a real machine** — not
  measured. Nothing in the gate's design turns on it; it is the number to have
  before anyone proposes a `PostToolUse` matcher `*` hook.
- **P6, whether a `workflow-subagent`'s `SubagentStart` can fire while no turn is
  open** — not attempted; no Workflow was run in these five runs, so
  `agent_type: "workflow-subagent"` is carried from the 2026-09-14 probe and not
  re-observed here.
- **Interactive sessions** — everything above is headless. Background work and
  idle arrivals are where an interactive session is most likely to differ.

### Cleanup

The throwaway directory, its settings files and its logs live outside this
repository and outside `~/.claude/`. Nothing in `~/.claude/settings.json` was
read, written, or needed: every run passed `--setting-sources project` from a
directory with no project settings, plus its own `--settings` file. Background
`sleep` processes started by the probe were left to exit on their own timers.

## Step 4 — Codex

**Could not gather any evidence. No Codex CLI is installed on this machine.**

What I tried:
- `command -v codex` / `which codex` — not found.
- `brew list | grep -i codex` — no formula/cask.
- `npm ls -g --depth=0 | grep -i codex` — nothing global.
- `pip3 show codex` — not found.
- A broad `find` for anything named `*codex*` turned up only: (a) the
  `openai-codex` marketplace's **Claude Code plugin** named `codex`, enabled in
  `~/.claude/settings.json` (`"codex@openai-codex": true`) — this is a plugin
  *for* Claude Code, not a standalone Codex CLI, and it doesn't expose a
  hook runtime of its own to probe; and (b) an unrelated `~/.codex/` data
  directory belonging to some other, unrelated personal application (contents
  suggest a personal-assistant app — dictation history, a "pets" folder, goal
  tracking — nothing resembling a coding-agent hook system). I did not explore
  further inside it: it isn't the tool this task is about, and per this task's
  constraints I'm not touching or reading further into unrelated personal data
  that isn't needed for the brief.

**Conclusion for Task 6:** there is no route to empirical Codex evidence in
this environment. Build the Codex adapter against Codex's published hook
documentation only, and mark it **unverified** — plainly, per the brief — not
as a footnote.

## Addendum, 2026-12-27 — Codex 0.180.0, captured

Step 4 above found no Codex to run. This addendum supersedes its conclusion for the events below, and only
for them. Captured with `codex exec` in a throwaway repository whose own `.codex/hooks.json` ran a script
that appended each payload to a file; the project was trusted, and the hooks allowed, for those processes
alone. macOS, model runs at high effort.

**Configuration, OBSERVED.** `hooks.json` holds `{"hooks": {<Event>: [{matcher, hooks: [{type, command,
timeout}]}]}}`, the shape of Claude Code's settings. A key Codex does not know (`describe`) is accepted. A
`SessionEnd` timeout over 3 s is cut to 3 s, with a warning. A command runs through a shell, in the
session's folder.

**Payloads, OBSERVED.** Every one carries `session_id`, `transcript_path`, `cwd`, `hook_event_name` and,
except `SessionEnd`, `permission_mode`; every one inside a turn also `turn_id`, which Claude Code does not send.

| Event | Its own fields | Seen |
| --- | --- | --- |
| `SessionStart` | `source` | `startup` |
| `UserPromptSubmit` | `prompt` | Once per turn, before anything else; not again when `Stop` sends the turn back, and not for a subagent |
| `PreToolUse` | `tool_name`, `tool_input`, `tool_use_id` | A shell command is `Bash` with `tool_input.command`. Its working folder is the payload's `cwd`, not in `tool_input`. Subagent tools are `collaborationspawn_agent` and `collaborationwait_agent`, their message encrypted |
| `PostToolUse` | the same and `tool_response` | Absent for a command still running when the turn ended |
| `SubagentStart` | `agent_id`, `agent_type` | `default`, with the parent's `session_id` and its own `turn_id` |
| `SubagentStop` | the same, `last_assistant_message`, `agent_transcript_path`, `stop_hook_active` | After the child's answer |
| `Stop` | `last_assistant_message`, `stop_hook_active` | `true` on the `Stop` after a block. No `background_tasks`, with a `sleep` left running |
| `SessionEnd` | `reason` | `other` |

**From a second set of runs that day, OBSERVED,** with the journal adapter installed beside the capture:

- A failed command (`cat` of a file that is not there) fires `PostToolUse`, its error text in
  `tool_response` and no exit code. A hook for `PostToolUseFailure` never fired.
- A tool call made inside a subagent carries `agent_id` and `agent_type`; one by the main agent carries neither.
- An automatic compaction fires `PreCompact`, `PostCompact` (`trigger: "auto"`) and then `SessionStart` with
  `source: "compact"`, in the same turn.
- The adapter recorded all 36 events it maps.

**Answers, OBSERVED.** `hookSpecificOutput.additionalContext` from `SessionStart` reached the model.
`permissionDecision: "deny"` from `PreToolUse` stopped the command, and the model quoted
`permissionDecisionReason`. `{"decision":"block","reason":…}` from `Stop` sent the turn back with the
reason. `systemMessage` was accepted; `codex exec` did not print it.

**NOT OBSERVED to fire.** `PreToolUse` for text typed into an open shell session: opening `sh` was
announced, `echo typed-in` sent to it was not.

**DOCUMENTED, from Codex's source at that tag, not watched.** `*` and an empty matcher match everything,
and a matcher of letters, digits, `_` and `|` is a list of exact names, otherwise a regular expression. The
terminal app prints a hook's `systemMessage`. Exit code 2 with text on stderr blocks, as in Claude Code.

The throwaway repository was deleted, and `~/.codex/config.toml` and `~/.codex/hooks.json` were read back
afterwards: neither names it.

## Cleanup confirmation

- Throwaway probe project (`$(mktemp -d)/probe`, under `/var/folders/.../T/...`,
  never under `~/.claude/` or this repo) was fully deleted, including its
  parent `mktemp` directory.
- `~/.claude/settings.json`'s `"hooks"` block was re-read after all probing and
  is byte-for-byte identical to what Step 1 quotes above — still exactly one
  `SessionStart` entry, nothing added. (Two unrelated top-level fields —
  `spinnerVerbs` and, transiently, others — changed on disk during this session
  due to that file's own live async hook running independently; I did not
  cause or touch those, and did not revert them per the instruction to leave
  externally-driven changes alone.)
- I did **not** delete the Claude Code session transcripts that headless runs
  against the probe project inevitably wrote under
  `~/.claude/projects/-private-var-...-probe/` (this happens for any `claude`
  invocation regardless of target directory, and is separate from the
  project's own `.claude/settings.json`). Deleting files under `~/.claude/` was
  judged to be itself a modification of `~/.claude/`, which this task's
  constraints forbid outright — so those inert transcripts (conversation logs
  only; no credentials) were left in place rather than risk violating "nothing
  in `~/.claude/` may be modified." Flagging this explicitly rather than
  silently leaving it out.
- This repo's `git status --short` shows only `adapters/NOTES.md` (new file).
