# Codex

Two things live here: how four of this pack's hooks install for Codex, and the adapter that records a
Codex session into `agent-journal`. Both were run in real sessions of Codex 0.180.0.

## Four hooks that install for Codex

Verified on Codex 0.180.0, 2026-12-27; the captures are in [`../NOTES.md`](../NOTES.md), addendum of that
date. Each is the script Claude Code runs, installed into `hooks.json` under `CODEX_HOME` or `~/.codex`.
Each is off until a person runs its installer, and removed by the same installer with `--remove`.

```bash
node adapters/claude-code/install-release-notes-gate.mjs --agent codex --mode block
node adapters/claude-code/install-report-progress-gate.mjs --agent codex --mode block
# from the installed update-agent-skills folder
node scripts/install-freshness-hook.mjs --agent codex --mode notify
# from the installed onboard-project folder
node scripts/install-check-hook.mjs --agent codex
```

**Then approve them.** Codex runs a hook only after a person has: start `codex` in a terminal and it says
"Hooks need review", or type `/hooks` and press `t`. It keeps the approval by position and content, so a
changed command, or a hook removed in front of another, asks again.

| Hook | In Codex | Not in Codex |
| --- | --- | --- |
| Release-notes gate (`PreToolUse`) | Refuses the command, and the model is told why. It looks in the folder the command runs in, which Codex puts in the payload's `cwd` | A release typed into a shell session that is already open: Codex announces the command that opens the session, not what is typed later |
| Progress-report gate (`SubagentStart`, `Stop`, `UserPromptSubmit`) | Holds a turn that started a subagent and carries no report, once per turn | Work left running in the background, which Codex's `Stop` does not list; `--coverage 1` and `--skills`, which read tools Codex does not have. The installer refuses both |
| Skill-pack freshness (`SessionStart`) | Tells the session what has drifted | `--mode auto`: Codex cannot be told of an update that ends after the session has started. The installer refuses it |
| Onboarding check (`SessionStart`) | The same one line | Nothing |

In `observe` mode the two gates hand Codex a warning for the user (`systemMessage`), because Codex drops a
hook's stderr. `codex exec` was seen not to print that warning. The terminal app prints it by its source
at that version, which was read and not watched.

# The journal adapter

Records what Codex did into an `agent-journal` workspace, as the
[Claude Code adapter](../claude-code/README.md) does for Claude Code. It observes, and never speaks back.

**Verified on Codex 0.180.0, 2026-12-27.** Two real sessions, with a failing command, a subagent that ran a
command of its own, and three compactions: Codex sent 36 events this adapter maps, and the journal held 36,
each with its fields. The captures are in [`../NOTES.md`](../NOTES.md), addendum of that date. Until then
this file said UNVERIFIED, because the adapter had been written from OpenAI's documentation on a machine
without Codex. Every field name it had assumed was right.

## Files

- `journal-hook.sh`: what Codex runs. POSIX `sh`, and it always exits 0.
- `journal-hook.mjs`: the mapping from an event to an observation, run by the script above.
- `hooks-fragment.json`: the `"hooks"` object to merge into `hooks.json`.

## Installing it

1. Put `agent-journal` on your `PATH`: `node skills/decision-journal/scripts/install-cli.mjs` from this
   repository, or `node <skill-folder>/scripts/install-cli.mjs` from an installed copy of the skill.
2. Merge the `"hooks"` object of `hooks-fragment.json` into `~/.codex/hooks.json`, or into
   `<repo>/.codex/hooks.json` for one project. Keep the hooks that are there, and add these after them:
   Codex remembers an approval by position.
3. In every `command`, replace `REPLACE_ME_WORKSPACE` with your workspace id, and
   `/absolute/path/to/agent-skills` with the path of this repository.
4. If Codex does not see your `PATH`, set `AGENT_JOURNAL_CMD` in the same `command` to the absolute path the
   installer printed.
5. **Approve the hooks.** Start `codex` in a terminal, or type `/hooks` and press `t`. Until then Codex runs
   none of them and says so only there, which looks the same as a wrong workspace id.
6. Run a session, then check with `show`, and look for `"provenance": "hook"`:

   ```
   AGENT_JOURNAL_ROOT=<your root> agent-journal show --workspace <id>
   ```

## Configuration (environment variables)

