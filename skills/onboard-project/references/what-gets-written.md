# What gets written, and how to take it back

Everything this skill can write, where it lands, and the undo. Nothing here happens without one
explicit yes, and every line of it is meant to be removable by somebody who has forgotten this
skill exists.

| What | Where | Written by | Undo |
|---|---|---|---|
| The project's skill list | `skills-profile.json` at the repository root (committed placement) | `apply --yes` | Delete it, or `git revert` |
| The same list, kept out of the repository | `<agents dir>/project-profiles/<encoded repo path>-<hash>.json` (local placement) | `apply --yes` | Delete that file |
| The routing every session loads | `.claude/rules/skill-routing.md` | `apply --yes` | Delete it, or `git revert` |
| One line that sends Codex to that file | `AGENTS.md` (committed placement only) | `apply --yes` | `apply --no-agents-line --yes` |
| A git exclude line for that file | `.git/info/exclude`, or the shared one in a worktree (local placement only) — a row of its own in the change list | `apply --yes` | Remove the line |
| The user's placement defaults | `<agents dir>/onboard-project.json` | You, by hand | Delete or edit it |
| The session-start check | A `SessionStart` hook in the user's `settings.json`, or with `--agent codex` in Codex's `hooks.json` | `install-check-hook.mjs`, run by the user | `install-check-hook.mjs --remove`, with the same `--agent` |
| A one-time "onboarding exists" marker | `<agents dir>/project-profiles/<encoded repo path>-<hash>.json` | `check`, once per repository | Delete that file |

`<agents dir>` is the Skills CLI's own directory under the user's home, where its global lock file
already lives.

The local file name is Claude Code's own project-directory encoding followed by a short hash of the
full path. The encoding alone collides — `work/foo-bar` and `work/foo/bar` are one name — and in
1.0.0 it was the whole name, so two repositories could share one profile. A local profile also
records the repository it belongs to, and one naming a different repository is never read.

A 1.0.0 local profile at the old name is **not read**: it carries no repository, and its name is the
collision itself, so nothing can say which repository wrote it. A repository onboarded locally with
1.0.0 is onboarded again, and the old file can be deleted.

The marker and a profile can live at the same name, and are told apart by content: a profile has a
skill list, and the marker never does. Only the check reads the marker.

## The profile

```json
{
  "version": 1,
  "generatedBy": "onboard-project 1.2.0",
  "scannedAt": "2026-09-14T23:50:00Z",
  "placement": "committed",
  "fingerprint": "sha256 over the repository signals that evaluated true",
  "evidence": {
    "release-notes": {
      "signals": ["exists:.changeset/", "exists:CHANGELOG.md", "json:package.json#version"],
      "true": ["json:package.json#version"]
    }
  },
  "skills": {
    "release-notes": {
      "match": "strong",
      "evidence": ["package.json has a version"],
      "useWhen": "about to cut a release, bump a version, or write a CHANGELOG entry",
      "required": true,
      "scope": "project"
    },
    "request-answers": {
      "match": "general",
      "evidence": [],
      "useWhen": "work is blocked on another person's judgement, sign-off or wording, and the questions need asking",
      "required": false,
      "scope": "project"
    }
  },
  "adapted": {
    "request-answers": [
      { "name": "ask-the-owner", "entry": "SKILL.md", "ref": "v1.4.0", "tree": "the git tree of skills/request-answers at v1.4.0" }
    ]
  },
  "agentsLine": true,
  "declined": {
    "github-webhooks": { "at": "2026-09-14", "fingerprint": "sha256 over that skill's own true signals" }
  }
}
```

- `match` is `strong` (a declared fit matched), `weak` (a reader suggested it from its description
  and said so), `general` (fits nearly any repository) or `adapted` (the scan did not match it, and
  this repository holds an adapted copy of it, which is the evidence).
- `required` is true for strong matches only. The check warns about a required skill that is
  neither installed nor adapted here, and says nothing about the others.
