# The observation plane: what hooks capture, and what they don't

This document covers **Plane A** — the record of what the agent *did*, captured by a
harness's own hook system and written by `agent-journal observe`. It is a different
thing from everything else in this skill, which is Plane B: the record of what the
agent *decided*, written by `agent-journal record`. Confusing the two is the single
easiest way to misread a journal.

## Why this exists, and why it is not the agent's own account

Every entry `record` writes is self-reported. The agent says what it read, what it ran,
what it chose. That is exactly what makes an anchor valuable and exactly what limits it
— [references/anchors.md](anchors.md) already covers the general case (anchoring proves
a decision happened, not that its premise was true), but observations sharpen the same
point in one specific way: a `tool_use` anchor is currently only as good as the agent's
memory of what it ran. If the agent is wrong about that — misremembers a flag, elides a
failed attempt, asserts a call it never actually made — nothing in Plane B catches it,
because Plane B *is* the agent's testimony.

Hooks are a second, independent witness. A harness's own hook system fires from the
harness's own code, not from the model's account of its own actions, so a `tool_call` /
`tool_result` observation exists whether or not the agent later describes that call
accurately — or describes it at all. This is the entire value proposition of the
observation plane: **it lets a later reader check the agent's account against something
the agent did not author.**

It is not a stronger record than Plane B. It is a *different* one, with its own gaps —
see "What is not captured" below — and the two are meant to be read together, not as a
replacement for each other. An observation with no matching decision entry just means
the agent acted without narrating why; a decision entry with no matching observations
(on a harness that has hooks wired) is itself worth noticing.

## Getting an adapter — it does not arrive with this skill

