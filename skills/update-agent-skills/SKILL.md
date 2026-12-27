---
name: update-agent-skills
description: "Update installed Agent Skills wherever they live — project, global, plugin and manual copies — after correcting the changelog, README and release notes that describe them, and compose a project's adapted copy of a pack skill from a pinned release and the project's overlay. Symptoms: update my skills, sync this skill everywhere, bring my agents to the latest version, is my skill pack stale, reinstall the pack, adapt a pack skill to this project. It moves installed copies; it does not publish a new release — that is publish-agent-skill."
license: MIT
compatibility: "Agent Skills-compatible agents; the generic Skills CLI for managed project/global installs; native plugin/package updaters or manual artifact channels where applicable; Node.js 22 or newer and git for the composer, scripts/adapt.mjs."
metadata:
  group: workflow
  lifecycle: release
  version: "1.2.0"
  author: crissmoldovan
allowed-tools: Read Write Grep Glob Bash Agent Workflow
---

# Update Agent Skills

Maintain release communication and update every explicitly requested Agent Skill
library without confusing one scope, agent, or channel for all of them. This skill
is repository/account agnostic. It does not authorize publication, a new release,
or mutation of an unmentioned machine, project, plugin, upload, or remote target.

## When to Use

- “Update my skills,” “sync this skill everywhere,” or “bring all my agents to the
  released version.”
- A released skill changed and its changelog, catalogue README, release notes, or
  update guidance must be corrected before users are encouraged to update.
- Installed project/global/native/manual copies need a provenance-aware refresh.
- A project adapts a pack skill to its own values and steps: compose the adapted
  copy from a pinned release, check it, or find out whether its pin is behind.

Do not use to publish unreleased source; use the target's publishing workflow
first. Do not mutate real local libraries unless the user explicitly requests the
scope, machine, agent/channel set, or “all supported agents on this machine.”

## Release Communication Gate

Before encouraging an update, verify the authoritative release exists. Maintain
these human and agent surfaces when they are part of the named source repository:

1. **Changelog:** newest version/date first; outcomes, compatibility or migration,
   and affected users—not a commit list.
2. **Repository/catalogue README:** exact skill description, source, install and
   update commands, scope behavior, and any native/manual alternatives.
3. **Release notes:** human-readable “what changed / who should update / how to
   update / restart or migration needed.” A tag or generated diff is not release
   notes.
4. **Agent-facing update guidance:** an executable prompt that inventories first,
   preserves provenance and namespaces, updates only requested planes, verifies
   readback, and reports partial results.

Encourage users and agents to update only after those surfaces resolve to the
published source. Communication is not authorization to update their machines.

## Inventory Every Requested Plane

Resolve the published source and literal skill identities. Then inventory both
Skills CLI scopes in machine-readable form:

```bash
npx skills list --global --json
npx skills list --json
```

Record scope, source provenance, managed/unmanaged ownership, install path,
copy/symlink form, and every consuming agent projection. Also discover:

- native plugin/package channels and their namespaces/versions;
- adapted copies a project composed from a pinned pack skill (an adapter folder
  beside a generated folder holding `adapted.lock.json`): the Skills CLI does not
  list them and never updates them, so they are a plane of their own;
- manual/upload/raw-file channels;
- remote machines, containers, browser-only agents, and other runtimes;
- unsupported clients reported by the owning installer.

Before writes, present a deduplicated target manifest: `machine × scope/profile ×
agent/channel × physical path × mechanism`. Several agents may consume one shared
physical store; update it once and report every covered consumer. “All supported
agents” authorizes only the discovered set shown in this manifest—not unknown
profiles, undetected clients, or guessed directories.

A native plugin identity and a standalone bare skill are separate. A shared
symlinked canonical copy and several copied agent directories are different
freshness models. Never infer that this machine represents another target.

## Update by Owning Channel

### Generic Skills CLI

For CLI-managed skills, specify scope rather than relying on the current folder:

```bash
npx skills update <skill...> --global --yes
npx skills update <skill...> --project --yes
```

`skills update` has no agent selector. It updates managed records at the selected
scope; it is not proof that every copied agent projection changed. Re-inventory
and verify each selected target path afterwards. Use an explicit `skills add`
only for missing selected projections, never as a substitute for provenance-aware
update.

For a missing global projection across all supported agents:

```bash
npx skills add <published-source> --skill <skill...> --global --agent '*' --yes
```

Run a missing project install from the exact project without `--global` and name
its intended agents. `--agent '*'` means every agent supported by the installed
CLI, not every possible agent. Preserve copy/symlink form; use `--copy` only when
selected by the user or existing install.