- `scope` records where the skill is installed, or where the plan would install it: `project` for a
  committed placement, `global` for a local one. A skill with an adapted copy is `project`, because
  the copy lives in this repository whatever the placement, unless the skill is also installed, when
  it records where that install is.
- `adapted` records every adapted copy in this repository, keyed by the skill it adapts. An adapted
  copy is a folder under `.claude/skills/` or `.agents/skills/` whose `adapted.lock.json`, written
  by `update-agent-skills`' composer, names the pack skill it adapts. No other folder is read, so a
  copy composed elsewhere with the composer's `--skills-dir` does not stand in for its skill. Each
  entry gives the copy's name, its `entry` (the skill's `SKILL.md`, or the one reference file of it
  the copy adapts), and the pinned `ref` and `tree`. A skill with a copy here is present: the plan
  offers no install for it, the check does not call it missing, and the routing names the copy. Two
  copies can adapt one skill, each from its own entry, and both are listed. A copy of a skill this
  catalogue does not carry is recorded and not routed, and the check compares the whole map, so a
  catalogue update never reads as this repository changing. A copy stands in for nothing, and is
  named in the plan, when its lock cannot be read, when its folder is not a skill name, when it has
  no `SKILL.md` a session could load, or when a folder of the same name under `.claude/skills/` is
  read first and its lock says something else
  (the same copy in both places says nothing). A profile written before 1.1.0 has no `adapted` map,
  and reads as one that recorded none.
- `evidence` is what the session-start check compares: for each skill that was in the catalogue at
  scan time, the repository signals it was evaluated on and the ones that were true. The check
  compares only signals that both the profile and the installed fit define, and that it could read
  this time — so a skill added to the catalogue, or a fit.json that edits a signal, never reads as
  this repository changing. A profile from 1.0.0 has no `evidence` and gets no evidence check until
  a refresh writes one.
- `fingerprint` is the same information as one hash, kept for profiles written by 1.0.0.
- `declined` remembers a "don't ask again" (`apply --decline <names>`) against the fingerprint of
  **that skill's own** true signals and the names of its adapted copies, so it is offered again if
  and only if its evidence changes: composing a copy of a declined skill lifts the decline, and a
  re-pin does not. A skill with no copy fingerprints as it did before 1.1.0.
- A skill the profile lists is never removed by a scan, with one exception. One whose evidence is
  gone stays, shown as a `-` row, until `apply --drop <names>`; a weak one stays whether or not
  `--weak` is passed again. The exception is a skill listed only as `adapted`: when its last copy
  is gone it leaves the profile and the routing file, in a `-` row that says so, because kept it
  would route every session to a skill this repository never installed, and nothing would say so.
- Committed evidence carries counts and repository-relative paths only. Never an absolute path,
  never a file's contents, never anything read out of session history beyond a number.

The lock file beside it — `skills-lock.json` — belongs to the Skills CLI and says what is
*installed*. That is why the profile is a separate file: the CLI rewrites its lock, and anything
added to it can be dropped without warning.

## The routing file

```markdown
<!-- Generated by onboard-project from skills-profile.json. Do not edit; change the profile and run refresh. -->
# Skill routing for this project

These skills were chosen from evidence in this repository. Load one when the moment matches;
nothing here is enforced.

Where a line names an adapted copy, load that copy rather than the skill it adapts: it carries
the skill's text, or only the file named after "from", together with this repository's values.
Where a line names more than one copy, load the one whose own description fits the task.

- about to cut a release, bump a version, or write a CHANGELOG entry → `release-notes`
- delegating to agents, or ending a turn with work still running in the background → `report-progress`
- work is blocked on another person's judgement, sign-off or wording, and the questions need asking → `ask-the-owner`, this repository's adapted copy of `request-answers`
```