**The adapters are not part of this skill's installed files.** `npx skills add
crissmoldovan/agent-skills --skill decision-journal` delivers `skills/decision-journal/`
— which carries the `agent-journal` CLI itself, as `scripts/agent-journal.mjs` — and
nothing else; the adapters and their harness-configuration fragments live elsewhere in
the same repository. Earlier revisions of this page and of [the main skill file](../SKILL.md)
sent readers to `adapters/claude-code/` as though it were alongside them. It is not, and
nothing installed by the skill leads anywhere useful. Get them from the repository:

```bash
git clone https://github.com/crissmoldovan/agent-skills.git
cd agent-skills
```

The two adapters are then at `adapters/claude-code/` and `adapters/codex/`, each a
self-contained POSIX `sh` script plus a Node mapping script plus a fragment of harness
configuration, and browsable without cloning at
<https://github.com/crissmoldovan/agent-skills/tree/main/adapters>. The CLI they call
is the one this skill carries; its source is `packages/agent-journal` in the same checkout.

Each adapter's own README (`adapters/claude-code/README.md`,
`adapters/codex/README.md`) is the install guide — read it before wiring anything,
because the two harnesses' installation stories are not identical (see "Honest status
of each adapter" below for the sharpest difference: Codex requires an explicit
hook-trust step that Claude Code does not).

In outline, for either adapter:

1. Put `agent-journal` on PATH: `node scripts/install-cli.mjs`, from this skill's folder,
   writes a small wrapper to `~/.local/bin` that runs the CLI this skill carries; re-run
   it if the skill moves, as a plugin update does. A person runs it; an agent asks them
   to. In a checkout you can instead build `packages/agent-journal`, or point
   `AGENT_JOURNAL_CMD` at the source.
2. Copy the adapter's settings/hooks fragment into the harness's own hook
   configuration, merging rather than replacing any hooks already configured.
3. Replace the placeholder workspace id and the placeholder absolute path to the
   checkout you just made.
4. Run a real session with that harness, then check `agent-journal coverage` (next
   section) to confirm something actually arrived.

Every mapped hook event costs two subprocess spawns (`journal-hook.sh` → `node
journal-hook.mjs` → `agent-journal observe`) — see "What this costs" below before
wiring every event on every tool call in a latency-sensitive setting.

## Verifying observations are actually arriving

Do not trust that a hook fired because the configuration looks right. Run a real
session against the harness, then:

```bash
agent-journal show --workspace <id>
```

**`show` is the command that answers this, not `coverage`.** `coverage` reports on
sessions, and a session that recorded one hand-written entry and a session that
recorded four hundred observations both print `sessions: 1` — it cannot tell you a
hook fired. `show` lists what is actually in the journal: if observation kinds
(`tool_call`, `session_start`, …) appear there with `provenance: "hook"`, a hook
fired. A hooks-configuration file that merely parses is not proof of anything.

`coverage` is still worth reading alongside it, under the same honesty rule [the main
skill file](../SKILL.md) teaches for the decision plane: `sessions`,
`sessionsWithNoEntries` and `voids` are real counts; `null` fields
(`sessionsWithNoEvents`, `downgradedAnchors`) mean **not assessed**, not **assessed and
clean**. One caveat specific to this plane: **`sequenceGaps` is permanently `0` here.**
It counts gaps in a writer's declared `--seq`, and neither adapter emits one — there is
no safe stateless counter in a hook. So it cannot surface a dropped hook, and a `0`
there means nothing was measured, not that nothing was lost.

If coverage shows nothing after a real session with hooks configured, check in this
order, cheapest first:

1. **Is `AGENT_JOURNAL_WORKSPACE` actually set** in the hook `command` string, and does
   it match the `--workspace` you're querying?
2. **Is `agent-journal` resolvable** from wherever the harness invokes the hook —
   `PATH`, or `AGENT_JOURNAL_CMD`? A hook that can't find the binary exits 0 and writes
   nothing, per the adapters' own first rule (below) — silently, by design. A harness
   launched from a desktop app may not inherit your shell's `PATH`; if `~/.local/bin`
   is not on it, set `AGENT_JOURNAL_CMD` to the absolute path `install-cli.mjs` printed.
3. **Codex only: is the hook trusted?** Codex's documented trust model means an
   unreviewed hook simply does not run at all — see the "Installing it" section of
   `adapters/codex/README.md` (in the repository root, outside this skill's own
   directory, so referenced by path rather than by link here). This has no equivalent
   step on Claude Code and is the single likeliest cause of "I configured it and
   nothing shows up" on Codex specifically.
4. **Was the AGENT_JOURNAL_ROOT the coverage command reads the same one the hook
   wrote to?** A mismatched root looks identical to a hook that never fired.

## Citing an observation: capture, find, cite

This is the whole point of the plane, and until recently it was unreachable from any
documented command. `record --anchor tool_use:<id>` always worked *if you already knew
the id* — and nothing printed one. `observe` took no `--subject`, so `trace Bash` came
back empty; `show` rendered id/kind/time/outcome/live and no `data`, so two `tool_call`
observations looked identical. Reading raw JSONL was the only way through, and that is
not a command this skill teaches. Both gaps are closed; the loop below is the path, and
every block in it was run in this order against one scratch journal.

**1. Capture.** Nothing to do — the hook fires and writes. Here, a `PreToolUse` /
`PostToolUse` pair for `pnpm test` and one more `PreToolUse` for `ls`, so there is a
wrong observation available to pick by mistake.

**2. Find it, by the tool name — which is what you actually know.** Adapters set the
observation's `subject` to the tool name for `tool_call` and `tool_result`, and to the
agent id for `subagent_start` / `subagent_stop`:

```bash
agent-journal trace Bash --workspace demo
```

```json
{
  "matched": [
    { "id": "05b0d085-3b10-4385-9bd6-5b2f6e20e489", "via": "subject" },
    { "id": "f7d4c283-35cb-4d74-94f4-d6d753f2abb2", "via": "subject" },
    { "id": "617fb58e-eb4f-4ad5-81b4-8820ca5ed3c0", "via": "subject" }
  ]
}
```

`via: "subject"` says these matched because they are *about* Bash, as distinct from an
entry that merely cites Bash somewhere — see [the tracing section of the main skill
file](../SKILL.md). The subject is the tool name exactly, never `Bash:toolu_01A`:
`trace` matches keys exactly and never as a substring, so a richer subject would be a
key nobody could guess.

**3. Pick the right one.** Three ids, and the tool name cannot separate them. `show`
renders `subject` and `data`, which can:

```bash
agent-journal show --workspace demo
```

```json
{ "id": "05b0d085-…", "kind": "tool_call",   "subject": "Bash",
  "data": { "tool": "Bash", "input": "{\"command\":\"pnpm test\"}", "callId": "toolu_01A" } }
{ "id": "f7d4c283-…", "kind": "tool_result", "subject": "Bash",
  "data": { "tool": "Bash", "callId": "toolu_01A", "summary": "{\"stdout\":\"350 pass, 0 fail\"}" } }
{ "id": "617fb58e-…", "kind": "tool_call",   "subject": "Bash",
  "data": { "tool": "Bash", "input": "{\"command\":\"ls\"}", "callId": "toolu_01B" } }
```

`callId` is what pairs a call with its result; `input` and `summary` are what tell the
`pnpm test` call apart from the `ls` one. A `subject` of `null` means the event names
none — never `""`, which would claim one was assessed and found empty.

**4. Cite it.** The observation id goes in a `tool_use` anchor like any other reference:

```bash
agent-journal record --workspace demo --kind finding \
  --claim='the suite passes on this checkout' --scope=workspace \
  --evidence='350 tests, 0 failures' \
  --anchor=tool_use:f7d4c283-35cb-4d74-94f4-d6d753f2abb2