### Unmanaged or provenance-less copies

Do not overwrite them as managed. Show the exact path, identity, requested scope,
and authoritative replacement source. Ask before destructive replacement, remove
only that identity/scope, reinstall, and preserve unrelated or namespaced skills.
Do not delete a local skill merely because it disappeared upstream. Report it as
a removal candidate and require separate destructive confirmation.

### Native plugin/package plane

Use the native plugin marketplace or package registry refresh/update flow. Read
back exact installed version, namespace, path, and skill bytes. A generic CLI
update does not prove a native plugin updated.

### Manual/upload and remote planes

Verify the released ZIP/raw file/artifact. Perform the UI replacement only when
that target is requested and controllable; otherwise report `manual action
required`. Update each remote machine/container independently. Report an agent
the owning installer explicitly rejects as `unsupported`; report an explicitly
requested but currently unreachable target as `deferred`. Never invent a folder.

## Verify and Report

1. Re-run both JSON inventories and native version queries.
2. Confirm expected project/global precedence and every requested supported-agent
   projection.
3. Where no trustworthy version exists, compare installed bytes or a cryptographic
   hash with the published artifact.
   If the authoritative source exposes no comparable version/ref/digest, report
   freshness as `unknown` after update rather than manufacturing certainty.
4. Restart or reload affected agents whose loaders cache skills; an active session
   may continue using old instructions until reopened.
5. Report `scope × agent/channel × identity` as `updated`, `already current`,
   `manual action required`, `unsupported`, `deferred`, `failed`, or `out of scope`.
6. Include the release-note/update link and encourage affected humans and agents to
   update, but never collapse partial success into “everything is updated.”

## Keeping a Pack Current

Nothing in the update path announces that a pack moved, and the Skills CLI cannot
be asked. Its `check` is a bare alias for `update`: it mutates, there is no dry
run, and its exit code reports failure rather than availability—exit 0 covers
both “nothing to do” and “I just rewrote every tracked skill.” Anything that runs
the CLI to *see* whether an update exists performs one instead, non-interactively,
at a scope inferred from whatever directory it inherited.

Detection must therefore be built apart from application. This skill carries both
halves, and the seam between them is where consent lives.

### Detecting drift

`scripts/check-pack-freshness.mjs` is read-only. It reads the global lockfile,
asks the source repository for one tree, and compares the folder hash the
lockfile already records against the hash upstream now has. It starts no process,
calls no CLI, and writes nothing but its own cache.

```bash
node scripts/check-pack-freshness.mjs --source <owner>/<repo>
```

Silence means current. Drift prints the stale skill names, the latest release, and
the exact command that would apply it. With `--repo <project>` it also lists that
project's adapted pins, each against the latest release, current ones included,
because that run is an inventory; a copy of another source is listed as not
compared, and an adapted copy is never named in the command. An inventory is
never silent, so `--repo` is refused with `--hook`.
Whatever it could not determine—an unreadable lockfile, an unreachable source, an
entry carrying no comparable hash, its own crash—prints a `PACK_FRESHNESS_UNKNOWN`
block that says so. Unknown is a third state and is never folded into “current”:
where silence is the healthy signal, a failure that renders as silence reads as
health.

Every verdict goes to stdout; only a usage error goes to stderr. That split is
mechanical, not stylistic. On the hook channel below, stderr does not supplement
stdout—it replaces it—so a verdict written to stderr is a verdict any stray line
from any other process can erase.

Exit codes are a machine-readable API for a caller that wants one: 0 when current,
untracked, or unknown; 2 on drift, and with `--repo` when an adapted pin moved or
differs from the latest release; 1 on a usage error. **Nothing user-facing may
depend on them.** An earlier version of this skill delivered through the exit code
and so reported `unknown` by exiting silently—the exact failure the paragraph
above forbids, shipped inside the check that forbids it.

A differing hash means different, not newer. Git tree hashes carry no ordering, so
an upstream revert or force-push renders exactly like a release, and the printed
command would move the installation to whatever upstream now holds, backwards
included. Proving direction needs commit-history requests this check does not
make, so the notice states the limit rather than implying an upgrade.

Answers are cached with two deliberately different lifetimes. A current answer
expires in an hour; a drifted one in twelve. A drifted pack is re-announced every
session because the user has not acted yet, while the request is not repeated
because the answer cannot change until they do. The verdict is recomputed from the
lockfile on every run, so an update silences the notice at once instead of at the
end of a cache window.

### Being told, and being updated