A skill with an adapted copy is routed to the copy by name, so a session does not depend on finding
the copy by a description that a long skill listing may drop, nor on passing over a generic copy
installed beside it. When two copies adapt one skill, the line names both, joined by "or", and a
copy that adapts a reference file of the skill says which file: that copy carries the reference
file's text with the project's values, not the skill's `SKILL.md`. Each copy has a description of
its own, so the session chooses between two by the task. The paragraph about adapted copies appears
only when a line names one, so a profile with none renders exactly as it did before 1.1.0.

A rules file with no `paths` frontmatter loads at the start of every session at the same priority
as the project CLAUDE.md. That is the entire mechanism this skill relies on: no forcing, no hook,
no matcher — the right skills are simply in front of the agent before it goes looking.

It is rendered deterministically from the profile, which is what lets `check` tell a hand edit
from a stale file. Evidence stays in the profile so that the always-loaded text is one line per
skill.

## The line in AGENTS.md

```markdown
Before you start, read `.claude/rules/skill-routing.md` at the root of this repository: it says which skills this project uses, and when. <!-- onboard-project: skill routing -->
```

Codex does not load `.claude/rules/`. It reads `AGENTS.md`, from the repository's root down to the
folder the session is in (observed on Codex 0.170.0 and 0.180.0). This line sends it to the routing file.

- **Where it goes.** At the top: under the title when the file opens with one and a blank line,
  otherwise before everything, after any frontmatter. Codex cuts a long `AGENTS.md` at the end, and
  other tools keep marked blocks in it, some with a checksum, that nothing may be written into. A line
  somebody moves stays where they put it; it is found by its mark.
- **What it changes.** The line and the blank line under it. Taking it out gives the file back byte for
  byte, and a file that held nothing else is deleted. Such a file is not read as evidence that the
  repository has a context file.
- **Where it is not written.** Under a local placement; when `AGENTS.md` is a link, often to `CLAUDE.md`;
  when its first lines say it is generated; when an `AGENTS.override.md` sits beside it, which Codex
  reads instead; and when it is not UTF-8 text. The plan says which, with the line to add by hand.
- **In the profile.** `agentsLine` is `true` once the line is written and `false` after a no, which every
  later apply respects until `--agents-line`. A profile from before 1.2.0 has neither, and the next
  refresh offers the line.
- **For a repository kept local,** one line of your own in the `AGENTS.md` of your Codex folder
  (`~/.codex`) does the same for all of them: "If the repository has `.claude/rules/skill-routing.md`,
  read it before you start."
- **A Codex set to read `CLAUDE.md`** when there is no `AGENTS.md` (`project_doc_fallback_filenames`) reads
  a new `AGENTS.md` instead of it. The row says so when it would create one beside a `CLAUDE.md`.

## The check hook

One entry per new-process matcher (`startup` and `resume`), each running:

```text
'<node>' '<skill folder>/scripts/onboard.mjs' check --hook
```

It is recognised by that command rather than by its `describe` key, because Claude Code drops
`describe` whenever it rewrites `settings.json` — an installer that recognises its own work by the
describe stops recognising it, and orphaned hooks accumulate. A hook that merely *mentions* the
script is never taken: removing somebody else's hook is the one mistake here with no undo.

It prints **zero bytes** unless one of five things is true — a required skill is neither
installed nor adapted here, the repository's evidence has moved, an adapted copy was added, removed
or re-pinned since the profile was written, the routing file no longer matches its profile, or the
line it wrote in `AGENTS.md` is gone — and then exactly one line, wrapped in the `SessionStart` `additionalContext` envelope. It reads no
session history, only the repository's own files and each adapted copy's small lock, never blocks,
and fails open: any error at all produces no output rather than a failed session start. A copy
composed, removed or re-pinned without a refresh is reported until the refresh runs, so refresh in
the change that composes, removes or re-pins it.

It lives in the user's settings, so it applies to **every project on this machine**. That is why
it is always its own row in the change list, always marked, and never installed by this skill on
the user's behalf. Codex also asks the user to approve it, in `/hooks`, before it runs.