```

Use the `--flag=value` form for anything that might begin with `--` or span lines. Both
forms parse, but `--claim ---` reads as a valueless `--claim` and exits 2 — the
adapters emit `=` exclusively for exactly that reason.

**5. Read it back from either end.** Tracing the observation id returns both the
observation (`via: "id"`) and the entry that cites it (`via: "anchor"`):

```bash
agent-journal trace f7d4c283-35cb-4d74-94f4-d6d753f2abb2 --workspace demo
```

```json
{
  "matched": [
    { "id": "f7d4c283-35cb-4d74-94f4-d6d753f2abb2", "via": "id" },
    { "id": "67b49b81-1bc0-44c6-b062-3c9e4584aa3f", "via": "anchor" }
  ]
}
```

That last step is what makes the anchor a second witness rather than a decoration: the
entry says the suite passed, and the thing it points at was written by the harness's
own hook, not by the agent that made the claim.

## What is not captured — and therefore which anchors stay hand-typed

The observation plane is not a transcript. It is exactly as complete as the events a
harness's hooks expose, and no more. Both adapters were built to say plainly what falls
outside that, rather than let a reader assume completeness:

**A dropped hook leaves no trace.** `coverage`'s `sequenceGaps` is the field that would
catch one, and it is permanently `0` on this plane: it counts gaps in a writer's
declared `--seq`, and neither adapter emits one, because a hook has no safe stateless
counter to derive it from. So if a hook fails to fire — a crash, a misconfigured
matcher, a harness that renamed an event — nothing anywhere reports the loss. That is
the plane's sharpest limit, and it is why an observation's absence must never be read
as evidence that the thing did not happen.

- **`heartbeat` is wired on neither adapter, structurally, not by omission.** Every
  event either harness exposes fires because the agent acted or a phase changed — there
  is no hook that fires because time passed and nothing happened. A session that is
  open and idle between turns is indistinguishable, from hooks alone, from one that has
  ended. Spec §7.3's active/stale/ended liveness classification and §7.6's path-claim
  TTL both already route around this; this document just names the mechanical cause:
  no hook-based harness can emit a true heartbeat, by construction.
- **`environment` anchors are not produced by either adapter.** They come from a
  separate capture path (`agent-journal observe --kind environment`, self-populating
  from the process that runs the CLI) that a hook script can invoke but neither
  adapter currently wires into a specific event. An entry that wants to anchor its
  premise to the toolchain that actually ran ([anchors.md](anchors.md)'s own worked
  example) still needs that called explicitly, or hand-typed as a `runtime` anchor if
  it wasn't.
- **`path_claim` is written by you, not by a hook.** See "Two observation kinds you
  write yourself" below. No harness event announces "I am about to work in this
  checkout", so nothing can capture it automatically.
- **`permission` is wired on neither adapter, for two different reasons that both
  matter.** On Claude Code, `PermissionRequest` was attempted directly and never fired
  in any captured session — there is no confirmed source to wire. On Codex the event
  exists, and its hook's output allows or denies the request it fires for, so an
  observer there could become the thing that denies it. Either
  way, a decision entry that wants to say a specific permission was granted or denied
  still needs a hand-typed `tool_use` anchor to whatever record of that decision exists
  outside the observation plane.
- **`tool_failure` is unresolved on Claude Code and does not exist on Codex.** A Claude
  Code probe run produced a model reply quoting an exact tool error with no
  corresponding hook event of any kind in the log — genuinely unknown whether the
  harness suppresses the hook for a client-validated failure, or the model asserted a
  call it never made. Codex sends a failed command as an ordinary `tool_result`, its
  error text in the summary and no exit code. So on Codex a result can be cited for what
  it printed; on Claude Code, anchor a failure by hand, or to the transcript.
- **`UserPromptSubmit` (Claude Code) and its close Codex analogue of the same name are
  observed/documented and real, but map to none of the fourteen observation kinds.**
  Both fire at the *start* of a turn; `turn_end` is defined as the end of one, and no
  kind was invented to cover the gap. If a decision hinges on exactly what the user
  asked for, cite the prompt directly (a `message` anchor) rather than expecting an
  observation to carry it.
- **On Claude Code, a tool call made from inside a running subagent may not be
  attributable to that subagent.** No such payload was ever captured there, so it is
  unconfirmed whether one carries an agent identifier, and the mapping assumes the
  top-level session. Codex does name the subagent, and its adapter records the call
  under it.

None of this is a defect to route around quietly. It is the reason Plane B's
`--anchor` flag stays manual for these cases rather than the skill quietly implying
"the hook would have caught this" for a class of claim no hook here actually reaches.

## Two observation kinds you write yourself

Twelve of the fourteen observation kinds come from hooks. Two do not, and neither is
reachable unless something tells you its fields — `agent-journal help` now lists every
observation kind's own flags, the same way it already did for `record`.

**`environment`** — what actually ran. Self-populating: the fields come from the
process executing the CLI, and an explicit flag overrides one (for a remote runner or
a container, where the CLI's own process is not the interesting one).

```bash
agent-journal observe --workspace=<id> --kind=environment
# --interpreter --version --platform --packageManager --flags
```

**`path_claim`** — an advisory "I am working in this checkout", so a second session
can see it before touching the same files (spec §7.6).

```bash
agent-journal observe --workspace=<id> --kind=path_claim \
  --checkout=/abs/path/to/repo --worktree=feature-x --branch=feat/thing --ttlSeconds=7200