`scripts/install-freshness-hook.mjs` writes a `SessionStart` hook that runs the
checker, for Claude Code or, with `--agent codex`, for Codex. The user runs this. No
skill may install it on their behalf. Codex takes `notify` only, and runs the hook
only after the user has approved it in its `/hooks`.

```bash
node scripts/install-freshness-hook.mjs --mode notify --source <owner>/<repo>
node scripts/install-freshness-hook.mjs --mode auto --source <owner>/<repo>
node scripts/install-freshness-hook.mjs --agent codex --mode notify --source <owner>/<repo>
node scripts/install-freshness-hook.mjs --remove    # with --agent codex for Codex's
```

`notify` reports and stops. It cannot mutate anything, because the checker cannot.
Its hook is synchronous and always exits 0, handing the report to the model as
`hookSpecificOutput.additionalContext`. The session waits for it: at most two
requests fenced at five seconds each, so roughly ten seconds on a cold check and a
process spawn on a cached one. That cost is paid deliberately, because the
asynchronous exit-2 rewake it replaced cannot carry this report at all. A
synchronous `SessionStart` hook that exits 2 *discards* the stdout exit 0 would
have delivered, and an asynchronous one delivers nothing on exit 0—which is the
code a check that could not determine freshness returns.

`auto` applies exactly the update the checker named. **Installing auto mode is the
user's standing consent, for that source and that scope only.** This is not an
exception to the rule that mutation requires an explicit request—it is the one
channel through which that request can be made ahead of time, recorded in a form
that can be read back and withdrawn with `--remove`. It authorizes nothing beyond
the source and scope named at install time: no other pack, no project scope, and
no deletion.

Auto cannot be synchronous—it may spend minutes inside `skills update`—so it stays
asynchronous and wakes the model by exiting 2 whenever the checker had anything to
say: drift, a failed update, or a check that could not tell. It never keys that
decision off the checker's exit code, because 0 there covers both “current” and
“could not tell”. Two costs come with that channel, measured rather than assumed
and recorded in `adapters/HOOK-OUTPUT-NOTES.md`: in a non-interactive `claude -p`
run a rewake landing after the turn ends is dropped entirely, so the update happens
and nobody is told; and the harness announces the wake as a `Stop hook blocking
error`, which is why the hook carries a `rewakeMessage` saying what the text is.
Without it, agents have been observed hunting the session for a fault that does not
exist, and refusing the whole message as prompt injection.

Never widen that command into a bare `skills update`. Named skills bound what is
rewritten, `--global` pins the scope instead of letting the working directory
choose it, and `--yes` keeps an upstream deletion a printed warning rather than a
removal. An applied update still proves nothing about the agent projections;
re-inventory and verify each one.

## Adapting a Pack Skill to One Project

A project that needs a pack skill to carry its own values — who rules, which zone,
where records go, which of its own skills does a sibling's job — adapts the skill
instead of forking it. The adapted copy is generated from the pack skill at a
pinned ref and the project's overlay: bindings for the skill's slots, additions
keyed to its step and hard-line ids, and project traps. The copy is committed, so
every worktree and branch has it with no network, and it is never edited by hand.
The contract is the pack's `docs/project-adaptation.md`; the files, the ten checks
and the failure modes are in [adapting a pack skill](references/adapting.md).

`scripts/adapt.mjs` is the composer: dependency-free Node plus git, reading the pack
with git plumbing only, so nothing in a fetched tree runs. Run it the first time
from a clone of the pack checked out at the pinned ref; it vendors itself into the
project, and the vendored copy runs from then on.

```bash
# The first time: a clone at the pinned tag or full sha (the guide says how for a
# sha); compose prints the change, then writes it and vendors the composer.
git clone https://github.com/<owner>/<pack> <clone> && git -C <clone> checkout --detach <ref>
node <clone>/skills/update-agent-skills/scripts/adapt.mjs compose --repo <project> --pack <clone>
node <clone>/skills/update-agent-skills/scripts/adapt.mjs compose --repo <project> --pack <clone> --write
# From then on, the vendored copy.
node <project>/.claude/skill-adapters/.tool/adapt.mjs check --repo <project>     # offline
node <project>/.claude/skill-adapters/.tool/adapt.mjs outdated --repo <project>  # online, reads only
```

- **Composing is installing, so this skill's consent rules hold.** `compose` prints
  the change and writes nothing without `--write`, and it refuses to overwrite a copy
  edited by hand unless told `--discard-hand-edits`.
- **`check` belongs in the project's tests.** It is offline and fast. A hand edit, an
  overlay changed without composing, a pin moved but not composed, or an overlay that
  cites an id the skill does not declare turns it red.