The variables and their meanings are the Claude Code adapter's.

| Variable | Read by | Meaning |
| --- | --- | --- |
| `AGENT_JOURNAL_WORKSPACE` | `journal-hook.sh` | Required. Unset or blank: the hook does nothing and exits 0. |
| `AGENT_JOURNAL_CMD` | `journal-hook.mjs` | The command that runs `agent-journal`, split on whitespace. Defaults to `agent-journal`. |
| `AGENT_JOURNAL_NODE` | `journal-hook.sh` | The `node` that runs `journal-hook.mjs`. Defaults to `node`. |
| `AGENT_JOURNAL_ROOT`, `AGENT_JOURNAL_HARNESS` | the CLI | Passed through. The fragment sets `AGENT_JOURNAL_HARNESS=codex`. |
| `AGENT_JOURNAL_SESSION`, `AGENT_JOURNAL_AGENT` | the CLI | Set by `journal-hook.mjs` from the payload's `session_id`, and from its `agent_id` for what a subagent did. |

## Events wired

| Codex event | Kind | Fields | Worth knowing |
| --- | --- | --- | --- |
| `SessionStart` | `session_start` | `harness` (`codex`), `cwd` | Fires again after each compaction, so a long session has more than one |
| `SessionEnd` | `session_end` | `reason` | Codex stops this hook after 1 s unless it asks for more, 3 s at most. The fragment asks for 3 |
| `Stop` | `turn_end` | `turn`, the last message, cut at 4000 characters | One for each stop, so two for a turn another hook sent back |
| `PreToolUse` | `tool_call` | `tool`, `input`, `callId` | A shell command is `Bash`. A message to a subagent arrives encrypted, and is recorded so |
| `PostToolUse` | `tool_result` | `tool`, `callId`, `summary` | A failed command is here too, with its error text and no exit code. One still running when the turn ends has no result |
| `SubagentStart` | `subagent_start` | `agentId`, `purpose` (`agent_type`) | |
| `SubagentStop` | `subagent_stop` | `agentId`, `status`, always `stopped` | The payload does not say success or failure |
| `PostCompact` | `compact` | `reason` (`trigger`) | `auto` was seen, `manual` was not tried |

A tool call a subagent made is recorded under that subagent, because Codex puts its `agent_id` on the payload.

`--seq` is not sent: the script runs once per event and keeps no counter.

## Events NOT wired, and why

- **`PermissionRequest`.** Its hook output chooses allow or deny, so an observer there could become the
  thing that denies a call. Left out for safety, not for lack of evidence.
- **`UserPromptSubmit`.** It fires at the start of a turn, and no observation kind means that.
- **`Interrupt`.** A cutoff mid-turn, which no kind fits.
- **`PreCompact`.** Only `PostCompact` says the compaction happened.
- **`heartbeat`.** Nothing Codex sends fires on a timer or on idle.
- **A tool failure.** Codex has no event for it. The error text is in the `tool_result`.
- **Text typed into a shell session that is already open.** Codex announces nothing for it.

## Authoring floors: not wired here

The Claude Code adapter has two opt-in hooks that ask the agent to write an entry. They are not built for
Codex. What they would need is now known in part: context returned by `SessionStart` reached the model, but
`PostToolUse` and `PreCompact` output was not tried. This adapter sends its own output to `/dev/null`, so
nothing it does can be read by Codex as a decision, and a floor would have to be a separate script.

## What this costs

Two Node starts for each event. Twelve calls in a row of the `PreToolUse` shape, on macOS on an Apple
silicon Mac: 134 ms for the first, then a median of 100 ms, from 84 to 152. Measure it on your own machine.

## The three rules

1. **It never fails the call it observes.** Every path exits 0 and nothing is written to stdout. It matters
   more here than in Claude Code: exit code 2 from a `PreToolUse` hook blocks the call.
2. **It never blocks.** 1.5 s for the payload, 3 s for the CLI.
3. **It bypasses nothing.** It calls `agent-journal observe`, which redacts, and never writes the journal
   itself. [Why](../claude-code/README.md#why-it-shells-out-instead-of-writing-jsonl-directly).

`packages/agent-journal/test/adapter-codex.test.ts` runs the real script for all three, and for the mapping
with the fields Codex was seen to send.