agent-journal claims --workspace=<id>
```

Three things about it that a reader has to know before relying on it:

- **`--checkout` is the whole claim.** A `path_claim` written without it is accepted
  at exit 0 and then reported by nothing — `claims` skips a claim that claims no path.
  If `claims` comes back empty right after you wrote one, that is the first thing to
  check.
- **`--ttlSeconds` is optional and defaults to one hour.** That default is what stops
  a crashed session holding a claim forever; `expiresAt` is derived at read time from
  the claim's own timestamp, so a reader evaluates it against its own clock rather
  than trusting the writer's. A `ttlSeconds` that is present but unreadable keeps the
  claim live and marks it `malformedTtl` — an unreadable lifetime fails toward keeping
  a claim that may still be held, never toward discarding it.
- **It is advisory, and nothing anywhere enforces it.** `claims` reports; it does not
  block, wait, lock or refuse, and its payload says `advisory: true` in band so a
  consumer cannot mistake it for a lock. A `session_end` for that session drops its
  claims immediately, TTL or not.

## What this costs, honestly

Every mapped hook event spawns two subprocesses. Measured directly for the Claude Code
adapter — five back-to-back `PreToolUse` calls, `performance.now()` around the whole
`sh journal-hook.sh` invocation, `AGENT_JOURNAL_CMD` pointing at the built
`dist/bin.js`, on macOS 26.3.1 / arm64 / Node v26.7.0:

| | per hook |
| --- | --- |
| warm — the steady state after the first call of a session | **68–78ms** |
| the first call after a fresh build, cold caches | 168–327ms |
| running from TypeScript source via `--experimental-strip-types` | 109–143ms |

That is two Node process starts, so it tracks whatever process-start costs on the
machine in question — re-measure before treating it as authoritative anywhere else.
The Codex adapter does the same work and took about 100ms a call when it was measured (below). An earlier revision of this page claimed
270–470ms from the same five-call method; re-running it produced the table above, and
the difference is almost entirely cold-versus-warm caches.

This cost is accepted, not a bug to file: it is the price of routing every observation
through `agent-journal observe`'s own redaction rather than writing JSONL directly. See
either adapter's README, "Why it shells out instead of writing JSONL directly."

## Honest status of each adapter

| | Claude Code | Codex |
| --- | --- | --- |
| **Status** | Built and tested against **real captured payloads** from a throwaway probe session (`adapters/NOTES.md`), plus a black-box test suite that runs the actual `.sh` script. | Written from OpenAI's documentation, then **run in real sessions of Codex 0.180.0 on 2026-12-27**: all 36 events it maps were recorded, a subagent's own command and three compactions among them (`adapters/NOTES.md`, addendum of that date). |
| **Field names** | Taken from real JSON this project captured and pasted verbatim into `adapters/NOTES.md`. | Seen in captured payloads. Every name first assumed from Claude Code's turned out right. |
| **Per-call cost** | Measured: 68–78ms warm, 168–327ms on the first cold call. | Measured: about 100ms (84–152), 134ms for the first call. Codex stops a `SessionEnd` hook after 1s, or up to 3s when it asks for more, as the ready-made fragment does. |
| **`PermissionRequest`** | Unwired: attempted directly, never confirmed to fire. | Unwired for safety: its hook's output allows or denies the request. |
| **Not tried** | See the bullets above. | A manual compaction, an interrupt, a resumed session, and the terminal app: both sessions ran under `codex exec`. |
| **Test suite** | `packages/agent-journal/test/adapter-claude-code.test.ts` — runs the real script against both real-shaped and adversarial input. | `packages/agent-journal/test/adapter-codex.test.ts` — the same, with the fields Codex was seen to send. |

An adapter documented as tested when it was not is worse than one honestly labelled
untested — this project has already shipped one false "verified" claim and paid for
it. The Codex column said **Unverified** until the adapter had run, and says now what was
run and what was not.