- **A pin is a tag or a full commit sha, never a branch.** Moving it is a review:
  `outdated` says when a newer tag leaves the skill's tree unchanged, so there is
  nothing to read, and names the `git diff` to read when it changed. Edit the ref,
  compose, and review the generated diff, which is that upstream change and nothing
  else. In a repository onboarded with `onboard-project`, refresh its profile in the
  change that moves a pin, composes a first copy or removes one, or its check names
  the copy at every session start.
- **A moved tag stops the line.** `outdated` raises an alarm, and `compose` refuses
  until the new commit is recorded on purpose.
- **The composer moves with the pin only when a person runs the new one.** The
  vendored composer is whichever ran `compose --write`, and check 7 holds every copy
  to it; `compose` never runs one it fetched. When the pinned ref ships another
  composer, `compose` notes it and `outdated` flags it: compose again with the one
  from a clone at that ref.
- **`skills update` never moves an adapted copy.** Inventory adapted copies with
  `check-pack-freshness.mjs --repo <project>`; move one by moving its pin and composing.

## Usage Examples

```text
Update this released skill for all supported agents in global scope on this
machine. Inventory JSON and provenance first, preserve plugin namespaces and
copy/symlink form, update through each owning channel, reload cached runtimes, and
report unsupported or manual planes separately.
```

```text
Adapt this pack skill to the project: compose it from the pinned release and our
overlay, show me the change, and check it. Write nothing until I say so.
```

```text
Prepare the update communication only. Make the changelog, repository README,
release notes, and agent-facing update guidance agree with the published release.
Do not update any local library.
```

## Pitfalls

- **Update before release:** branch bytes are not an update source.
- **One scope called all:** project and global inventories are independent.
- **One agent called all:** `--agent '*'` covers only the installed CLI's supported
  set; native/manual/remote and unsupported clients remain separate.
- **Shared path counted repeatedly:** deduplicate physical targets while still
  reporting each consuming agent.
- **Portable name, nonportable payload:** validate standard `SKILL.md`, relative
  carried files, and absence of one-agent-only interpolation before copying.
- **Upstream deletion mirrored:** deletion is a separately confirmed destructive
  operation, never an ordinary update.
- **Unmanaged overwritten:** absence of provenance requires approval, not guessing.
- **Successful command called current:** verify version, namespace, bytes, or hash.
- **Changelog as commit dump:** write outcomes and update action for a human reader.
- **Announcement as consent:** encouraging adoption does not authorize mutation.
- **A check that updates:** the CLI's `check` is an alias for `update`; asking it
  whether a pack moved moves it. Detect drift read-only, apply it deliberately.
- **Silence mistaken for health:** when “no output” means current, a check that
  crashed or could not reach the network must report `unknown`, never nothing.
- **Exit code used as the delivery channel:** an exit code that means two things
  cannot announce either. Deliver the words; keep the code for machines.
- **Drift read as an upgrade:** a tree hash is equal or unequal, never later. A
  revert upstream reads as drift and “updating” to it walks the user backwards.
- **An adapted copy treated as an install:** `skills update` never moves it, and a
  hand edit is lost at the next compose. Put project text in the overlay; move the pin.
- **A pin moved without reading:** a changed tree is upstream text the project now
  carries. Read the diff `outdated` names before composing.

## Verification

- [ ] Published source/version/artifact exists and was read back.
- [ ] Changelog, repository/catalogue README, human release notes, and agent update
      guidance agree.
- [ ] Every mutated scope/machine/agent/channel was explicitly requested.
- [ ] Global and project inventories were captured before and after.
- [ ] A deduplicated target manifest was presented before every local write.
- [ ] Managed/unmanaged and copy/symlink ownership was preserved.
- [ ] Upstream-missing skills are removal candidates requiring separate destructive
      confirmation, not ordinary update deletions.
- [ ] Without a comparable authoritative version/ref/digest, freshness is
      `unknown`, never inferred from command success or timestamps.
- [ ] Native, manual/upload, remote, and unsupported planes have literal outcomes.
- [ ] Installed bytes/version/namespace and runtime reload were verified.
- [ ] Users and agents receive exact update guidance without false completion.
- [ ] Freshness was detected without invoking a command that mutates.
- [ ] Any standing auto-update names the source and scope it covers, was installed
      by the user, and can be withdrawn.
- [ ] `unknown` reaches the conversation on the same channel a drift notice does,
      and no verdict depends on an exit code to be delivered.
- [ ] Adapted copies were inventoried by pin, moved only by composing, and `check`
      passes on each.
