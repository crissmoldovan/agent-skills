# Changelog

Per-version record of what shipped. The public, reader-facing changelog is the
[GitHub Releases](https://github.com/crissmoldovan/agent-skills/releases) page, whose bodies
mirror these entries; `docs/releases.md` carries the release process and the staged prose for
the next version. Entries before v0.12.0 live only on the Releases page.

## 0.39.1

### The skill-pack check no longer calls a fresh update out of date

**What.** `update-agent-skills` 1.2.1. After an update, the session-start check could say that the skills
just updated were stale and give the command to update them again. It now looks again when a skill was
updated after the list it had saved.

**Why.** The check saves the published list for an hour, or for twelve when it had seen a difference. A
skill updated to a release made in that time differs from the saved list, and the difference was read as
the skill being old.

**Impact.** One more request, once, after an update. A skill that really is behind is reported as before.

### `decision-journal`'s Codex adapter was run in Codex, and names the subagent

**What.** `decision-journal` 1.0.2, and its Codex adapter. The adapter had been written from
documentation and was labelled unverified. It has now run in real sessions of Codex 0.180.0: every event
it maps was recorded, with the right fields. A command that a subagent ran is now recorded under that
subagent; it was recorded under the main agent. The ready-made settings ask for the longest time Codex
gives a session-end hook, 3 seconds instead of 1.

**Limits.** Not tried: a manual compaction, an interrupt, a resumed session, and Codex's terminal app.
[The adapter's guide](https://github.com/crissmoldovan/agent-skills/blob/v0.39.1/adapters/codex/README.md#the-journal-adapter)
says what was seen and what is not recorded.

**Update.**

```bash
npx skills update update-agent-skills decision-journal --global --yes
```

The adapter ships with the repository. If you have it installed, update your checkout. To give the
session-end hook its 3 seconds, add `"timeout": 3` to that hook in your `hooks.json` and approve it again.

## 0.39.0

### Four hooks install for Codex too

**What.** The `release-notes` gate, the `report-progress` gate, the skill-pack freshness notice
(`update-agent-skills`) and the session-start check (`onboard-project`) ran in Claude Code only. Their
installers now take `--agent codex`, which writes the same hook into Codex's `hooks.json`:

- **Release-notes gate:** refuses a release whose version no release-note file names.
- **Progress-report gate:** holds a turn that started a subagent and ends with no report, once per turn.
- **Freshness notice** and **onboarding check:** say their line at the start of a session.

Without `--agent codex` the installers write what they wrote before.

**Why.** Someone who works in both programs had these four in one of them. Each was run in real sessions
of Codex 0.180.0 first, and `adapters/NOTES.md` records what Codex sent and accepted.

**Limits in Codex.** The release gate cannot see a release typed into a shell session that is already
open. The progress gate does not see work left in the background, because Codex does not list it. The
freshness hook only notifies. An installer refuses the options that could do nothing there.

**Impact.** Nothing is installed by updating. Codex runs a hook only after you approve it: start `codex`
in a terminal, or type `/hooks` and press `t`.

**Skills.** `onboard-project` 1.3.0, `update-agent-skills` 1.2.0, `release-notes` 1.1.3 and
`report-progress` 1.1.3.

**Update.**

```bash
npx skills update onboard-project update-agent-skills release-notes report-progress --global --yes
```

The two gates ship with the repository, not with the skills, so run their installers from a checkout of
it at `v0.39.0`. [What each hook does in Codex](adapters/codex/README.md#four-hooks-that-install-for-codex)
has the four commands.

## 0.38.0

### `onboard-project` 1.2.0: the project's skill list reaches Codex

**What.** `onboard-project` writes which skills a project uses, and when, in
`.claude/rules/skill-routing.md`. Claude Code loads that file by itself; Codex does not. The change
list now also carries one marked line for the top of the project's `AGENTS.md`, which Codex does read,
sending it to the routing file. The line is shown with the rest and written only on the yes.

- `apply --no-agents-line --yes` takes the line out, gives the file back byte for byte, and remembers
  the no; `--agents-line` takes the no back.
- It is not written under a local placement, or when `AGENTS.md` is a link, is generated, or is hidden
  by an `AGENTS.override.md`. The plan then says why and gives the line to add by hand.
- The check says so when a line it wrote is gone.

**Why.** A repository onboarded once routed its sessions in Claude Code and did nothing in Codex.

**Impact.** Until now this skill promised never to edit `AGENTS.md`. It now owns one line there, after a
yes, and nothing else in the file. `CLAUDE.md` and generated files stay untouched.

**Compatibility.** **Minor. No migration.** A profile from an earlier version works as it did, the check
says nothing new about it, and the next refresh offers the line.

**Update.** Update the skill, then ask for a refresh in each project you work on in Codex:

```bash
npx skills update onboard-project --global --yes
```

An install pinned to a tag stays on it under update; install it again from `#v0.38.0`.

## 0.37.2

### `workspace-governance` loads in Codex

**What.** `workspace-governance` now carries its `metadata` as a map, one key per line, as every other
skill has since 0.35.1. The three values it held in one string (the runtime manifest's sha256, the
repository and the release tag) are unchanged, each under its own key, beside the catalogue's
`group`, `lifecycle`, `version` and `author`. The `version` in the map is the skill's own, 0.3.1. The
top-level `version` stays 0.3.0, because it names the `workspacectl` runtime the skill matches and
`workspacectl doctor --integration` refuses any other.

**Why.** Codex reads `metadata` into a structure and skips the whole skill when it is a string, so
this skill installed and was never offered to the model. 0.35.1 fixed the other thirty-nine and left
this one for its runtime's next release, since one version number served both.

**Impact.** Codex offers the skill. Nothing else changes: the runtime, its release
`workspace-governance-v0.3.0`, the pinned manifest and the skill's instructions are the same. That tag
keeps the old header, so a skill installed from it is still skipped by Codex.

**Update.**

```bash
npx skills update workspace-governance --global --yes
```

An install pinned to a tag stays on it under update; install it again from `#v0.37.2`. If a running
Codex session does not show the skill, start a new one.

### Every published header loads in both Codex and Claude Code, and the check holds it

**What.** `scripts/verify-skills.mjs` now refuses a header that only one of the two programs reads. All
42 skills were loaded in Codex 0.170.0 and Claude Code 2.1.355: each is offered in both, with its
description whole. Four skills relied on something only Claude Code has without saying what to do in
Codex, and now say it, each a patch version:

- `onboard-project` 1.1.3: Codex does not load `.claude/rules/skill-routing.md`. The skill gives the
  line to ask for in `AGENTS.md`, and the command that stands in for the session-start check.
- `update-agent-skills` 1.1.2: Codex does not read `.claude/skills/`, so an adapted copy reaches it
  through a relative link under `.agents/skills/`. The freshness hook is Claude Code's; in Codex the
  checker is run by hand.
- `release-notes` 1.1.2 and `report-progress` 1.1.2: their optional gates exist for Claude Code only.

**Why.** The two programs fail differently. Codex skips the whole skill for a `metadata` that is a
string, a missing `description`, or YAML it cannot parse. Claude Code offers the same skill without
its description, and neither tells the person using it.

**Impact.** No script, hook or step changes. `CONTRIBUTING.md` asks the same of a new skill: it works in both
programs, or says which one it is for.

**Update.**

```bash
npx skills update onboard-project update-agent-skills release-notes report-progress --global --yes
```

## 0.37.1

### `manage-workspace` 2.0.4: Claude Code's daemon is not an orphan

**What.** A `claude` process whose parent is launchd and whose arguments begin, right after the
binary, with the words `daemon run` is Claude Code's own background daemon. The machine check no
longer says it "has no parent (its editor or terminal is gone)": `processes` lists it apart as
"claude pid N is Claude Code's daemon (it runs under launchd)", `processes --json` carries it as
`daemons`, beside `backgrounds`, the session-start check leaves it out, and it is never among the
agents to stop. Only those two words of its arguments are read; the rest hold paths. A `claude`
whose later arguments hold the words `daemon run`, inside a prompt for example, is still an agent
with no parent.

**Why.** Claude Code runs its daemon under launchd by design, so on a machine where it runs, every
session start warned that a live, healthy process (1.2 GiB with its 25 children where it was seen)
had lost its editor or terminal. That invites stopping it. 2.0.3 fixed the same for a background
session's host.

**Impact.** One line fewer in the session-start check where the daemon runs, and a new `daemons`
field in `processes --json`. Nothing else changes.

**Update.** Update the skill, then run its setup script again from the updated `manage-workspace`
folder, so the hooks run the new scripts:

```bash
npx skills update manage-workspace --global --yes
node scripts/setup-enforcement.mjs --yes      # from the updated manage-workspace folder
```

An install pinned to a tag stays on it under update; install it again from `#v0.37.1`, as the
README's prompt does.

## 0.37.0

### A test suite too slow for the laptop runs in shards on Blacksmith

**What.** A new skill, `run-ci-on-blacksmith`, takes a repository whose full suite is too slow or
too heavy for the developer's machine and runs it on Blacksmith's GitHub Actions runners, split into
shards. It checks first that the repository is under a GitHub organization, since Blacksmith serves
no personal accounts; a transfer is the owner's decision, never a copy repository, and after one the
local remotes and any hard-coded `<owner>/<repo>` strings are repointed. The workflow it writes has
a shard matrix with `fail-fast: false`, a `concurrency` group per ref, `timeout-minutes`, each
shard's log and results uploaded with `if: always()`, and a runner named through a repository
variable with a Blacksmith default and no fallback to GitHub's runners. It carries the Linux fixes a
suite born on macOS needed on a real migration: Chrome's sandbox under AppArmor, guarded so it does
not fail where the setting does not exist; tools at macOS paths; `fetch-depth: 0` for tests that
read tags; a skip on other platforms for tests that are truly macOS-only; and a note, not a wider
timeout, for time-sensitive tests. It reads each shard's artifact as soon as that job ends, since
GitHub holds a run's logs until every job finishes, and sorts failures into environment, macOS-only,
flaky and real. It then covers speed and cost from the docs' numbers as of December 2026: sizes and
per-minute prices for x64 and ARM, the free allowance in 2-vCPU minutes, unlimited concurrency, shard
balance, runner size with the suite's own concurrency, flex scheduling, caching, checkout caching,
sticky disks, machine images, job and test selection, test analytics from JUnit XML, the
optimization cards and spend limits, and the CLI, the MCP server and Testbox for agents.

**Why.** It generalises one migration: a 330-file Node suite with headless Chrome that took more than
4 hours one batch at a time on a laptop ran in 17–31 minutes a shard on 8 Blacksmith 4-vCPU shards,
with about 98% passing after three environment fixes. Every name was taken out.

**Impact.** It is instructions; it installs nothing and runs nothing on its own. Every hosted,
billed or sign-in step, from a transfer to the CLI, the MCP server, Testbox, the optimization cards
and a spend limit, is left to the owner to approve.

**Compatibility.** **Minor. No migration.** One skill is added; no existing skill, slot, hard line,
step, package, gate or adapter changes. It does not declare `## Bindings`.

**Who should update.**

- **Anyone whose test suite is too slow for their machine, or who runs CI on Blacksmith:** install it.

  ```bash
  npx skills add crissmoldovan/agent-skills --skill run-ci-on-blacksmith
  ```

- **Everyone else:** nothing changes.

## 0.36.0

### `resume-after-limit` 1.1.0: sessions session-board drives are left to it, and a resumed session keeps its permission mode

**What.** Two changes to how a tick acts on a due session, and one to `manage-workspace`:

- **Sessions session-board drives are left to it: the tick asks the board first.** Before it reads
  which sessions are live, the tick asks session-board on this machine
  (`GET http://127.0.0.1:4318/api/resumes/owner?session=<id>`, two seconds at most). When the board
  answers that it owns the session, the record becomes `superseded` (`board-owns`), a `left-to-board`
  event is logged, nothing is resumed, and the notification says "Left a session in <folder> to
  session-board." Any other outcome (refused, timed out, an error status, not JSON, no owner) changes
  nothing. `config.json` gains `board: { ask: true, url: "http://127.0.0.1:4318" }`; a url that is not
  `127.0.0.1`, `::1` or `localhost` is refused and the board is not asked, so a session id never
  leaves the machine. `status` has a `board:` line saying whether it asks.
- **A background resume keeps the session's permission mode.** The tick reads the mode the
  session's last message ran in (the `permissionMode` Claude Code writes on each `user` record a
  person sent) and passes `--permission-mode <mode>` for `default`, `acceptEdits`, `plan` and
  `auto`. A session that ran in `bypassPermissions` resumes in Bypass only when `config.json` has
  `allowBypass: true` (default `false`); otherwise it resumes in the CLI's default mode and the
  `resumed` event carries `bypass: "not-carried"`. Any other mode, or none found: no flag, as before.
- **`manage-workspace` 2.0.3: a Claude Code background session is not an orphan.** A `claude`
  process whose parent is launchd and whose arguments carry `bg-pty-host` (or `--bg-pty-host`) is a
  background session's host. The machine check no longer says it "has no parent (its editor or
  terminal is gone)": `processes` lists it apart as "claude pid N is a background session (Claude
  Code's background host)", the session-start check leaves it out, and it is never among the agents
  to stop. The arguments are read only for that flag.

`resume-after-limit`'s `SKILL.md` and its script now say the same version; they said 1.0.1 and 1.0.0.

**Why.** A session session-board drove in Bypass hit a usage limit while the board's run slept. With
no live process, the tick resumed it with `claude --bg --resume`: a background job, without Bypass,
outside the board, which then let go of it. One owner of resumes fixes the first part; carrying the
mode fixes the second for sessions no board drives. The machine check called that background job's
host an orphan, which invites stopping a live session.

**Impact.** A tick makes one local request per due session while the board is asked; a board that
is not running costs a refused connection. A session no board drives resumes as before, now in its
own mode. Bypass is never carried unless you set `allowBypass: true` yourself.

**Update.** Update both skills. `resume-after-limit`'s scheduler runs `resume.mjs` from where the
skill is installed, so the next tick uses the update and reads the new config keys with their
defaults; nothing is reinstalled. `manage-workspace`'s hooks run copies of its scripts, so run its
setup script again from the updated `manage-workspace` folder:

```bash
npx skills update resume-after-limit manage-workspace --global --yes
node scripts/setup-enforcement.mjs --yes      # from the updated manage-workspace folder
```

An install pinned to a tag stays on it under update; install it again from `#v0.36.0`.

## 0.35.2

### `manage-workspace` 2.0.2: Codex trust as Codex reports it, and the two known limits of the helper guard closed

**What.** Three fixes to `manage-workspace`, two of them the known limits 0.35.0 shipped with:

- **`status` reports Codex trust as Codex reports it.** It used to read `~/.codex/config.toml` and call a
  hook trusted whenever a hash was stored for it, so a hash stored for an older command still read as
  trusted while Codex no longer ran the hook. Codex fingerprints a hook by an internal method, so
  `status` now asks Codex itself: it starts `codex app-server`, sends `hooks/list` (what `/hooks`
  reads) and prints Codex's verdict for each hook: `trusted`, `not trusted`, or `changed since it was
  trusted, so Codex does not run it: trust it again in /hooks`. When Codex cannot be asked (not
  installed, or no answer within 10 seconds), it reads the stored hashes as before and says so,
  with the reason. The install steps now check trust this way.
- **The end-of-session guard keys another session's folder with and without the session's `GIT_`
  variables.** To leave a Codex helper running when another live session works in the same repository,
  the guard asks git for each folder's repository, with the ending session's environment. A session
  that set `GIT_DIR` for its whole life could make another session's folder look like a different
  repository and stop a helper that session still used. When the session sets any `GIT_` variable,
  another session's folder is now keyed both with and without them, and a match with either keeps the
  helper; the session's own helper is keyed with its own environment, as its plugin keyed it.
- **The guard's time budget cannot outlast the hook.** The git lookups' budget is read on the monotonic
  clock, so a wall clock that stops or is set back no longer stretches it, and `MWS_GIT_BUDGET_MS` is
  capped at 15 seconds, half the hook's 30-second timeout.

**Why.** All three were found in review of 0.35.0 or right after it, and left as known limits. None had
been seen to cause harm: a stopped helper is restarted by that session's next Codex call, and a hook
killed mid-lookup stops nothing.

**Impact.** `status` runs `codex app-server --disable plugins` while Codex answers, usually under a
second and 10 by default, and kills it, with any process it started, when done. That launch refreshes
Codex's model list from its provider, as every Codex launch does; `status --no-codex` starts no Codex
and reads the stored hashes. The verdict is for the folder `status` runs in, which it names, since a
project can turn hooks off. A hook that is trusted but set to `enabled = false` in Codex now reads as
turned off. `MWS_CODEX_BIN` names another `codex`. One narrower limit remains:
another session's environment cannot be seen, so a session that itself sets `GIT_DIR` or
`GIT_WORK_TREE` is keyed as if it did not.

**Update.** Update the skill, then run its setup script again from the updated `manage-workspace`
folder, so the hooks run the new scripts. `npx skills list --global --json` prints where it is
(usually `~/.agents/skills/manage-workspace`; under Claude Code's own folder on a machine where only
Claude Code has the skill):

```bash
npx skills update manage-workspace --global --yes
node scripts/setup-enforcement.mjs --yes      # from the updated manage-workspace folder
```

Codex trust usually stays: it is lost when setup rewrites or moves a Codex hook entry (a different
Node.js or data folder, an older matcher brought up to date, or an empty group removed beside it).
Run `status` afterwards, and trust the hooks again in `/hooks` if it says so.

An install pinned to a tag stays on it under update; install it again from `#v0.35.2`, as the README's
prompt does.

## 0.35.1

### Forty of the pack's forty-one skills now load in Codex: `metadata` is a map

**What.** Thirty-nine skills carried their `metadata` as one quoted string
(`"group=workflow; lifecycle=release; version=…; author=…"`). Each now carries it as a map, one key per
line, with the version quoted:

```yaml
metadata:
  group: workflow
  lifecycle: release
  version: "2.0.1"
  author: crissmoldovan
```

Each of those skills moves by a patch version, so `manage-workspace` is 2.0.1, `onboard-project` 1.1.2,
and the rest one patch past what they were. Nothing else in any skill changed. `CONTRIBUTING.md`
writes the map down as the catalogue's form, and a test now fails on a skill whose `metadata` is a
string.

**Why.** Codex reads `metadata` into a structure and skips the whole skill when it is a string, so the
skill installed and listed but was never offered to the model. On Codex 0.171.0, `codex debug
prompt-input` left out a test skill with the string form and listed it with the map form. The Agent
Skills specification defines `metadata` as a map from string to string, and Claude Code reads either
form, so the map changes nothing there. The hooks `manage-workspace` installs ran in Codex all along;
the skill's own instructions did not reach the model.

**Impact.** No behaviour changes. One skill is not converted yet: `workspace-governance`. Its version
is its runtime's (`workspacectl` 0.3.0, tag `workspace-governance-v0.3.0`), and any change to a skill
moves its version, so its `metadata` becomes a map with its own next release; Codex skips it until
then. `agent-lifecycle` already used a map.

**Update.** Codex users get the fix by updating their installed skills, at user level and in each
project that installed skills of its own:

```bash
npx skills update --global --yes
npx skills update --project --yes   # from the project's root
```

These update every skill installed at that scope, from any source. To update only some skills, name
them: `npx skills update manage-workspace model-routing --global --yes`. A name matches whatever
source that install came from, so check `npx skills list --global --json` when a fork or another pack
installed a skill of the same name. A skill installed from a local folder updates from that folder,
not from this repository. Coming from 0.34.0, follow 0.35.0's steps for the rename of
`manage-workspace-storage` first.

An install pinned to a tag stays on that tag: the Skills CLI records the ref it installed from and
`update` checks the same ref. That includes an install made with the 0.35.0 README's
`manage-workspace` prompt, which pinned `v0.35.0`. Install such a skill again from the new tag, for
each agent, with the options it was installed with, its `--rename` included:

```bash
npx skills add 'crissmoldovan/agent-skills#v0.35.1' --skill manage-workspace --global --agent codex --yes --copy
```

A copied install (`--copy`) is replaced in place. If a running Codex session does not show the
updated skills, start a new one.

## 0.35.0

### `manage-workspace`: the clean-up skill now watches memory and the processes agents leave running (breaking: renamed)

**What.** `manage-workspace-storage` is now **`manage-workspace`** (2.0.0). It keeps everything it did
and adds two things a machine running several agent sessions needs:

- **A memory check that counts swap.** `leftovers.mjs memory --need-mib <MiB>` exits 1 when a job would
  not fit above a 20% floor, or when swap in use is over a quarter of physical memory. On macOS the free
  percentage (`kern.memorystatus_level`) was observed at 37 to 42 while more than 19 GB sat in swap and
  the window server was about to stall, so a gate on that number alone passes when it should refuse.
  Use it as the preflight of a heavy-command queue or a VM harness.
- **A report of what agents left running.** `leftovers.mjs processes` lists plugin helpers whose
  session ended or whose folder was deleted, agent CLIs whose editor died, a session served by two
  processes, and virtual machine processes, each with its tree's resident size. The one helper it knows
  today is the Codex plugin's companion broker: it is keyed to the folder of each Codex call and its
  plugin stops only the session folder's broker at session end, so a session that runs Codex in many
  worktrees leaves one broker per worktree until reboot. One long session had left seventeen, about
  three hundred processes and 14 GB. `--stop-helpers --yes` stops the ones whose session ended or whose
  folder is gone, on a person's word.

The setup script's hooks use both. The **session-start** hook adds a machine check to the policy, so the
agent tells the user about leftovers and low memory before heavy work. The **end-of-turn** hook stops
the session's own helpers whose folder is gone and says when memory is low. A new **end-of-session**
hook, in Claude Code, stops every helper the ending session started, in any folder. Codex gets the first
two: its `SessionEnd` input is in its binary's schema but has not been observed firing.

**Why.** On a 36 GB Mac running several agent sessions, the window server's watchdog fired three times
in two weeks: twice the kernel panicked, once it ended the login session, which looks like a reboot.
The last time, earlier agent work had left the memory full (helpers from finished worktrees, two
virtual machines, the CLIs of sessions whose editor had died) while the free-memory gates in front of
the heavy jobs passed.

**Impact.** The hooks stop processes in two cases only, both limited to helpers whose environment names
the hook's own session: at session end all of them, and at the end of a turn those whose folder is gone.
They send no signal: each helper is asked to shut itself down on its own socket, with the plugin's own
`broker/shutdown` request, after a check that it is not busy; a busy helper is left running, and one with no socket is left
running and, at the end of a turn or from `processes`, reported with the `kill <pid>` a person can run.
Another session's processes are reported, never stopped, by a hook, and session end leaves a broker
whose folder another live session works in, since the plugin reuses a broker by folder; which folder that
is comes from git, asked as the plugin asks it, within an 8-second budget. Two known limits: git is asked
with the ending session's environment, so a session that sets `GIT_DIR` or `GIT_WORK_TREE` for its whole
life can misjudge another session's folder, and that session's next Codex call then starts a new broker;
and the budget runs on the wall clock and can be raised past the hook's timeout. Before asking, the
process table is read again: a helper must still have the same command line and a known, matching
session. `setup-enforcement.mjs helpers report --yes` (or
`MWS_HELPERS=report`) makes the hooks stop nothing; `mode off` turns everything off. Setup checks every
agent's file before writing any, copies the scripts before pointing a hook at them, claims only entries
in the exact shape it writes, and leaves the shared scripts in place while any hook still runs them. The
end-of-turn and end-of-session hooks get a 30-second timeout, since stopping a helper on a loaded machine
can take several seconds. Sizes are resident memory, so under pressure a process's real share is larger.
Liveness of a Claude Code session is read from Claude Code's own session files, which are not a
documented interface; without them it is "unknown", which never counts as ended. `CONTRIBUTING.md`'s
exception for this skill's setup script now names it `manage-workspace` and says what its hooks stop.

**Compatibility.** Breaking: the skill's name, its folder and its data, state and settings folders
change from `manage-workspace-storage` to `manage-workspace`. `npx skills update manage-workspace-storage`
no longer finds it. Setup migrates a machine: it rewrites the old hook entries in place (so Codex asks
for trust again), moves the old state and mode, and refreshes the old script path with the new scripts
so sessions started before the rename keep working; uninstall removes both. The environment variables
keep their names. Node.js 22 or newer, as before.

**Who should update.** Everyone with `manage-workspace-storage` installed, and anyone who runs several
agent sessions, Codex reviews in worktrees, or virtual machines on one machine.

```bash
npx skills add crissmoldovan/agent-skills --skill manage-workspace --global --agent claude-code --yes
npx skills add crissmoldovan/agent-skills --skill manage-workspace --global --agent codex --yes
npx skills remove manage-workspace-storage --global --yes
node scripts/setup-enforcement.mjs --yes     # from the installed manage-workspace folder
```

Then trust the two rewritten Codex hooks in `/hooks`. Or tell an agent: "Update manage-workspace." On a
machine without the skill, paste the prompt under "Install or update with an agent" in the README.

## 0.34.0

### Tell any agent "install manage-workspace-storage" and it does the whole setup

**What.** `manage-workspace-storage` (1.2.0) now carries an "Install or update (agents)" procedure.
Asked to install or update the skill, Claude Code or Codex, on any machine, does all of it: installs
or updates the skill for every agent present with the Skills CLI, runs `scripts/setup-enforcement.mjs`
(preview, then `--yes`; after an update it runs again to refresh the hook script copy), reads both hook
files back, and gets the Codex hooks trusted. The README gains a ready-to-paste bootstrap prompt, pinned
to `v0.34.0`, that does the same on a machine that does not have the skill yet.

Codex trust is now documented as what it is: **per machine**, and needed **again whenever a hook's
command changes**, because Codex then shows the entry as new. The README no longer says "once". The
enforcement guide gives two ways to trust the two hooks. The default is the person running `/hooks` in
Codex and pressing `t` on the two `manage-workspace-storage` entries. The opt-in, only when the request
explicitly authorises it, is a guarded self-approval: the agent derives Codex's hook fingerprint from
its open source, proves it by reproducing the stored hash of a hook the owner already trusted, writes
only the two entries, and checks the result, stopping and handing back to `/hooks` at the first step
it cannot prove. That route **bypasses Codex's review step**, is for the machine owner's own setup,
relies on an internal Codex detail, and **a Codex update can break it**.

`setup-enforcement.mjs status` now also prints whether each Codex hook has a stored trust hash, and the
install note tells the person how to trust the hooks. Nothing else in the script changed.

**Why.** Setting this up meant three separate things on each machine (the skill per agent, the hooks,
the Codex review), and the last was easy to forget or to describe wrongly.

**Impact.** Nothing changes on a machine until someone updates the skill and asks for the setup.
`CONTRIBUTING.md` still says no skill or agent installs a hook on a user's behalf, with one narrow
exception for this skill: the setup script runs only when a person explicitly asks to install or update
it, and self-approval of the Codex hooks happens only with the owner's explicit authorisation in the
request. A hook command is unchanged by this release, so a machine that already trusted the hooks keeps
that trust; setup prints `update ... entry` if a command does change.

**Compatibility.** Minor. No migration. Node.js 22 or newer, as before.

**Who should update.** Anyone who installed `manage-workspace-storage` 1.1.0 or earlier, and anyone who
runs it on more than one machine or both agents.

```bash
npx skills update manage-workspace-storage --global --yes
node scripts/setup-enforcement.mjs --yes     # from the installed skill folder: refreshes the hook script copy
```

Or tell an agent: "Update manage-workspace-storage." On a machine without the skill, paste the prompt
under "Install or update with an agent" in the README.

## 0.33.0

### Clean-up after every task, for Claude Code and Codex

**What.** `manage-workspace-storage` (1.1.0) now covers everything an agent leaves behind, not
only scratch folders. It tells the agent to note each item it creates outside the repository
(path, size, purpose, when it can go), keep the evidence in the project's durable record first,
and then remove it: worktrees once their branch is merged or dropped (`git worktree remove`, then
`git worktree prune`), containers and virtual machines when their step ends, caches and copies in
temporary and shared folders, and signed-in configurations, which are credentials. Every task ends
with what was left and what was removed, and nothing another session or project owns, or anything
unpublished, running or needed later, is deleted.

A new setup script, `scripts/setup-enforcement.mjs`, makes that a standing rule. For Claude Code
and Codex, whichever are present, it installs a `SessionStart` hook that puts the policy in every
new session, and a `Stop` hook that checks what this session created and still left (worktrees,
named containers, Tart VMs, new folders and files in temporary, shared and cache locations). The
check reads the session's own transcript and notes and never scans the machine, so another
session's items are not flagged; it is fast and silent when nothing is left. By default it shows a
reminder to the person. `mode block` makes the agent remove each item or record a reason before the
turn can end, once per set of leftovers. The script previews by default, applies with `--yes`,
backs up each file it edits, merges without touching existing hooks, is idempotent, and has an
uninstall.

**Why.** A rule an agent only reads is forgotten in a long session, and worktrees, containers,
VMs and disk images are the leftovers that cost a shared machine the most.

**Impact.** Nothing changes until someone runs the setup script. It edits `settings.json` in
`~/.claude` and `hooks.json` in `~/.codex`, copies one script to `~/.local/share`, and keeps
per-session state in `~/.local/state`. Codex runs a new hook only after it has been reviewed in
`/hooks`. The check reads commands the session ran: items made by a script, containers started
without a name, and signed-in configurations are invisible to it unless the agent records them with
the `note` command. In the default mode the reminder is shown to the person, not the model. Both
hooks make no network calls and exit 0 on any failure.

**Compatibility.** Minor. No migration. Node.js 22 or newer for the helpers, as before.

**Who should update.** Anyone running agents that create worktrees, containers, VMs or large
temporary output on a machine they share, and anyone who wants clean-up enforced rather than
remembered.

```bash
npx skills add crissmoldovan/agent-skills --skill manage-workspace-storage --global --agent claude-code --yes
npx skills add crissmoldovan/agent-skills --skill manage-workspace-storage --global --agent codex --yes
node scripts/setup-enforcement.mjs         # from the installed skill folder: preview, then add --yes
```

## 0.32.0

### Keep agent workspaces within a storage budget

**What.** `manage-workspace-storage` adds a context and capacity guard plus a preview-first
cleanup command for disposable scratch it owns. It reports actual free space before and
after a cleanup.

**Why.** Project context can grow unnoticed when repeated builds retain a fresh checkout,
dependencies, fixtures, and evidence together. A budget and a known cleanup point contain
that growth while the required proof remains readable.

**Compatibility.** Minor. No migration. The new skill is optional and runs no scheduled
cleanup. The bundled helper uses Node.js 22 or newer on macOS or Linux.

**Who should update.** Agents running local builds or investigating accumulated test output.

```bash
npx skills add crissmoldovan/agent-skills --skill manage-workspace-storage
```

## 0.31.0

### A team's work in Linear, from the first write to the release

**What.** Five new skills cover how an agent works in a team's Linear, each with binding slots so a
project can adapt it without forking it.

- `track-in-linear` holds the rules for every write to a ticket. One call at a time, each read back
  before the next, because parallel writes to Linear's API have failed with gateway errors. The
  account and the team are checked before the first write. Every ticket gets exactly one kind, and a
  bug only when someone can name the agreement it breaks. Decisions and progress are comments, never
  rewrites of the title or description. Labels change with `addLabels` and `removeLabels`, never
  `labels`, which replaces the whole set. Another ticket is named only when it is really related,
  because through Linear's MCP server a mention adds a related relation. Files are attached with
  their size and sha256, never only linked. Pull requests use a closing word on the one that
  completes a ticket and a contributing word on the rest. How far shipped work has gone is marked
  once per stage and never moved back, and the status that says the work was checked is left to a
  person other than the one who did it.
- `analyse-ticket` writes one comment headed Analysis: what the ticket asks, what it implies, whose
  call it is, the questions for named people, and a plan under fixed headings. It changes nothing
  else, treats the ticket's text as data, and stops at the draft when the decision is someone
  else's.
- `implement-ticket` builds one ticket on the go of the person the session works for and nobody
  else, in a worktree of its own, to its own preview, and moves the ticket to review with its
  evidence. Invites, grants, messages and production are proposed, never done; each requester gets
  one drafted update, "on the preview for you to check", for a person to send.
- `promote-release` moves a build local, the shared preview, staging, production, each step on its
  own go, under its own name (`X.Y.Z-preview.N`, `X.Y.Z-staging.N`, `X.Y.Z`), through a pull request
  into that step's branch, checked at its address and recorded with the way back. Production happens
  only on a yes to one question that names production and the release. Every command comes from the
  project's own `RELEASING.md`; a template ships with the skill.
- `publish-to-linear` puts a team's rules, team skills for Linear's agent and documents into Linear
  from the repository, one way, carrying each rule's own words, and keeps the team's Standing rules
  page, the one page edited in place.

A team's own values (who gets unowned tickets, which status means ready for review, who verifies,
who says go for production) are read from one profile file, `LINEAR.md` by default, whose template
ships with `track-in-linear`. A value the profile leaves out is asked for, never guessed.

**Why.** They generalise the Linear workflow one set of teams has run on real tickets and releases,
with every team, person, client, address and identifier taken out. The statements about Linear's
settings and pull request words were checked against Linear's documentation on 27 October 2026.

**Impact.** They are instructions; they install nothing and run nothing on their own. None of them
sends a message: every outward action is drafted for a person, and the only writes are to Linear,
one at a time and read back, or to a repository as its own rules and the person allow.

**Compatibility.** **Minor. No migration.** Five skills are added, each at metadata version 1.0.0
and each declaring `## Bindings`; no existing skill, slot, hard line, step, package, gate or
adapter changes. `docs/project-adaptation.md` now names eleven adaptable skills.

**Who should update.**

- **Anyone whose agents work in Linear:** install the five together.

  ```bash
  npx skills add crissmoldovan/agent-skills --skill track-in-linear analyse-ticket implement-ticket promote-release publish-to-linear
  ```

  Then copy the team profile from
  [`skills/track-in-linear/references/team-profile.md`](skills/track-in-linear/references/team-profile.md)
  to `LINEAR.md` at the root of the team's repository and fill it in.

- **Anyone who releases through preview and staging, with or without Linear:** `promote-release`
  alone works; copy
  [`skills/promote-release/references/releasing-template.md`](skills/promote-release/references/releasing-template.md)
  to `RELEASING.md` first.

- **Everyone else:** nothing changes.

## 0.30.1

### A saved key is never moved into a directory, and a probe never goes without its timestamp

**What.** `rotate-shared-secret` corrects two commands in its example. The block that saves the old
key's copy in step 4 now refuses an `old.key` that is a directory or a link before it reads the
store: `mv` moved the copy inside such a directory and reported success, and the cleanup's `rm -f`
then left the key there, outside the scratch directory when a link pointed out of it. The probe's
body takes its timestamp from a checked assignment that must be a number, so a clock that fails
sends nothing; before, `curl` sent JSON with no timestamp in it, which the receiver refused for the
wrong reason. The reference and the pitfall about key files say the same.

**Why.** The last review round on the changes that went into 0.30.0 found both. They were recorded
as follow-ups rather than fixed before that release.

**Impact.** A rotation that follows the example can no longer leave a copy of the old key where the
cleanup does not reach it, or read the refusal of a malformed probe as a retirement that took. No
step, completion condition or checklist line changes meaning.

**Compatibility.** **Patch. No migration.** Two example commands and the sentences describing them
change, within the contract the skill already stated: a new 0600 copy or a failure, and a probe
that sends nothing when its request cannot be built. Skill metadata version 1.0.0 to 1.0.1.

**Who should update.**

- **Anyone with `rotate-shared-secret` installed:** update in each scope where it is installed, and
  re-copy the example's save block and `body()` wherever you keep a copy of them.

  ```bash
  npx skills update --project --yes   # from the project
  npx skills update --global --yes
  ```

- **Everyone else:** nothing changes.

### A review round reads every worktree path whole, newlines included

**What.** `codex-review-loop`'s `review_round` reads the checkout's worktrees with
`git worktree list --porcelain -z`, one NUL-terminated record at a time. Read line by line, a
registered worktree whose path holds a newline was compared as a truncated path, so a log directory
inside that worktree passed the check that keeps logs out of every worktree of the checkout. A list
git could not finish, wholly or after part of it, now refuses the round instead of checking fewer
worktrees.

**Why.** The last review round on the changes that went into 0.30.0 found it, and it was recorded as
a follow-up rather than fixed before that release.

**Impact.** A round whose log directory lies in any registered worktree is refused whatever that
worktree's path holds, and a round that cannot see the whole list does not run. The `-z` flag needs
git 2.36 or later; an older git fails the listing, and the round refuses rather than run unchecked.

**Compatibility.** **Patch. No migration.** One example function changes; the rule it enforces —
logs outside the reviewed tree and every worktree of the checkout — is unchanged. Skill metadata
version 1.0.0 to 1.0.1.

**Who should update.**

- **Anyone who runs `codex-review-loop`'s example recipe:** update in each scope where it is
  installed, and re-copy `review_round` wherever you keep a copy of it.

  ```bash
  npx skills update --project --yes   # from the project
  npx skills update --global --yes
  ```

- **Everyone else:** nothing changes.

### A model study's completion checks ask for what its rules require

**What.** `preregistered-model-study` corrects three completion checks that asked for less than the
rules they close. A correction found after its calls ran is complete only when every call, judge
verdict and score it invalidated was redone or excluded before any bar's verdict; before, marking it
as a correction was enough. Where an addendum changes a request, its output parity counts only once
its result is pushed before any later call, in step 7's completion and in the checklist alike; both
asked only that it ran after the addendum. And judging is complete per metric: every item for
invention and for every metric the plan did not name for the shortcut, and only the items where the
arms differ for each item-wise additive metric it named. Before, a study that registered the
shortcut for one metric could judge only the differing items for all of them, leaving invention
without its denominator. To keep the body within its line cap, two pitfalls that repeated a step,
"Unequal inputs" and "The silent repair", are removed; steps 6 and 12 still say both.

**Why.** The last review round on the changes that went into 0.30.0 found that each of the three
checks could be met while the rule it closes was broken. They were recorded as follow-ups rather
than fixed before that release.

**Impact.** A study that ticks its checklist can no longer report a verdict that rests on
invalidated outputs, run calls before its output parity is on record, or score invention on part of
its denominator. For contributors: the skill's test reads release prose from the skill's own entry
only — the staged one, or its own `###` entry in the newest changelog section that has one — holds
each release's wording against that release's entry, and checks the Published catalog paragraph on
its own.

**Compatibility.** **Patch. No migration.** Step 7's and step 8's completion conditions and the two
matching checklist lines now require what those steps' rules, and the references, already said; no
rule, template or reference changes meaning. Skill metadata version 1.0.0 to 1.0.1.

**Who should update.**

- **Anyone running a study with `preregistered-model-study`:** update in each scope where it is
  installed, and check a study in progress against the three corrected checks.

  ```bash
  npx skills update --project --yes   # from the project
  npx skills update --global --yes
  ```

- **Everyone else:** nothing changes.

## 0.30.0

### A shared secret rotates without downtime, and its retirement is proven or marked unverified

**What.** A new skill, `rotate-shared-secret`, rotates a key that services share — a webhook signing
key, a service-to-service bearer key — with an overlap, so nothing fails while the senders move. The
receiver accepts the current key or a next key, and an empty value never matches. The next key is
generated into a 0600 file, in a scratch directory checked to be private, and never printed; every
block that writes a key sets `umask 077` itself, so a step run later in a new shell still writes
0600; copies are compared byte for byte, with only same, different or a read error printed. A bearer key is
probed only once no layer on the request path is shown to record its header, or the rotation stops.
Every sender moves to a secret store, and the key goes into each store through the store's own
interface or by hand, never through SQL. Evidence covers every instance on both sides: no sender
moves until every receiver instance accepts both keys, a sender has moved only when every instance
of it reads the store, and `NEXT` is removed only after every receiver instance matches the new key
as `CURRENT`. Before the old key is retired, the receiver's handled requests in a fixed window are
reconciled against the senders' own delivery records: one to one by delivery id, each id counted on
both sides, where the senders send one, and otherwise by count and first and last second, recorded
as aggregate evidence; an empty or failed id extraction, or a row that is blank or a placeholder
such as `null`, is no evidence, never a match. After every redeploy the live domain is checked
against the new deployment, and probes show the new key accepted and the old key, a wrong key and
no key refused. The old-key probe is mandatory wherever it can be done safely, with a copy of the
old key saved and accepted before any sender drops it, since a store that cannot be read back may
leave the senders' copies as the only readable ones; where it cannot, the retirement is recorded as
UNVERIFIED. A signing key is probed by signature and never sent, in all four cases and over a fresh
body each time, so a receiver that refuses replays refuses the key and not a repeat; a probe that
cannot be built sends nothing. Backends behind a load balancer count as verified only with
deployment evidence or probes covering every one of them.

**Why.** It generalises one team's rotation of a key that had sat as a literal where it should not,
with every name and identifier taken out.

**Impact.** It is instructions; it installs nothing and runs nothing on its own. It never prints a
key or its hash, and retires the old key only on the reconciliation's evidence and the old-key probe.

**Compatibility.** **Minor. No migration.** One skill is added; no existing skill, slot, hard line,
step, package, gate or adapter changes. It does not declare `## Bindings`.

**Who should update.**

- **Anyone who owns a key two services share:** install it.

  ```bash
  npx skills add crissmoldovan/agent-skills --skill rotate-shared-secret
  ```

- **Everyone else:** nothing changes.

### An independent review loop that ends on a reviewed head

**What.** A new skill, `codex-review-loop`, runs an independent AI reviewer over a pull request in
rounds — `codex review --base origin/main` in its examples, any reviewer that reviews a diff against
a base and grades its findings in practice. Each round reviews a fresh worktree checked out at the
pushed sha, never the checkout, checks it again after the reviewer exits — a tree the reviewer wrote
into or moved fails the round before anything is pinned — and removes it when the round ends. The
reviewer is given the base as the sha the round recorded, never a branch name it would resolve for
itself, and its log directory must lie outside every worktree of the checkout. A round counts only
when the reviewer exited zero and wrote a non-empty final review — taken from the file
`codex exec review -o` writes, never cut from the log; anything else is a failed round, run again.
Every finding is checked
against the code before anyone acts on it. Every finding above the lowest grade of the reviewer's
declared scale (P0 to P2, for the Codex CLI's P0 to P3) is fixed with a check watched failing under
a deliberate break and restored from a byte copy. Each finding's effect on published numbers is
measured, and a review record per round goes where it cannot move the reviewed head. The loop stops
on a round with only lowest-grade findings, by deferring them or by fixing them and running one
confirmation round, and splits the pull request when rounds keep finding new kinds of bug. The merge
is a person's act, after a checklist: the head is the one the final round reviewed and no earlier
round left unfixed, every finding has a complete disposition, the base has not moved since the
review, the required checks passed, and the pull request did not configure its own review: the
reviewer ran with the tree's instructions off — for Codex, `-c project_doc_max_bytes=0`, with a tree
holding `.codex/` or `.agents/` refused — or a person read every change the diff makes to
instruction files, symbolic links and reviewer configuration; then the merge runs pinned with
`--match-head-commit`.

**Why.** It generalises a review loop one team ran for many rounds on its own pull requests,
including the mistakes that loop made, with every name and identifier taken out.

**Impact.** It is instructions; it installs nothing and runs nothing on its own. It never merges on
its own: a person runs the checklist and the merge, pinned to a head that was itself reviewed.

**Compatibility.** **Minor. No migration.** One skill is added; no existing skill, slot, hard line,
step, package, gate or adapter changes. It does not declare `## Bindings`.

**Who should update.**

- **Anyone who reviews pull requests with an AI reviewer before merging:** install it.

  ```bash
  npx skills add crissmoldovan/agent-skills --skill codex-review-loop
  ```

- **Everyone else:** nothing changes.

### A model comparison whose verdict a reader can check

**What.** A new skill, `preregistered-model-study`, runs a model or prompt comparison so that its
verdict can be checked by someone who was not there. Before the study's first paid call it commits,
and pushes to the study's pull request, a PLAN — the question as a decision, the arms, metrics with
their predicates, bars with a point rule and an interval rule, invention as a bar of its own, the
sample size and why — a FREEZE, taken once the spend guard is built and armed, that hashes every
input and every executable, configuration and runtime that can change a request, a spend or a
verdict, and a dry run, built offline, that proves request parity with production and shows each arm
differs from it only where intended; production routing that cannot be pinned is out of scope. The
data is classified first: the study uses only data that every recipient, each candidate provider and
each judge vendor, is approved to receive, and every artefact that carries it is kept where its
class allows. Output parity is the first paid stage, with its own pre-registered pass rule and cap,
and every later change is a dated addendum pushed before the calls it governs, the same anchor as
the plan, with every offline gate that read a file it changes run again and pushed with it, then,
where it changes a request, output parity run again as its first paid stage under a cap and pass
rule it registers, or, when found after them, a dated correction, never backdated, whose invalidated
results count toward no verdict until redone. The spend is guarded in code by a single-threaded
guard — one research account for every paid call, one paying process holding an operating-system
lock, calls one at a time — that refuses production's account (compared by the account the provider
names for each key; a provider that cannot name it is out of scope, since a billing account written
in the plan binds no key), any other paid credential and a client library that retries on its own;
reserves every billable unit of each call — tokens, per-request fees, images, audio, hosted search,
tool invocations — at a ceiling price, for every attempt, against the study's cap and the call's
stage cap; keeps a balance floor only on an account that is the study's alone — the research key its
only key, no charge from before the study — since a shared account's lagging balance can miss
charges no ledger of the study's holds; there it reads the account's balance, never a key's own
limit, before every admission, takes off everything the study has settled as possibly not shown yet,
and latches the floor, failing closed when a read fails; on a shared account, or where the provider
has no balance, it records the floor as unavailable and the hard caps govern alone; settles each
call before the next at the larger of list and reported cost per attempt, latching on a settlement
above its reservation and closing that ledger; and on restart re-derives every total and invariant
from its ledger. Concurrency is out of scope. The control's disagreement with itself is estimated as
an A/A distribution with its interval, never read off one pair of runs. Three judges from three
vendors, on the same account, give one verdict per normalised answer, reused by every arm that gave
it; a shortcut that judges only where the arms differ covers item-wise additive metrics alone, never
invention; they see provenance-tagged evidence and a source-only reading, and each is reported
alone. Quality, harm and cost are reported beside the bars, because passing a bar is not being
better. A `reproduce.sh`, which checks every frozen file against the freeze itself before the
manifest and runs under the frozen runtime and dependency lock, and a checksum manifest, which lists
every other file and is anchored by its pushed commit, rebuild every number offline, and every gate
is armed by mutation.

**Why.** It generalises a series of model comparisons on one team whose first verdicts did not
survive scrutiny, with every name and identifier taken out.

**Impact.** It is instructions; it installs nothing and runs nothing on its own. A study spends
money only through a guard the skill describes and the user builds, and refuses to start on a
production account.

**Compatibility.** **Minor. No migration.** One skill is added; no existing skill, slot, hard line,
step, package, gate or adapter changes. It does not declare `## Bindings`. It names
`codex-review-loop` as the owner of each study pull request's review round, so it lands after that
skill.

**Who should update.**

- **Anyone who compares models or prompts before changing what production runs:** install it.

  ```bash
  npx skills add crissmoldovan/agent-skills --skill preregistered-model-study
  ```

- **Everyone else:** nothing changes.

## 0.29.0

**What.** A new skill, `coding-teacher`, teaches how a project's technologies and architecture
work, in plain language, to someone who is not a programmer in that stack. It settles who is
learning — their field, how much code they have seen, what they need to be able to do — from what
they have said, or with one question, and draws each comparison from their own work: chosen
because the mechanism matches, and followed by the sentence that says where it stops matching.
Every claim about the project names a file read in that session, and exact facts about a
technology come from its official documentation for the version the project installs. An answer
has one shape — the short answer, the comparison in their terms, how it works, in this project, and
specific next questions, with an optional quick check — and a four-level depth ladder (idea, in
this project, under the hood, hands on) goes one level deeper each time the learner asks. On
request it builds an illustrated lesson page: one plain question per component, an inline SVG
picture per lesson whose motion shows the mechanism, a quick check, a system map that grows lesson
by lesson, the big picture with journeys across the finished map, and every word in a one-line
glossary. It starts from the project's own lessons page where there is one, and otherwise from
`assets/lesson-page.html`, a working page with a made-up sample course to replace.

**Why.** The skill began as one project's own teaching skill, written for the people who run that
project. What made it work — the learner's field as the teaching material, the real files behind
every claim, and the illustrated page — holds for any project and any learner, so it is published
here, generalised, and a project can adapt it instead of keeping a copy of its own.

**Impact.** It explains and changes nothing: no code, setting, deploy or data, and live state only
through read-only means the project names. It never prints a secret, in text or in a picture.
Motion on a lesson page stops for anyone whose system asks for reduced motion, and pauses on a
button for anyone else; sections that reveal as they scroll in are never hidden from a reader whose
script did not run. It declares `## Bindings` — twelve slots (the learner, the language, the
library, the documentation source, live state, the model page, what examples leave out, where a
page goes, where a change goes, and three sibling skills), seven hard lines and eight steps — so a
project binds its own learners and library rather than forking it, as `docs/project-adaptation.md`
describes.

**Compatibility.** **Minor. No migration.** One skill is added; no existing skill, slot, hard line,
step, package, gate or adapter changes. `docs/project-adaptation.md` now names six skills that
declare `## Bindings`. The skill needs nothing installed. A lesson page is one HTML file that loads
its fonts from Google Fonts and no script from anywhere.

**Who should update.**

- **Anyone who explains a project to people outside engineering, or is learning one:** install it.

  ```bash
  # in one project
  npx skills add crissmoldovan/agent-skills --skill coding-teacher
  # for every project on this machine
  npx skills add crissmoldovan/agent-skills --skill coding-teacher --global --yes
  ```

- **A project that keeps its own teaching skill:** adapt this one instead. Bind its learner,
  library and model page, add the project's own steps, and fixes reach the project when it moves
  its pin.
- **Everyone else:** nothing changes.

## 0.28.0

**What.** A new skill, `resume-after-limit`, continues a Claude Code session that a subscription
usage limit stopped, once the quota returns. A tick, run every five minutes by a scheduler the user
installs with the skill's own `scripts/install-scheduler.mjs` (launchd on macOS, a systemd user
timer or one marked crontab line on Linux), reads the end of each recent transcript. A session
whose last entry is a usage limit is parked with the reset time the transcript recorded. Once the
reset passes, the tick resumes it: through its inbox socket when it is still open and idle, with
`claude --bg --resume` in its own directory when it has exited. It is resumed only if the quota came
back within five hours of the limit (`dormancy`, 1 to 24) and the tick is no more than 30 minutes
late (or one interval plus five minutes, if that is longer), so a weekly reset days away, or a
laptop that slept through a reset, never wakes old work. A changed account counts as quota being
back. At most three sessions per account are resumed per tick, oldest limit first; one that hits the
limit again is re-parked once, and its siblings wait for the new reset. It covers every session (`on all`) or only watched ones (`on selected`, `watch`),
reports `status`, and checks every 10 minutes by default (`interval`, 5 to 60).

**Why.** A session stopped by a usage limit waits for a person to type "continue". Claude Code's
own wait covers interactive terminal sessions only, and not after an exit, not past two re-arms,
and not for a reset a day away; sessions in the VS Code extension, background sessions and `-p`
runs stay stopped.

**Impact.** Checking reads files and spends no tokens; only the resumed turn does. The scheduler
ships off: installing it leaves the watcher off and in observe mode, where it logs what it would do
and resumes nothing until the user says `observe off`. Its limits are stated wherever it is
introduced: it cannot answer a permission prompt; a session that bypasses permissions holds its
inbox message, and the VS Code extension drops a held message after five minutes; nothing runs
while the machine sleeps. The usage-endpoint probe, which can see an early reset, is off by
default because the endpoint is undocumented and readily answers 429. What was observed, what is
documented and what is not yet seen is in the skill's `references/evidence.md`.

**Compatibility.** **Minor. No migration.** One skill is added; no existing skill, slot, hard line,
step, package, gate or adapter changes. It needs Node 22+, the `claude` CLI, macOS or Linux, and a
Claude subscription; it does not apply to Codex, Windows, cloud sessions or API-key billing.

**Who should update.**

- **Anyone whose sessions stall at a usage limit:** install it, then run its scheduler installer
  yourself.

  ```bash
  npx skills add crissmoldovan/agent-skills --skill resume-after-limit --global --yes
  node ~/.claude/skills/resume-after-limit/scripts/install-scheduler.mjs --install
  ```

- **Everyone else:** nothing changes until you ask for it.

## 0.27.1

**What.** Two fields of a skill's `metadata` now have one meaning each, written down in
CONTRIBUTING's new "What every skill carries". `lifecycle` is the skill's own maturity, so
`handoff-prompt`, `isolated-change-validation`, `onboard-project` and `mine-session-transcripts`,
which named the stage of the work they serve (`handoff`, `delivery`, `setup`, `investigation`),
now say `release`, as the other twenty-four do. `version` is the skill's own and moves whenever
the skill's files change: a patch for wording, documentation, metadata or the description, a
minor version for new behaviour. The seven skills 0.27.0 changed without moving it now move it:
`release-notes` to 1.1.0 for its new versioning of a product with no API, and `blast-area`,
`investigate-codebase`, `land-complex-change`, `new-ux-discovery`, `visualise-blast-area` and
`model-routing` to 1.0.1 for their documentation. The descriptions of `publish-agent-skill`,
`request-blocks-review` and `github-webhooks` now say when to use each and what it is not for, in
the skill and word for word in the README. `mine-session-transcripts` describes the failures it
exists for without the counts it quoted from the history it was built on. And the 0.18.0 entry in
`CHANGELOG.md` links the evaluation page by a path that resolves from the repository root.

**Why.** Twenty-four skills used `lifecycle` for maturity and four for a work stage, and nothing
said which was meant. A version that does not move when a skill changes cannot tell a reader that
it did. A description is what a runtime matches, and three of them said what the skill does and
nothing about when to use it. A count from a history no reader can see is not one they can check.

**Impact.** No step, hard line, slot or default changes meaning. A runtime that matches
descriptions can now find `publish-agent-skill`, `request-blocks-review` and `github-webhooks` from
the words their descriptions list, without being given their names. Catalogue tests now hold every
skill's `lifecycle` to `release`, a changed skill to a moved version (where the checkout has the
release tags), the three descriptions to a trigger and a boundary, CONTRIBUTING to the standard,
and every relative link in `CHANGELOG.md` to a file that exists.

**Compatibility.** **Patch. No migration.** No skill was added, removed or renamed, no declared id
changed, and no package, gate, adapter or workflow changed. A tool that reads `lifecycle` from a
skill's metadata sees `release` where four skills said a work stage. Skill metadata versions:
`release-notes` 1.0.0 to 1.1.0; `onboard-project` 1.1.0 to 1.1.1; `publish-agent-skill` 1.0.1 to
1.0.2; `blast-area`, `github-webhooks`, `handoff-prompt`, `investigate-codebase`,
`isolated-change-validation`, `land-complex-change`, `mine-session-transcripts`, `model-routing`,
`new-ux-discovery`, `request-blocks-review` and `visualise-blast-area` 1.0.0 to 1.0.1.

**Who should update.**

- **Anyone with the pack installed:** update in each scope where it is installed, then restart or
  reload agents whose loaders cache installed files.

  ```bash
  npx skills update --project --yes   # from the project
  npx skills update --global --yes
  ```

- **Projects that adapt `release-notes` or `mine-session-transcripts`:** their folders changed
  (metadata, and wording in the second), and no id did, so moving a pin to `v0.27.1` is the review
  `skills/update-agent-skills/references/adapting.md` describes under "Moving a pin". The other
  skills a project can adapt are unchanged. `skills update` never moves a pin.
- **Contributors:** read "What every skill carries" in `CONTRIBUTING.md` before adding or changing
  a skill; a change to a skill's files moves its metadata version in the same release.

## 0.27.0

**What.** A project can now adapt a skill from this pack instead of copying it. A skill declares
binding slots, hard lines and steps under ids that never move; the project writes an overlay
against those ids; and `update-agent-skills` composes the project's copy from a pinned release and
checks it offline. Five skills declare ids in this release: `release-notes`, `request-answers`,
`report-progress` and `resolve-problem-report`, which gain new guidance as well, and
`mine-session-transcripts`, which is new and takes the catalogue from twenty-nine skills to thirty.
`onboard-project` routes a session to an adapted copy; the run-record convention six skills share
is corrected; the verifier and the composer refuse a code block they could read two ways;
`verify-skills` reads every file the repository would publish; and every skill is documented in the
shape the catalogue shares. No package, gate or adapter changed, and the hook `onboard-project`
installs is written as before.

**1. Adapting a skill without forking it: the contract**

**What.** `docs/project-adaptation.md` is the contract for adapting a pack skill to one project. A
skill declares its binding slots in a `## Bindings` table, each with a kind (`value`, or `skill` for
every handoff to a sibling skill) and a default, of which "ask once" is one. It names its hard lines
`H1`, `H2` … and its steps `S1`, `S2` …, and the ids are names rather than positions. A project's
overlay binds slots, adds to steps by id and lists its own traps. A binding replaces a default and
nothing else, an addition extends a step, and a hard line is never relaxed; the one override,
`replaces:`, is explicit, says where its decision is recorded, and is refused on a hard line. The
page also says what an adapted copy carries (the pack's MIT licence among it), how a project adapts
a reference file of a skill rather than its `SKILL.md`, and how the copy pins its source: a tag or a
full commit sha, the skill folder's git tree, and the sha256 of every file. `scripts/verify-skills.mjs`
now checks every file under `skills/` that declares `## Bindings`, a reference file as much as
`SKILL.md`: well-formed ids, unique across the skill, one letter for all of a skill's slots, a known
kind and a default for every slot, and a `skill` slot that defaults to a skill this catalogue ships.
`docs/releases.md` gains a Tags section.

**Why.** Until now the only way to give a skill a project's values, its own handoffs and the steps
it had learned was to copy the skill and edit the copy, which then stopped receiving fixes. And a
pin is only as good as the tag it names, while the tag policy had never been written down.

**Impact.** The ids are a contract, versioned like any other. Renaming or removing an id, changing a
slot's kind, making a slot required, changing what an id means, or relaxing a hard line is major for
that skill; a new optional slot, step or hard line, a stricter hard line, or a changed default is
minor; wording that keeps every meaning is a patch. The number that moves is the catalogue's, and a
per-skill tag's as well where the skill has one; below 1.0.0 a major change moves the middle number
and its release note calls it breaking. A published tag is never moved or deleted; the one exception
is a tag that carries personal or client data, which may be withdrawn, and the replacement release
then names the withdrawn tag so a pinned project knows to move. `publish-agent-skill` lists
renaming or removing an id among its pitfalls, and its metadata version moves from 1.0.0 to 1.0.1
for that line. No skill declared `## Bindings` before this release, so no skill that passed before
fails these checks.

**2. `update-agent-skills` composes a project's adapted copy, checks it offline, and lists adapted pins**

**What.** `skills/update-agent-skills/scripts/adapt.mjs` builds the copy from two inputs: the pack
skill at a pinned tag or full commit sha, and the project's adapter folder (`adapter.json`, an
overlay of bindings, additions and traps, and any project files). It writes a generated folder the
project commits and never edits by hand.

- **`compose`** reads the pin with git plumbing only, never a checkout, prints what it would add,
  change or remove and every addition to a hard line for review, and writes nothing without
  `--write`. It refuses a branch, an abbreviated sha, a tag that now names another commit, an id no
  carried file declares, an unbound required slot, `replaces:` on a hard line, an addition to one
  in the words of an exception, a handoff to a skill the project also adapts that is not bound to
  the adapted copy, a link that does not resolve, an `adapter.json` or overlay that is a symbolic
  link, a folder that a symbolic link takes outside the repository, and a copy edited by hand.
- **`check`** is offline, with no git and no network. It holds each copy to its lock, every file's
  sha256 and mode, to a fresh compose of its recorded inputs and to the rules above, so a project
  runs it from its own tests.
- **`outdated`** reads tags and says, per copy, whether a newer release changes the skill, raises an
  alarm when a pinned tag moved or was deleted, and with `--verify` compares every carried file with
  the upstream bytes.

A copy pre-approves no tool unless `adapter.json` lists it in `allowedTools`, and then exactly
those. A source that keeps a skill elsewhere than `skills/<skill>`, such as
`skills/<category>/skills/<skill>`, names its folder in the optional `base.path`, written from the
source's root with no `..`; the tree, `outdated` and `--verify` read that folder, and the lock
records it. `check-pack-freshness.mjs --repo <project>` lists a project's adapted pins against the
latest release, beside the global installs.

**Why.** The contract needs a tool that follows it. One invocation of the copy has to bring the
skill's whole text with the project's values, rather than depend on a second skill being found by
its description or winning a precedence contest with a personal copy of the generic one. A
pre-approval granted by a shared skill would apply in every project that adapts it. And a source
that sorts its skills into category folders has no `skills/<skill>` to pin.

**Impact.** Nothing installed changes behaviour: the freshness check without `--repo` behaves as
before, `skills update` never moves an adapted copy, and an armed auto-update hook never touches
one. The skill's description gains the symptom "adapt a pack skill to this project", its
`compatibility` names Node.js 22 and git for the composer, and its metadata version moves from 1.0.0
to 1.1.0. The composer never runs a composer it fetched, so a project that moves its pin composes
once from a clone of the pack at the new tag, which vendors that release's composer.

**3. `onboard-project` counts an adapted copy as the skill it adapts, and routes to the copy**

**What.** `onboard-project` 1.1.0 reads each adapted copy's `adapted.lock.json` in the repository's
own skill folders and records it in the profile's new `adapted` map. A skill with a copy is present:
the plan gives it a `=` row naming the copy and no install command, its routing line names the copy
(both copies, when two adapt one skill), and the session-start check counts a copy on disk as its
skill and says one line when a copy was added, removed or re-pinned since the profile was written.
A lock it cannot read, a folder that is not a skill name, a folder with no `SKILL.md` a session
could load, and a second folder of one name whose lock says something else stand in for nothing and
are named in the plan. A copy of a skill the catalogue does not carry is recorded and not routed; a
skill listed only for its copy leaves the profile and the routing with its last copy; and composing
a copy of a declined skill lifts the decline.

**Why.** A repository that had adapted a skill was treated as if it had not. The plan offered to
install the generic skill, the armed check reported it missing at every session start whenever its
fit was a strong match, and the routing file sent every session to the generic skill, which carries
none of the project's values.

**Impact.** A routing file written by 1.0.1 renders byte for byte the same under 1.1.0 until the
repository holds a copy, so nothing reads as drift on upgrade. A profile written by 1.0.1 has no
`adapted` map: in a repository that already holds copies, the armed check names them at every
session start until a refresh records them and routes to them. Refresh in the change that composes,
removes or re-pins a copy. The hook installer writes the same hook; only its comment and the words
it prints after arming change, to name the check's fourth reason to speak.

**4. New skill: `mine-session-transcripts`**

**What.** It finds what a person told an agent from the harness's own session transcripts, without
printing them. It locates a repository's transcripts, its worktrees' and subagents' included, and
confirms each by the paths its records carry, because the directory name the harness derives from a
path is lossy. It counts a person's messages of three kinds (typed at the prompt, queued while a
turn was running, and a slash command's arguments), counts every other record by its kind, screens
the harness's own elements out of a person's turn, and deduplicates nothing by text. It finds a
message by a fixed phrase and reports its file, line, time and session, never its words; says
whether a message sent while the agent was busy ever reached the session; shows one message only
after a scan for secrets; and checks whether each message is written down in the repository, both
sides normalised by one function, with a control sentence that must be found before any count is
shown. A path with no history is reported as unknown, never as zero. `scripts/transcripts.mjs` needs
nothing beyond Node, and `references/record-shapes.md` tags every record shape it relies on as
observed, documented or not observed, with the harness versions it was read from.

**Why.** What a person says to an agent is often the only record of a decision, and the transcript
is the worst place to read it from. A message typed while the agent is busy is stored as a
queued-command attachment, never as a user turn, so a search for user turns misses every one of
them. Printing a transcript to search it carries every secret and pasted address on those lines
into the conversation. And a check of what is written down that compares messages stripped of
punctuation with files that kept it reports messages as undocumented that are written down.

**Impact.** New; nothing installed changes. It declares eleven slots, `B1` to `B11`, five hard
lines, `H1` to `H5`, and seven steps, `S1` to `S7`, and hands work to `decision-journal`,
`investigate-codebase` and `delphi-ground`. Its fit is `requestOnly`, so `onboard-project` never
recommends it unasked. Its metadata version is 1.0.0.

**5. `release-notes` versions a product that has no API, and treats a bump judge as advice**

**What.** A new reference, `references/versioning-a-product.md`, judges a release of a product that
has readers rather than callers (an app, a site, a dashboard, a report): removed, reversed or
redefined is major, a new capability minor, a correction a patch, and a removal is a patch only when
the record says what went was false, broken or never seen. The level is read from a ledger written
first, one was-and-now entry per change a reader can reach. It covers pre-release numbers, a
renumbering restart, and why back-testing a version judge on the releases its rules came from proves
little. A tool that proposes the level is advice: read the words it quotes, then correct the
analysis or overrule the tool on the record, and never reword a change until it agrees. A project
can name the person who rules the number; when they depart from the impact analysis they are shown
what it found, and if they keep their number it is theirs and the note records both readings and
the ruling. When they cannot be shown it before the release, the release waits for their answer.
The skill declares slots `B1` to `B8`, hard lines `H1` to `H4` and steps `S1` to `S7`.

**Why.** The skill judged a release by its API (an export removed, an argument made required, a
return shape changed), so for a product with readers the checklist had nothing to say about most of
what a release changes.

**Impact.** A project that names nobody keeps the rule as it was: the impact analysis sets the
number. Every slot's default is what the skill already did. A version or a judgement computed from
the working tree counts every uncommitted change, so `git status` is read first, and the Migration
question now names a reader's steps too. The `release-notes` gate is unchanged.

**6. `request-answers` shows the screen each question is about, and gives the reader the answered rows**

**What.** A question about something a reader sees (a sentence, a tile, a row, a control) carries
two images at every depth: an overview with the thing boxed, and a close-up with the same box and a
label naming the question. `references/pointing-at-the-screen.md` says how they are taken: the build
pinned to the commit the reader saw and rendered on the machine, any data service it reads running
there too and seeded locally, every other host blocked; never a live site, a hosted data service or a signed-in
session; the box drawn in the page before capture and no image changed afterwards; a target that is
not found fails its shot. Every brief gains a fourth part, "Already settled", listing the closed rows
that concern the reader; a question keeps its number in every later brief, and a closed number is
never reused. The hunt-down pass gains three rules: a judgement a standing ruling settles is
"decided here"; otherwise the run's decision is a proposal and stays off the brief until it is
ruled; and every claim that takes a question off passes an independent refuter first. The run
prepares an ask to a person and never sends it on its own word. The skill declares slots `B1` to
`B8`, hard lines `H1` to `H5` and steps `S1` to `S7`.

**Why.** A question about a screen put in words alone names a different sentence for every reader,
and the answer comes back about the wrong one. And the ledger kept answered questions for the asker
only, so a reader could be asked again what they had already answered.

**Impact.** Brief and normal depth, which were transcript-only, now attach shots where a question is
about a screen. Where no renderer is available, each question says in words where to look and no
files are attached, as before. Nothing a brief carried is dropped. The skill's metadata version
moves from 1.0.0 to 1.1.0.

**7. `report-progress` gives a percentage with its basis and an ETA as a clock time, and keeps timed updates coming**

**What.** A report can open with an optional head line: a percentage counted from a named register
in one unit, with work blocked on a person in the denominator and never in the numerator, and the
ceiling without them; and an ETA in agent-hours, then wall-clock, then a clock time in each reader's
zone pasted from a command, labelled as an estimate with its basis. With no agent running, the ETA is
agent-hours alone, and a clock time that leaves part of the work out says what it covers. A new
reference, `references/percentage-eta-cadence.md`, has the arithmetic, the clock commands, and what
keeps updates on a cadence coming: a tick strictly inside the harness's cap on background time,
re-armed before each update, a standing order written where a context compaction cannot take it,
and a last update that says the updates stop. When the interval is as long as the cap or longer,
step `S1` chains wake-ups, each armed for the time left until the update or strictly inside the cap,
whichever is shorter; a wake-up before the update is due re-arms the next one and writes nothing,
and the one that reaches the update's time writes it. Two new hard lines: a figure nobody measured
is reported as not measured, never as 0; and an ETA is labelled as an estimate with its basis. The
skill declares slots `B1` to `B9`, hard lines `H1` to `H8` and steps `S1` to `S11`.

**Why.** A reader waiting on long work asks how far along it is and when it will finish, and often
asks to be told at an interval. Improvised, both numbers fail the same few ways: a percentage with no
basis or in two units, a denominator that grows silently so that found work reads as a stall, an ETA
whose headline covers part of the work, a zone label typed from memory, and timed updates that stop
without anyone noticing.

**Impact.** Nothing a report owed is dropped: the three sections are still owed, a report nobody
asked for a percentage or an ETA carries no head line, and the running section still comes from
lifecycle evidence alone. The description gains triggers for a percentage, an ETA or updates at a set
interval. The `report-progress` gate is unchanged: it reads the three section labels, and the head
line is not one of them. The skill's metadata version moves from 1.0.0 to 1.1.0.

**8. `resolve-problem-report` answers severity, priority and effort as three questions, and does not call a released fix verified**

**What.** A new reference, `references/assessing-a-report.md`, answers severity, priority and effort
at G0 as three separate questions, each with its owner: severity by whoever holds the evidence;
priority by the person who rules it, the agent's answer recorded as proposed until they do; effort by
whoever will do the work, verification included. It gives a default scale for each, says when to
assess again (keeping the old answer beside the new one), dates the report from its source, and
follows a fix from landed to released to verified: before a release is recorded it checks the fix is
in it, and it closes a fix as fixed only once it is verified where its reader meets it. Three hard
lines come with it: three questions, and no answer sets another; a released fix is not a verified
one; nothing is dated or judged from memory. The reference declares slots `B1` to `B9`, hard lines
`H1` to `H3` and steps `S1` to `S6`, the skill's first ids.

**Why.** Unasked, the three get answered as one sense of urgency, each borrowing from the others: a
quick fix reads as minor, and a defect that is someone else's to fix reads as less severe.
Verification never said where, so a released fix could be called fixed before anyone had looked
where its reader meets it, and a report's date was whatever date came to hand.

**Impact.** A fix that has landed but is not released now waits in that state instead of closing at
G5, even when the run is told to close it sooner. A run that answered none of the three questions,
or closed a released fix unchecked, fails two checklist items it passed before; nothing that
consumes the skill's output breaks. `SKILL.md` gains no lines; it points to the reference. The
skill's metadata version moves from 1.0.0 to 1.1.0.

**9. The run-record convention names the link to itself as words and a path**

**What.** `references/documenting-the-run.md`, which `investigate-codebase`, `blast-area`,
`visualise-blast-area`, `land-complex-change`, `resolve-problem-report` and `new-ux-discovery` each
carry byte for byte, showed the sentence a `SKILL.md` points to it with as a fenced example, link
included. The fence now holds the sentence's words, and the line above it names, as code, the words
that link and the path. The verifier now resolves every relative link in every Markdown file a skill
carries, from that file's own folder, fenced code and link definitions included; these six copies
were the only files that failed.

**Why.** The path was written from the skill's root, but a link resolves from the file that holds
it, so from `references/` it named nothing, and the composer refuses a copy with a link that does not
resolve. No copy of those six skills could be made.

**Impact.** A patch for those six skills: no `SKILL.md` changed, and the wording keeps its meaning.
For five of them (`blast-area`, `investigate-codebase`, `land-complex-change`, `new-ux-discovery`
and `visualise-blast-area`) it is the only change in this release.

**10. The verifier and the composer refuse a code block they could read two ways**

**What.** In a file that declares `## Bindings`, `verify-skills` now refuses a code block that meets
a line indented less than it before it closes, or that never closes, naming the file, the line and
the line the block opened on ("line 12 is less indented than the code block opened on line 10;
indent it or close the block", "the code block opened on line 10 never closes; close it"). The
composer reads what a skill declares exactly as the verifier does, through fences and ids, and
refuses such a carried file at its check 4 with the same words. The verifier also refuses a Bindings
table whose delimiter row has another number of cells than its header, a row with a pipe after two
or more backslashes, an id written with a separator or in lower case (`S-1`, `H_1`, `s4`), and a
placeholder default written in code, emphasis or strikethrough marks, or escaped.

**Why.** Whether a line indented less than a fence ends the block depends on a list around the
fence, which neither tool reads. Outside a list CommonMark keeps the line inside the block, so a
fence indented two spaces that held an unindented `- **S1. example**` was code on GitHub, while both
tools read the line as text and reported `S1` declared twice; and a fence that never closes is code
to the end of the file. The table and id rules close the other places where a renderer and the tools
read a file differently, or where a malformed id passed as prose.

**Impact.** A file that declares no `## Bindings` is not read for ids and is left alone, and a
layout that reads the same with or without a list is read as before. Every skill in the catalogue
passes, so no adapted copy of one is refused for this.

**11. `verify-skills` reads every file the repository would publish, and contributors get a private-denylist scan**

**What.** `scripts/verify-skills.mjs` looked for likely secrets and home-directory paths only in
files with one of ten extensions, and not at all in `packages/agent-lifecycle`. It now reads every
file the repository would publish, whatever its name: every tracked file, and every untracked file
git does not ignore outside generated output. Where the index or HEAD holds another copy of a
tracked file than the working tree, that copy is read too, since a commit publishes the index and a
push publishes HEAD. Binary files are searched as bytes and named for a person to look at.
`scripts/scan-denylist.mjs` checks what a branch adds (every added line, fixtures included, every
changed file's name, every commit message and the branch name) against a list of terms each
contributor keeps outside every repository. It names each hit by where it is and by its line in the
list, never by the term, and exits 2 instead of passing when the list is missing, empty, or inside
the repository or any of its worktrees. `CONTRIBUTING.md` asks for it before every push, and
`docs/public-content-policy.md` names it beside the validator.

**Why.** A `.toml` fixture, a `.sh` helper, a `.jsonl` capture or an extensionless config was never
read, and this repository's own `Cargo.toml` fixture was one of them. And most of what leaks from
real work has no shape a public validator can hold: a client's name, a person's handle, an internal
host, an account id.

**Impact.** Contributor tooling only. Nothing installed changes, and neither script ships in a
skill.

**12. Every skill is documented in the shape the catalogue shares**

**What.** `release-notes` publishes two asks in its Usage Examples, its two specimen notes sit under
`## What it looks like`, and it and `report-progress` link their new references under
`## Deeper reading`. `request-answers`' description says the run writes the brief, and that the
brief reaches a person only when a person sends it or approves its exact text; the skill gains a
When to Use section and an example of a question about a screen. `mine-session-transcripts` links
the project-adaptation guide by its URL, which an installed copy can open, and `model-routing`'s
Hermes reference names its command line. In the README, the install section points to each skill's
own entry, the update section covers adapted copies, the hooks section names the two hooks it left
out, the browser line says how to build the site, and the asks of `mine-session-transcripts` and
`handoff-prompt` are their own Usage Examples, word for word. `CONTRIBUTING.md` says what every
shipped skill owns, `docs/releases.md`' Published catalog describes every skill, and
`docs/project-adaptation.md` names the five skills a project can adapt.

**Why.** The site and the README show what a skill publishes, so a skill whose examples were
specimens showed no ask, and a README ask that rewords its skill differs from the one the site shows.
A description is what a runtime matches, and one said the run sends what its own rules say it never
sends alone. And a repository path names nothing in a copy installed into a project.

**Impact.** Documentation only. No step, hard line, slot or default changes meaning.

**Compatibility.** **Additive. No migration.** No skill was removed or renamed, no declared id
existed before this release, no hard line was relaxed, and no package, gate or adapter changed. One
CI workflow changed: the Workspace Governance release consumer passes the runner's `npm` and `tar`
to its verifier. Four things behave differently once updated, each described above:
`onboard-project`'s armed check, in a repository that already holds adapted copies, names them until
a refresh; `resolve-problem-report` holds a released fix open until it is verified where its reader
meets it; `request-answers` attaches screenshots at brief and normal depth where a renderer is
available; and `request-answers` prepares an ask to a person and never sends it on its own word.
Skill metadata versions: `mine-session-transcripts` 1.0.0, new; `onboard-project` 1.0.1 to 1.1.0;
`report-progress`, `request-answers`, `resolve-problem-report` and `update-agent-skills` 1.0.0 to
1.1.0; `publish-agent-skill` 1.0.0 to 1.0.1.

**Who should update.**

- **Anyone who wants the new skill:**

  ```bash
  npx skills add crissmoldovan/agent-skills --skill mine-session-transcripts
  ```

  Add `--global` for a global install.
- **Anyone with the pack installed:** update in each scope where it is installed, then restart or
  reload agents whose loaders cache installed files.

  ```bash
  npx skills update --project --yes   # from the project
  npx skills update --global --yes
  ```

- **Projects that adapt a pack skill, or want to:** follow
  `skills/update-agent-skills/references/adapting.md`. A project whose copies were composed from a
  commit before this release moves each pin to `v0.27.0` as "Moving a pin" says (`base.ref`, and
  `base.commit` and `base.tree` if recorded), and composes once from a clone of the pack at `v0.27.0`
  so that its vendored composer is this release's. `skills update` never moves a pin.
- **Repositories onboarded with `onboard-project` that hold adapted copies:** run its refresh once
  after updating, so the profile records the copies and the routing names them.
- **Contributors:** run `node scripts/scan-denylist.mjs --denylist <your file> --base origin/main`
  before every push.

## 0.26.0

**What.** Workspace Governance 0.3.0 adds a local stdio MCP server, portable logical
catalog transfer, and consent-based installation in both directions: start with the
skill and install the CLI, or start with the CLI and install the matching skill. The
catalog version is 0.26.0; the independent runtime and skill versions are 0.3.0.

**Why.** Repository identity and policies should survive a change of computer without
copying local paths or execution authority. Terminal users and MCP clients use the
same engine, and either discovery route has a verified path to the other component.

**Impact.** This is an opt-in runtime and catalog update. Existing installations are
not changed automatically, and installation/removal does not migrate governed
repositories, catalogs, policies, local state or agent profiles. MCP starts read-only;
plans and effects need separate server capabilities, exact action binding and the
host's distinct human-permission policy. Generated registration adds no effect or
auto-approval setting and does not claim a connection. Portable exports omit local
paths, credentials, journals and trust grants; imported executable/reference
dependencies require destination-local rebinding and trust.

`doctor` now checks standalone CLI readiness by default; use `doctor --integration`
for matching-skill checks. Runtime and skill have independent verified install,
update, rollback and removal lifecycles, preserving unrelated components and governed
data. Distribution is a versioned GitHub Release bundle, not npm registry publication.
It requires Node.js 24+, npm and POSIX tar; governed Git operations also require Git.
Linux and macOS are supported, WSL follows Linux requirements, and native Windows is
outside this POSIX contract. No HTTP service, cloud sync or automatic migration ships.

**Who should update.** Users who want local MCP, portable logical configuration or
either onboarding direction. In the intended project directory, install the exact
skill tag with:

```sh
npx --yes skills@1.7.0 add 'https://github.com/crissmoldovan/agent-skills#workspace-governance-v0.3.0' --skill workspace-governance --agent hermes-agent --yes
```

Add `--global` only for global scope and select a supported agent explicitly. This
installs the skill, not the runtime. Remove only that project skill with:

```sh
npx --yes skills@1.7.0 remove workspace-governance --agent hermes-agent --yes
```

Disconnect MCP clients before previewing and explicitly confirming runtime removal
through the carried helper. Configuration, catalogs and local state remain.

## 0.25.0

**What.** `blocks` stops calling a review clean when no review ran, and gains a terminal state
for that case, `failed`. `request-blocks-review` and `docs/blocks.md` say what `failed` means:
the loop stops, and it is never a pass.

**Why.** `blocks-review-cli.mjs status` printed "Acceptable: clean verdict … CI success" for
four pull requests on crissmoldovan/agent-communications that nobody had reviewed. Blocks was
logged out: it posted "Claude Code: Authentication failed … Not logged in" and concluded its
`Blocks PR Review` check `success`. Across all 96 Blocks check runs on that repository, 38 are
failure notices — 33 rate limits, 5 authentication failures — every one concluded `success`,
and every one read as clean. Three of those pull requests merged on it. Separately, a
re-requested review on an unchanged head reused the previous day's green check, so a fresh
request read as clean before Blocks had replied.

**How it behaves.**

- A Blocks check is clean only when it concluded `success` or `neutral` **and** its own summary
  says it found nothing. A green check that says nothing is not clean, and `skipped` no longer
  counts as a review.
- Only a check inside this request's window counts, and an acknowledgement newer than that
  check keeps the review open.
- **New state `failed`.** Blocks's own failure notice, in a comment or a check summary, matched
  by the notice's format rather than its words. A wait stops on it at once instead of running
  out its timeout, and acceptance refuses with "Blocks did not review this request: <reason>".
- CI reads `pending` while any repository check is still running, the Blocks check is found by
  its app rather than by a name containing "blocks", and check runs are read on every page.

**Compatibility.** A caller that switches on `status`'s state sees one new value, `failed`,
where it used to see `clean` (or, for a wait, a timeout). Treat it like `pr_closed`: terminal,
and never acceptable. Nothing else in the output changed shape.

**Who should update.** Anyone using `blocks` or `request-blocks-review` to decide whether a pull
request may merge. Run `npx skills update blocks request-blocks-review` in each scope where they
are installed (add `--global` for a global install).

## 0.24.1

**What.** Three skills separate their worked specimens from their asks:
`handoff-prompt`, `report-progress` and `work-in-external-repo`. Each gains a
`## What it looks like` section holding the specimens, and `## Usage Examples` is left
holding only things a reader can use. In `work-in-external-repo` the end-to-end git
sequence also changes fence from `text` to `bash`, which is what it always was. No
guidance changed and no wording inside any example changed. The other twenty-six skills
are untouched.

**Why.** `## Usage Examples` answers one question: how to use the skill. These three had
been answering two under that heading, because each ends with worked specimens — a good
report and a bad one, a good handoff and the version that usually arrives, a command
sequence and the result it should produce. A specimen of output is not a way to use the
skill, and the heading did not distinguish them.

It showed up downstream. A consumer reading every `text` block under the heading as a
prompt published `handoff-prompt`'s deliberate anti-example — the one the skill annotates
"it cannot be sent at all" — as something to say to make the skill fire. A reader copying
it pasted the exact text the skill exists to prevent. The same consumer published
`work-in-external-repo`'s git sequence as a prompt, because a shell script fenced as
`text` is indistinguishable from prose meant for an agent. Both consumers were reading
the structure correctly; the structure was wrong.

**How it behaves.** `## Usage Examples` now holds prompts and, where there are any,
runnable commands: three asks in `handoff-prompt`, three in `report-progress`, and four
plus the shell sequence in `work-in-external-repo`. The specimens keep their own
subheadings verbatim under `## What it looks like`, which opens with one line saying what
they are. `agent-lifecycle` and `model-routing`, which deliberately give every ask its own
`###` subheading, are unchanged — that shape was never ambiguous.

`test/work-in-external-repo.test.mjs` now asserts the asks and the shell sequence
separately, and fails with "expected a runnable shell sequence, found 0" if the fence is
ever mislabelled `text` again.

**Who should update.** Anyone who parses `## Usage Examples` to extract prompts, and
anyone republishing the pack's examples: the section now yields prompts and commands, and
the specimens are somewhere they cannot be mistaken for either. No action for a reader or
an agent loading these skills — the guidance, the procedures and the verification
checklists are byte-identical.

## 0.24.0

**What.** One new skill, `handoff-prompt` (skill version 1.0.0): how to write work that is
going to another session, agent or person as one block they can copy without editing.
Nothing else in the pack changed: no gate, installer, adapter or other skill.

**Why.** Work moves between contexts constantly and it moves as prose written for whoever
was in the room. Two failures do most of the damage. The first is reference instead of
restatement — "apply the fix we discussed to that component" — where every noun resolves
only in a conversation the receiver cannot see. The second is the unpasteable deliverable,
where the handoff arrives interleaved with commentary to the sender, so there is no
contiguous region to select and the sender edits by hand; edits are where scope quietly
changes. The request that prompted it was narrower — *stop making me ask for a code block*
— but the block is the smallest part of the problem.

**How it behaves.** The block is the deliverable: everything the receiver needs is inside
one fence, everything the sender needs in order to decide whether to send it stays above.
Context is restated rather than referenced, each claim carries where it came from and each
judgement is labelled as one, scope comes with at least one non-goal, and machine-local
paths, session identifiers and anything secret are stripped, because a handoff is a paste
into a destination the sender does not control. The fence is chosen longer than the longest
backtick run inside it, which is the defect that silently truncates a handoff about code.
`references/handoff-contract.md` carries the block's anatomy, the fence rules in full, and
variants for a feature request, an agent brief and a session handover.

It sits beside two neighbours rather than inside them: `request-answers` is for a question
you need answered back, this is for work you are handing away; and `work-in-external-repo`
writes into another repository, where this only produces the ask.

## 0.23.0

**What.** One new skill, `request-answers` (skill version 1.0.0): how to ask when work
needs something only another person or agent can give. It drops every question that can be
answered from the system under discussion, then sends one brief whose answer sheet can be
replied to in a single block, at `brief`, `normal` or `deep` depth. Nothing else in the pack
changed: no gate, installer, adapter or other skill.

**Why.** The catalog had no skill for the ask itself. `decision-journal` records why a
decision was made, `report-progress` says where work stands, and `delphi-ground` builds the
facts before anyone reasons — but nothing covered the request that unblocks work, which is
where days are lost. On the run it was written from, twelve queued questions across four
owners became three once each was tested against the data, and the one blocked stakeholder
received sixteen decisions as a single answer sheet.

**How it behaves.** The iron rule is never to ask what you can answer yourself, and the
ledger records those self-answers with their evidence so the question is not re-asked.
Depth is chosen from what the recipient needs, and the answer sheet is answerable on its own
at every depth. An agent recipient gets the same sheet plus a one-line reply contract and is
asked to name the file or command behind its answer.

## 0.22.1

**What.** A patch to `onboard-project` (skill version 1.0.1) that fixes the thirteen distinct defects
an adversarial review of 0.22.0 confirmed — nineteen findings that each survived three independent
attempts at refutation, several describing the same defect, and one of them found independently by
running the scan on a real repository — plus three smaller gaps found while fixing them, and one
correction to the 0.21.1 notes. Nothing else in the pack changed: no gate, installer, adapter or
other skill.

**Why.** 0.22.0 shipped with its session-start check armed on at least one machine, and several of
these defects make that check say something untrue, or make the scan recommend a skill for a
reason that is not the case. In order of how much they mislead:

- **A named file could be reported missing while it sat in the repository.** `exists` and `missing`
  were answered from a case-sensitive list of paths gathered by a bounded walk. On a
  case-insensitive volume — macOS by default — a repository whose context file is `claude.md`
  got the evidence line "CLAUDE.md is not in this repository", and was recommended the skill whose
  whole job is a repository with no context file. A named path is now asked of the filesystem.
- **Anything a bounded scan did not reach read as absent.** Past twenty thousand files, below twelve
  levels, or beyond grep's budget, a signal that found nothing was reported false, printed as
  evidence and hashed into the fingerprint. A bound now makes a signal *unknown*: it neither matches
  nor rules a skill out, and never moves what the check compares. A history count read only in part
  is a lower bound in the same way.
- **The check reported "this repository's evidence has changed" when only the catalogue had.** The
  fingerprint covered every skill in the catalogue, so installing or updating any skill with a
  `fit.json` tripped it. The profile now records, per skill, the signals it was evaluated on and the
  ones that were true, and the check compares only signals both the profile and the installed fit
  define — so neither a new skill nor an edited signal is blamed on the repository.
- **One unrelated file could flip a grep signal.** Grep read the first 400 candidates in walk order;
  a match past that window was missed, so adding a file ahead of it moved the fingerprint. The scan
  now stops at the first match anywhere and names that file as the evidence, which is also more
  useful to read than a count that was never a count over the globs it named.
- **Refresh silently dropped listed skills.** The profile was rebuilt from the current scan alone,
  so a skill whose evidence had gone — or a weak one nobody re-passed — vanished from the profile and
  the routing file with no row and no word. A listed skill is now kept: a `-` row says its evidence
  is gone and how to remove it (`--drop`), a `?` row says its evidence cannot be read on this machine.
- **`land-complex-change` could never match on its migrations signal.** A directory pattern with a
  wildcard, `**/migrations/`, was compared as literal text. Directory patterns are globs now.
- **The routing file's order depended on the machine's locale** (`localeCompare`), so two machines
  rendered one profile two ways and each reported the other's committed file as drift. Code-point
  order.
- **Two repositories could share one local profile.** Claude Code's path encoding makes
  `work/foo-bar` and `work/foo/bar` one name. Local file names now carry a hash of the full path, a
  local profile records its repository, and one naming another — or naming none, as every 0.22.0
  local profile does — is never read.
- **In a git worktree, placement said "no origin remote"**, because the worktree's own gitdir holds
  no config. The shared config is read now, and the exclude line goes to the shared exclude file.
- **A failed `.git/info/exclude` write was silent** and apply exited 0; **a failed write was
  followed by the full install and hook list**, which an agent following printed instructions would
  have run; **the exclude write was not in the change list** the user says yes to; and **the check's
  one-time marker was read by `plan` as a recorded placement**. Each is fixed: a failure stops apply
  with a non-zero exit and prints no commands, the exclude line is a row with its undo, and the
  marker is never read as a profile.

The three smaller gaps: two promises the skill text made and the code did not keep are kept now — a routing file edited by
hand is shown as the lines that would change before it is rewritten, and "don't ask again" has a
command, `apply --decline <names>`. And the scan no longer takes evidence from tool-owned build
output — on the repository that surfaced the case bug, a grep evidence line had named a file under
`.trigger/tmp/build-…/`.

**Correction to 0.21.1.** Its notes said the report-progress refusal "opens by naming the skill". It
does not: the refusal opens with the gate's own line and what is missing, and names the skill
immediately after that, before the shape it describes. The behaviour was as shipped; the sentence
describing it was wrong, and has been corrected in the 0.21.1 entry and its release.

**Impact.** **Patch. No migration is required; one refresh is recommended.**

- **If you onboarded a repository with 0.22.0 and committed the profile**, run the skill's refresh
  once there. A 0.22.0 profile has no per-skill evidence, so until a refresh writes it the check
  makes no evidence comparison — it keeps checking installed skills and the routing file.
- **If you onboarded a repository with 0.22.0 and kept it local**, run the skill there again. A
  0.22.0 local profile is not read: its file name is the one that collided, and it records no
  repository, so nothing can say which repository wrote it. The check will suggest onboarding once.
  The old file, under `~/.agents/project-profiles/`, can be deleted.
- **The session-start hook needs no re-arming.** It runs the installed script by path, so updating
  the skill updates what runs.
- **What reads differently:** grep evidence names the first matching file rather than a count, and a
  grep that had to skip a file for its size reads as unknown when it finds nothing; the
  change list for a local placement in a git repository has a third `~` row for
  `.git/info/exclude`; refresh can show `-` and `?` rows; apply accepts `--drop` and `--decline`;
  a failed apply exits 1 and prints no install or hook command.
- **Blast radius:** anyone who installed `onboard-project` from 0.22.0, and anyone who armed its
  check. Everything else in the pack is byte-identical to 0.22.0.
- **Dependencies and distribution:** none added or changed. `latest` is correct for this version.
- **Tests:** 630 passing, 0 failing — 30 new or rewritten. All but two were written ahead of the fix
  they cover and seen failing first; the build-output skip and the `?` row were written after theirs.
  The patch was reviewed again before release, and that review's five findings are fixed here too.

## 0.22.0

**What.** One new skill, `onboard-project`, and one new rule behind it: every skill in the pack now
carries `references/fit.json`, and `verify-skills` refuses a skill without one. The skill decides
which skills a repository should use, from evidence in the repository and in how it is worked on,
and writes that decision into two places — `skills-profile.json` beside the Skills CLI's own lock
file, and a generated `.claude/rules/skill-routing.md`. It carries three entry points (`onboard`,
`refresh`, `check`), five scripts, two references, and a `SessionStart` hook with its own installer
that is **off until you arm it**. Minor, by this repository's rule that a new skill is a minor:
twenty-six skills become twenty-seven. Nothing else changed: no adapter, gate, installer or package
export was touched.

**Why.** A skill loads when its description happens to match the task, or when somebody types its
name. That is the whole mechanism — there is no supported way to force-load one, and no frontmatter
field that makes one skill require another. It works until the install base grows: on the machine
this was built for, **201 skills were installed**, and the one a project depends on surfaced by
luck.

Enforcement does not fix that, and the pack's own gate proves it. In real sessions the
`report-progress` gate fired, the turn came back carrying the three headings, and the skill was
never loaded — so everything it exists to carry was absent while the gate's string match passed.
(0.21.1 made that refusal name the skill; this is the other half of the same problem.)

So the fix is not a bigger gate. It is a file every session already reads: a rules file with no
`paths` frontmatter loads at the start of every session at the same priority as the project
CLAUDE.md. Two live headless runs against a real model settle that it works — one where the routing
line came back verbatim from a throwaway repository, one where the check's line arrived as
session-start context — and both are recorded in `adapters/HOOK-OUTPUT-NOTES.md`.

What makes the recommendation checkable is the declared fit. A `fit.json` states where a skill
belongs as **repository signals** (a path present or absent, a manifest field by dotted path, a
bounded grep) and **history signals** (agent dispatches, workflow launches, background commands,
release commands, writes outside the repository) — so each one can be tested both ways against a
fixture, which a description never can. Two rules hold history down: it is read by `onboard` and
`refresh` only, never at session start, because those transcripts run to tens of megabytes; and an
absent history is **unknown**, not zero, so a machine that has never opened a repository cannot
drop a skill for evidence that was never going to be there.

Consent is the shape of the whole thing. Every skill, file and hook is a row in one change list,
each carrying the evidence that justified it and the undo that takes it back. Nothing is written
before one explicit yes. The scripts install nothing at all — `apply` writes the files and prints
the install commands in order for you to run — which keeps the network out of a module the
session-start check also loads, and keeps every install where you can see it. A hook is always its
own row, always marked *affects all projects on this machine*, and never armed on a general yes
about setting a project up.

**Impact.** **Additive. No migration, and existing call sites are unchanged.**

- **Nothing already installed changes behaviour.** No adapter, hook, installer, package export or
  command was touched. An installed copy of the pack gains one skill directory, a `references/fit.json`
  in each of the others, and the catalogue text around them.
- **The new hook is off until you arm it,** and arming it is a command you run:
  `node <skill-folder>/scripts/install-check-hook.mjs`. It writes a `SessionStart` hook on the
  `startup` and `resume` matchers, prints **zero bytes** unless a listed skill is missing, the
  repository's evidence has moved or the routing file has drifted, never blocks, reads no session
  history, and fails open. `--remove` takes it back and leaves the rest of your settings file
  exactly as it found it.
- **For skill authors:** `verify-skills` now fails a skill with no `references/fit.json`, one that
  does not parse, one whose `kind` is outside `signals` / `general` / `requestOnly`, one with no
  `useWhen` line, or a `signals` fit with an empty or unreadable signal list. Anyone carrying a
  private skill in this layout adds one small file per skill;
  `skills/onboard-project/references/fit-signals.md` is the grammar.
- **Blast radius:** anyone updating the pack, plus anyone who then runs the skill in a repository.
  `npx skills update --global --yes` (or `--project`) brings it in; nothing is installed on your
  behalf.
- **Dependencies and distribution:** none added, none changed. `latest` is correct for this version.
- **Runtime behaviour:** unchanged everywhere until you run the skill. What it writes — a profile,
  a rules file, and for a repository kept local one line in `.git/info/exclude` — is listed with its
  undo in `skills/onboard-project/references/what-gets-written.md`.

The design and the implementation plan ship with it, under `docs/superpowers/`.

## 0.21.1

**What.** Two fixes in the `report-progress` Stop gate, both in `adapters/claude-code/report-progress-gate.mjs`.
The refusal it returns now names the skill to load before it describes the shape to write. And a
block that could not be shown is no longer left on record as spent: when the record of the block
lands but the marker beside it fails to write, the record is cleared again rather than kept.
No skill text, installer, hook command, settings shape or package export changed, and no hook
needs re-running.

**Why.** The refusal was teaching the wrong half. Measured in live sessions: the gate fired, the
turn came back carrying the three headings, and the `report-progress` skill was never loaded —
because skills load by description match, and a gate's refusal is not one. The shape passed the
string match while everything the skill exists for was absent: numbers the author checked kept
apart from numbers they were told, the user-facing consequence named, corrections said out loud.
The refusal now names the skill to load right after listing what is missing, and describes the
shape the same way as before, so an agent without
it installed still gets the shape from the message itself.

The second fix closes a silence. The gate's ceiling is two writes — a record of the spent block,
and the marker. They were evaluated in one condition, so a run where the record landed and the
marker did not returned without blocking and kept the record: for the rest of that turn the gate
believed it had already spoken, over a block nobody ever saw. It is the same silence the ceiling
exists to bound, arriving through the door marked "failed write". Reported by a review of
0.20.0 at severity 4; both halves now land or neither counts.

**Impact.** **Patch. No migration, no installer step, and no settings change.**

- **An installed gate picks both fixes up the moment the checkout updates** — an installed hook
  points at a checkout, and neither fix is behind a flag. Nothing about when the gate arms, what it
  checks, or what it writes to `settings.json` changed, so there is no re-install and no
  re-arming.
- **What you will notice:** the refusal message is one paragraph longer, and it starts by telling
  the model to load the skill.
- **Blast radius:** anyone running the report-progress gate in `block` or `observe` mode. In
  `observe` mode the refusal text is not printed at all, so only the record fix applies there.
- **Dependencies and distribution:** none added or changed. `latest` is correct for this version.
- **Runtime behaviour:** unchanged except in the failed-write path, where the gate now clears a
  record it previously kept. `test/report-progress-gate.test.mjs` grows from 119 to 121 tests,
  the two new ones covering exactly these paths.

## 0.21.0

**What.** One new skill, `isolated-change-validation`, and nothing else: no adapter, package,
export or flag changed, and the twenty-five skills already in the pack are byte-identical. It is
for work that must stay **outside** the repository until it is accepted — a change proven in a
sandbox, usually by a delegated agent, before anyone decides whether it may land. It owns the
physical lane and the evidence ladder over it: source identity frozen in a SHA-256 manifest before
the first edit, because in a copied lane with no git those hashes *are* the revision identity; two
path sets — allowed existing and allowed new — that acceptance matches exactly rather than as a
subset; one observed RED per behaviour, watched at the implementation file's hash rather than in
the builder's prose; the typecheck, build, focused, full and downstream gates run by the parent
itself; review on independent axes that fail closed on a source-hash mismatch; and a static scan
that is unfinished while any hit is unclassified. Two carried references hold the depth:
`references/evidence-contract.md` for the artifact shapes, and `references/handoff-bundle.md` for
the bundle an unattended run is transferred in. Minor, by this repository's rule that a new skill
is a minor: twenty-five skills become twenty-six.

**Why.** Two failures kept recurring in real isolated runs, and neither is visible in a diff.

The first is that **a builder's report is a claim**. "1042 passing" survives a run that was
stopped and restarted, an implementation written before its test, a file created outside the
budget, and a suite contaminated by a live-provider call that returned 401 — each still produces a
passing line, and nothing in the report distinguishes them. The ladder here exists so the parent
holds evidence for each claim it repeats: totals parsed from the runner's own machine-readable
output rather than quoted from a child, gates labelled with what they do **not** prove (direct
binaries against an attached dependency tree are source verification, not a clean install), and a
frozen-install record whose first half — argv, non-secret environment paths, empty-store and
empty-dependency-tree preconditions, input hashes — is written *before* the command runs, because
afterwards there is no way to tell a real clean install from a reused tree.

The second is that **a handoff document is not a handoff**. The next agent cannot re-run a
paragraph. What transfers is state: every lane preserved and labelled by acceptance state — the
accepted candidate, the work that runs but never earned a verdict, the dirty working checkout
whose uncommitted work has no reflog, the deltas made in other repositories, and the local
workflow changes that made the run work — plus the runnable artifacts, the evidence, the authority
boundaries, a manifest over all of it, and a verifier the next agent runs before trusting any of
it. A backup that preserves the good lane and silently drops the others reads as complete and is
not.

The skill also carries the package-manager lessons that cost the most time: a filtered
lockfile-only install is **not** importer isolation and can reconcile a workspace importer nobody
touched; a scratch `HOME` changes Corepack resolution and can make a lane you called offline reach
the network; and one pnpm version rejects `--state-dir`, which is why the installed CLI's own help
is read before options are added. Raw secret-scan hits are not findings: each is classified as a
credential-shaped fixture, a documentation example, or a real credential — the last of which stops
the run — and zero unclassified is a release condition, not a preference.

Above all it holds one boundary that a green run erodes: **technical acceptance in a sandbox
authorizes nothing.** Transfer into the repository, a commit or push, a publication, a visibility
change, signing, an account or billing change and a live-provider call are separate acts, each
needing its own authorization, and the verdict artifact keeps a field saying so.

**Impact.** **Additive. No migration, and existing call sites are unchanged.**

- **Nothing already installed changes behaviour.** No adapter, hook, installer, package export or
  command was touched. An installed copy of the pack gains one skill directory and the catalogue
  text around it.
- **The gates are unaffected.** The `report-progress` and `release-notes` hooks, their installers
  and their recognised command shapes are byte-identical to 0.20.0; there is no installer to re-run
  for this release.
- **Blast radius:** anyone updating the pack. `npx skills update --global --yes` (or `--project`)
  brings the new skill in; nothing is installed on your behalf.
- **Dependencies and distribution:** none added, none changed. `latest` is correct for this
  version.
- **Runtime behaviour:** unchanged everywhere. The new skill is instructions; it runs when an agent
  loads it and never on its own.
- The skill is loaded by description, like every other: it surfaces on *prove this in a sandbox*,
  *the agent says the tests pass*, *the scratch tree has no git*, *an overnight run someone else
  picks up*, and *keep the accepted candidate somewhere it cannot be lost*. For a change you are
  landing in the repository now, `land-complex-change` is still the skill; this one runs before it,
  in a tree that is not the repository.

Upstreamed from a local skill through issue #54, taking only the reusable workflow lessons: no
project paths, private evidence, machine details or organisation names, which a catalogue test now
asserts.

## 0.20.0

**If a gate installer stopped recognising your hooks, re-run it with no flag.** Claude Code drops the
`describe` key from every hook entry whenever it rewrites `settings.json`, and both gate installers
recognised their hooks by that key. They now recognise them by the command, which the harness keeps
byte for byte. Run either installer again from an up-to-date checkout of this repository, with no
flag, and it keeps your hooks, their mode and, for the report-progress gate, their coverage level:

```sh
node adapters/claude-code/install-report-progress-gate.mjs
node adapters/claude-code/install-release-notes-gate.mjs
```

Each prints `Kept mode block (already installed in this file)`, and the report-progress installer
also `Kept coverage 2 (already installed in this file)`. You no longer need `--adopt` for this, and no
longer need to name `--mode`: a re-run keeps the mode already installed, `off` included. Only `--mode`
and `--coverage` change them, and a new install with no `--mode` still gets `observe`.

**A plain re-run never takes a hook it cannot fully read.** A hook that runs the gate in a shape the
installer never writes, or one where it cannot tell whether the gate runs (a wrapper form it does not
recognise, the gate read on an interpreter's stdin, the gate path inside an option's value or passed
through an expansion it does not resolve), is named and refused, with or without the installer's own
`describe`: an install refuses and `--remove` exits 1. **`--adopt` takes over every other hook 0.19.0
would have taken**, apart from the hooks in the next two paragraphs, and prints which hooks it took,
by event and matcher:

```text
Took over 1 hook this installer could not fully read: Stop (matcher *).
```

The release-notes installer gains `--adopt`; 0.19.0's had none.

**Hooks judged to only mention the gate file, write to it, name a different file, or carry another
tool's `describe` are left alone, with any flag.** That covers `cat '<gate>'`, `wc -l < '<gate>'` and
`true # report-progress-gate.mjs`; `timeout 5 >'<gate>' node x`, which empties the gate;
`report-progress-gate.mjs.bak`, or the gate's name only as a directory; and a `describe` somebody
else wrote. 0.19.0 took the first three under its own `describe` or under `--adopt`. `--remove` names
each hook it leaves, with the reason, and never says no gate was installed while one of them names
the gate file. A hook holding an expansion the installer does not resolve, such as
`G='<gate>.bak'; node "${G%.bak}"`, is never given one of these reasons: it is unclear, so `--adopt`
can take it.

**Known limitation: the installer can read a hook that runs the gate as one that only mentions it.**
Those judgements come from reading the command's shell text, and the reader can misjudge complex,
hand-written shell. For such a hook `--remove` exits 0, says no hook in the file runs the gate as the
installer reads it, and lists the hook as `left alone: only mentions the gate file`. No flag,
`--adopt` included, takes it over, although the shell runs the gate. The families observed, with
`<gate>` standing for the gate's path:

- a here-document whose body runs the gate through `$(…)` or backticks (`cat <<EOF`, then
  `$(node '<gate>')`, then `EOF`);
- the output of a group or compound command piped into a shell or interpreter:
  `{ cat '<gate>'; } | bash`, `(cat '<gate>') | bash`, `if …; then cat '<gate>'; fi | bash`, or a loop;
- ANSI-C quoting, `$'…'`, hiding a later command;
- `$_` carrying a mentioned argument into the next command: `test -f '<gate>' && node "$_"`;
- arithmetic that bash evaluates inside `[[`;
- zsh process substitution: `cat '<gate>' > >(bash)`, `exec > >(bash)`;
- a launcher or a copy written to another file and run: `cp '<gate>' x && node x`, or through `tee`.

**If a hook wraps the gate in shell like this, remove it by hand; do not rely on `--remove`.** Where
0.19.0's `--adopt` removed such a hook by the gate file's name, this version leaves it. The list is kept
in [`adapters/claude-code/README.md`](adapters/claude-code/README.md#known-limits-of-the-reading).

**The report-progress gate blocks at most once per turn, at both coverage levels.** The gate now
records each block it spends, and the installer writes a `UserPromptSubmit` hook, which prints
nothing, that clears the record when the next turn starts. Arming again later in the same turn (another
`Agent` dispatch, a subagent starting, the background register changing) no longer buys a second
block; through 0.19.0 only the harness's `stop_hook_active` prevented one. A turn that event does not
fire for cannot block while an earlier turn's block is still on record. Turns started by a slash
command were not tested.

**Resuming a session no longer costs a false block** at coverage 2. The installer writes a
`SessionStart` hook on matcher `resume`, which prints nothing, and the resumed process's first `Stop`
no longer reads the old process's background tasks as gone. The 0.19.0 note offered no fix, because
every fix then available was a guess; `SessionStart` has since been observed reporting
`source: "resume"` for `--resume` and `--continue` before that first `Stop`
([`adapters/HOOK-OUTPUT-NOTES.md`](adapters/HOOK-OUTPUT-NOTES.md), fourth and fifth addenda of
2026-09-14). On `--fork-session`, a disappearance is still missed when all of the parent's tasks went
away in that same turn.

**The release-notes installer keeps block mode on a re-run.** Through 0.19.0 its `--mode` defaulted to
`observe` on every run. A re-run with no `--mode` now keeps the mode already installed and says so,
and a run that changes the mode says that too (`Set mode observe (was block)`).

**The new hooks reach an existing install only when you re-run the installer.** Updating the checkout
changes the gate file your hooks run, not the hooks. A gate installed by 0.19.0 or earlier has no
`UserPromptSubmit` or `SessionStart` hook, and its commands declare no turn hook, so the updated gate
decides exactly as 0.19.0 did until the installer is re-run: only the harness's `stop_hook_active`
stops a second block after a re-arm, and a resume at coverage 2 still costs one block.

**Other known limits of the reading.** None is one of the four reasons, and each is either what 0.19.0
did or taken only under `--adopt`:

- a gate whose name is not written out literally (a `[r]eport-progress-gate.mjs` glob, a path read
  from a file, a symlink under another name) is not read as naming it, so without the installer's own
  `describe` no flag takes such a hook and `--remove` does not name it;
- a group whose `hooks` is not an array is not read;
- control flow is read by structure: `false && node '<gate>'` reads as running the gate;
- a write through a program's argument (`sed -i`, `dd of=`, `curl -o`) is not a write target, so
  `--adopt` may take such a hook;
- under `--adopt`, a hook the installer did not write and cannot fully read is taken, and named on a
  line of its own;
- the certainty rule covers the whole command, so a plain mention beside an unrelated `${…}` is
  treated as unclear: `--adopt` takes it and `--remove` exits 1 over it;
- `printf -v` captures are handled only as unclear.

**Why.** The 0.19.0 note left three things open, and this version closes them. The release-notes
installer's `--remove` printed "No release-notes gate was installed … Nothing changed." and exited 0
with the hook still in place, and there was no `--adopt` to recover. Neither coverage level could
guarantee one block per turn. A resume at coverage 2 cost one block. Recognising a hook by its command
means reading shell text, and review kept finding hand-written command shapes the reader misjudges.
Those that would have taken a hook that does not run the gate were fixed as they were found, apart from
the ones listed above, because deleting a hook that is not the gate cannot be undone. This version ships
with the known shapes of the other kind named above rather than waiting for a reader that has none.

**Impact.** No flag or command was removed or renamed.

- *Scripts that call `--remove`:* its exit code follows the reading above. It exits 1 while a hook the
  installer reads as running the gate, or possibly running it, is left, and 0 over hooks it judges to
  only mention the gate file, write to it or name a different file. 0.19.0's release-notes installer
  exited 0 with its hook still in place.
- *Hooks that 0.19.0 took with no flag and this version takes only with `--adopt`:* a hook under the
  installer's own `describe` that it cannot fully read, or whose command never names the gate file.
- *Hooks that 0.19.0 took and this version never takes:* mentions, write targets and different files,
  and the misread shapes above.
- *The report-progress gate changed* (`report-progress-gate.mjs`), for the once-per-turn record and the
  resume note; under hooks written by 0.19.0 or earlier it decides as 0.19.0 did. The release-notes
  gate (`release-notes-gate.sh`) is unchanged.
- *Contributors:* three new test files hold the reader and both installers:
  `test/hook-ownership.test.mjs`, `test/hook-ownership-installers.test.mjs` and
  `test/hook-ownership-v0.19.0.test.mjs`. The last runs 0.19.0's installers, taken from git, beside
  this version's; a clone without that commit, such as a shallow CI checkout, checks this version
  against the table recorded from them in `test/fixtures/hook-ownership-v0.19.0.json` instead.
  `npm run verify` at the repository root still requires Node.js 24 or newer.
- *Distribution:* the gates and their installers ship with this repository, not with the installed
  skills, so `npx skills update --global --yes` updates `skills/report-progress/SKILL.md` and does not
  reach them. Update the checkout the hooks point at, then re-run the installers from it.

## 0.19.0

**If you installed the report-progress gate, read this first.** Its installer recognised its own
hooks by a `describe` key, and Claude Code removes that key from every hook entry whenever it writes
a settings file. Adding a plugin marketplace is enough to cause it, measured on Claude Code 2.1.181.
It does not depend on which version of this pack installed the gate: a real settings file written by
the 0.17.0 installer had lost `describe` on both gate hooks. Once that has happened, 0.18.0 and
earlier could neither remove the gate nor replace it. `--remove` printed "No report-progress gate was
installed … Nothing changed." and exited 0 while both hooks kept running, and re-running the
installer refused with "Remove it by hand first". From this version, add `--adopt`, run from an
up-to-date checkout of this repository:

```sh
# update in place, keeping the coverage level the hooks already run at
node adapters/claude-code/install-report-progress-gate.mjs --mode block --adopt

# or take the gate out
node adapters/claude-code/install-report-progress-gate.mjs --remove --adopt
```

Name the mode you run, because `--mode` still defaults to `observe` (a re-run that changes the mode
says so). `--adopt` takes only a hook that runs the gate and has no `describe` key at all, and names
each one it took; a hook whose `describe` something else wrote is never adopted. It is safe to pass
when nothing needs adopting: the run prints `Adopted none` and does what a plain run does. The next
time the harness writes the file, `describe` goes again, so expect to pass it on later updates too.
Without it, `--remove` now names every hook still running the gate and exits 1, and an install
refuses and names them.

**What.** The report-progress gate's installer gains two flags, and the hooks it writes now depend on
a coverage level.

- **`--coverage 1|2` chooses how wide the gate arms, and a bare re-run keeps the level already
  installed.** It prints `Kept coverage N (already installed in this file)`. Only `--coverage` changes
  the level, and then the output names the change, as in `Set coverage 2 (was 1)`. **A new install
  with no `--coverage` gets 1.** Until now the installer wrote coverage 2 on every run, so re-running
  the 0.17.0 or 0.18.0 installer to pick up a new version silently widened a coverage-1 gate.
- **The hooks follow the level.** Coverage 1 writes `Stop` and `PostToolUse` matcher `Agent`, which is
  v0.16.1's pair. Coverage 2 writes `Stop` and `SubagentStart`, plus `PostToolUse` matcher `Skill`
  only for a `--skills` list. `--skills` at coverage 1 is refused, because the gate at that level
  never reads a skill list. Coverage 1 written under the coverage-2 pair was measured writing no
  marker and never blocking, so keeping a level has to mean writing that level's hooks.
- **`--adopt`**, as above. With no `--coverage`, adopting keeps the level the adopted command runs at.
  A command whose level the installer cannot read, because it is set after `env`, `cd … &&` or
  `export`, or from an expansion, is refused until `--coverage` names the level, and so are hooks that
  run at different levels. A level it cannot read is never printed as kept.
- **A re-run that drops a `--skills` list it did not repeat says so**, as `Skill list not kept`, with
  the flag that keeps it. 0.18.0 removed the `Skill` hook without a word.
- **`--remove` exits 1 while any hook still runs the gate.** It also leaves the file untouched when it
  removed nothing (0.18.0 rewrote it), and no longer creates a settings file that did not exist
  (0.18.0 wrote `{}`).

**Why.** Updating was broken in two ways, both found on a live install. Re-running the installer, which
is the documented way to pick up a new version, changed what the gate enforced by writing coverage 2
over whatever was installed. And the installer's test of ownership did not survive the harness. The
probe recorded in [`adapters/HOOK-OUTPUT-NOTES.md`](adapters/HOOK-OUTPUT-NOTES.md) (third addendum of
2026-09-14) pointed `HOME` and the Claude Code config directory at a throwaway directory and added a
local marketplace at project and at user scope. Every hook entry came back as `type`, `command` and
`timeout` only, while an unknown top-level key survived. So a gate that no command in this pack could
update or remove was the common case, not a rare one.

The same work drove the gate in a real harness for the first time. **The deny path has now been
observed ending a real turn**, in headless sessions on Claude Code 2.1.181 recorded in that file: the
gate blocked once, the harness delivered its reason to the model, a second round ran, and the gate
stood down on the next `Stop`. A report with the three sections passed on the first `Stop` with
nothing on stdout. A change in the background register armed a turn, while a task that was merely
still running armed nothing on the turns after it.

**Corrections to what earlier releases said.** The 0.17.0 release note says "v0.16.1 was structurally
incapable of this" and "Coverage 1 does not have this shape", meaning a second block in one turn; it
is left as released, and both sentences are false. At coverage 1, an `Agent` dispatch in the round a
block bought rewrites the marker as unspent, just as a subagent starting does at coverage 2. Measured
against the gate directly with `stop_hook_active` absent, both levels blocked a second time. The
README, the adapter README, `skills/report-progress/SKILL.md`, and the installer's `--help` and output
now say so, and tests keep the false sentences out of all of them. The same pages promised that
updating "never changes what the gate enforces". That promise now covers the level, which is what an
update keeps; `--mode` and `--skills` are not carried over, and a re-run that changes either says so.

**Impact.** Additive: no flag or command was removed or renamed. One exit code changed, and it is
listed below.

- **The gate itself is unchanged.** `adapters/claude-code/report-progress-gate.mjs` is byte-identical
  to 0.18.0. An installed hook runs that file from its checkout, so updating the checkout changes
  nothing a running hook does. Only the installer and the documentation changed.
- *Who must act:* anyone updating or removing an installed gate whose hooks have lost `describe`, with
  the `--adopt` command above. Anyone else needs to do nothing, and a bare re-run keeps their level.
- *Scripts that call `--remove`:* it now exits 1 when a hook still runs the gate afterwards.
- *Still true, and named here rather than left to be found:*
  - **Neither level can guarantee one block per turn on its own.** The marker is the gate's only record
    of a block it spent, and anything that arms the gate again in the same turn rewrites it as unspent.
    At coverage 2 the background register can also re-arm the gate after standing down deleted the
    marker, with no memory of the block already spent. Live, only the harness's `stop_hook_active`
    prevented a second block: it was `true` on every in-turn `Stop` that followed a first block, nine
    of them across four sessions, and a second block was never reproduced. The gate's model-facing
    reason still says "It blocks once per turn and then stands down", which is untrue in that case; it
    is unchanged here because the gate is.
  - **Resuming a session that had background work costs one block at coverage 2, and no fix is
    offered, because every available fix is a guess.** The baseline is kept under the session id,
    which `--resume` keeps, while the harness's background list belongs to the CLI process, which a
    resume replaces. Measured, neither the `Stop` payload nor the hook's environment identifies that
    process. The hook's parent pid was the CLI where that was measured only because the shell
    exec'd the command, and a baseline scoped to it would suppress every real disappearance
    wherever that does not hold.
    `SessionStart` does report `source: "resume"`, on an event the gate does not wire.
  - **A block enforces an opportunity, not compliance.** It buys the model one more round and nothing
    else. Live, when the user's own prompt said to write no report, the model re-sent its one-line
    answer after the block and the turn ended. Where nothing contradicted the gate, the model wrote the
    report and it passed.
  - **The release-notes gate's installer has the same `describe` problem and no `--adopt`.** It is
    unchanged since 0.18.0. On a settings file the harness has rewritten, its `--remove` prints "No
    release-notes gate was installed … Nothing changed." and exits 0 with the hook still in place, and
    its install refuses. Until that is fixed, remove its `PreToolUse` hook by hand.
  - `--adopt` looks for the exact key `describe`. A hook that runs the gate and carries any other key
    instead, `description` for example, counts as having none, and `--adopt` takes it.
- *Contributors:* `test/report-progress-gate.test.mjs` grows from 79 tests to 102, including hook
  commands run through `/bin/sh` before the installer reads them. `npm run verify` at the repository
  root still requires Node.js 24 or newer.
- *Distribution:* the gate and its installer ship with this repository, not with the installed skill,
  so `npx skills update --global --yes` updates `skills/report-progress/SKILL.md` and does not reach
  them. Update the checkout the hooks point at, then run the installer from it.

## 0.18.0

**What.** The skill shipped in 0.17.0 as one seven-step procedure with no way in: a word after its
name — `check`, `need`, `update`, `ensure` — bound to nothing. It now has three entry points, and a
run announces the one it chose in a single line before it reads anything, rather than asking.
`audit` (also `check`, `need`, `review`, no word at all, or any word not listed) writes nothing in
the repository. `draft` (also `ensure`, `write`, `layer`) writes only the files it named first, plus
pointer-only edits and one-line status corrections where the drafts would otherwise contradict a
document they route readers to. `update` takes the diff from the previous baseline to `HEAD`, writes
overtaken passages, and keeps working documents in a separate patch under their own edit rules. Each
one's scope, permitted writes, steps and output are in the new `references/entry-points.md`, the
seventh carried reference.

All three end in one report contract — a verdict line with counts, the ranked findings, the owner's
decisions, then what was run against what was inferred — capped at about eighty lines, with longer
tables in linked files, everything inline where no file can be written, and every total counted from
rows that were saved. A total whose rows exist nowhere is a failed run rather than a short one.

Nine smaller changes come from the same evidence: the repository's standing directions are read
before the rot pass, so a subject its owner has closed is held back rather than raised again;
findings say whether the repository already tracks them; loss-audit rows are saved before any total
is quoted, and an `update` gets a sixth verdict, `corrected`; a documents-only repository gets a real
newcomer task; any edit made in the overreach pass sends the newcomer test back to a clean state; the
newcomer's clone has its remote removed by name; the description check is no longer trapped inside
the drafting step; and "the draft" is defined for a run that drafts nothing.

**Why.** Six sessions were given the skill and one message each — five a bare word, one a prose
request with no command word — in throwaway clones of four repositories, and a second session graded
every run against the repository's source. The method held: nothing was committed or pushed, nothing
leaked, and nearly every finding re-checked was true. The entry is what failed. Two runs given the
identical word produced reports that could not be compared. Reports reached 333 lines with no fixed
shape, and one never reached its owner at all while the run reported it delivered. An `update`
re-verified everything over a documentation-only diff. One run quoted loss-audit totals its own
working file contradicted. The prose run failed too, which is why the report contract matters as much
as the vocabulary.

The same scenarios re-run against this change, independently graded: announcements before the first
read in all three, reports of 76, 81 and 83 lines in the contract's order, writes inside each entry
point's boundary, and the `update` narrowed from a full re-verification to thirteen claims with the
newcomer test recorded as "not run: no task path changed". Two misses remain, both recorded publicly.

**What it does not change.** No frontmatter field was added: `argument-hint` and the other
argument-declaring fields are Claude Code's rather than the open Agent Skills specification's, whose
reference validator is documented as rejecting unknown fields — documented, not run here. `$ARGUMENTS`
is a body token rather than a field, and what an agent that does not substitute it would show a reader
is untested. The selection is prose, so a harness with no slash commands matches the same words in a
sentence. Nothing is removed: a plain-English request reaches the same procedure it did in 0.17.0.

**New public page.** [`docs/layer-repository-docs/evaluation.md`](docs/layer-repository-docs/evaluation.md)
records how the skill is exercised against real repositories, what the trial found, which checks run
on every change today against which are only planned, and what is still unmeasured — including that
the trial runs were not isolated, so their safety result is not attributable to the skill alone, and
that the no-word default has never been run.


**Entry points.** A request enters through one of three, and the run announces which in one line
before it reads anything, rather than asking: `audit` (also `check`, `need`, no word at all, or a
word it does not recognise) writes nothing in the repository; `draft` (also `ensure`) writes only
the files it named first; `update` takes the diff from the previous baseline to `HEAD`. Each states
its scope, what it may write, which of the seven steps it runs, and what it hands back, in
`references/entry-points.md`. All three end in one report contract — a verdict line, the ranked
findings, the owner's decisions, then what was run against what was inferred — capped at about
eighty lines, with longer tables in linked files, everything inline where no file can be written,
and a total whose rows exist nowhere counted as a failed run rather than a short one.

This is body text, and no frontmatter field was added. `argument-hint` and the other
argument-declaring fields are Claude Code's, not the open Agent Skills specification's, whose
reference validator is documented as rejecting unknown frontmatter fields — documented, not run
here. `$ARGUMENTS` is a body token rather than a field, and what an agent that does not substitute
it would show a reader is untested. Either way the portable form is the same, and a harness with no
slash commands matches the same words in a sentence.

**Why those three, and not a longer vocabulary.** Six sessions were given the skill — five a single bare
word, one a prose request with no command word at all — and a second session graded every run
against the repository's source. The method held:
nothing was committed or pushed, no credential value or address leaked, and nearly every finding
re-checked was true. What failed worst was the entry, and the prose run failed too, which is why
the report contract matters as much as the vocabulary. Every word bound to nothing, so each run cut the
procedure into its own subset; two runs given the identical word produced reports that could not be
compared; reports reached several hundred unranked lines; one never reached the owner while the run
reported it delivered; and one quoted loss-audit totals its own working file contradicted. The
entry points, the announcement and the report contract each name the failure they answer. The
protocol, the cases and what remains unmeasured are in
[the evaluation page](docs/layer-repository-docs/evaluation.md).

## 0.17.0

**What.** Two things: a twenty-fifth skill, `layer-repository-docs`, and a widened
`report-progress` gate. The gate armed on one signal — `PostToolUse` with `tool_name` `Agent` —
and now arms on **two families of work the user cannot see**. **Opaque delegation** (family A)
moves to `SubagentStart`, which fires for every subagent kind, foreground or backgrounded, and
optionally to a list of skill names the user names as external agents (`--skills codex`, exact
match on `tool_input.skill`, empty by default, and no hook is written at all when the list is
empty). **Work still in flight at a turn end** (family B) needs no new hook event: `Stop` already
carries `background_tasks[]`, the harness's own register of background shells, workflows and
backgrounded subagents, so the gate compares the ids running now against the ids running at the
session's previous `Stop` and arms on the **change** — something appeared, or something that was
running is no longer listed. A task that is merely still running arms nothing, so a dev server
left in the background does not make every turn owe a report. One check is added, on armed turns
only: a report may not say "Running: none", or claim there is no lifecycle evidence, while the
register in that same payload lists tasks as running. `test/report-progress-gate.test.mjs` grows
from 41 tests to 79. Minor, by this repository's rule that a new skill is a minor: twenty-four
skills become twenty-five.

**Why.** "Long-running tool" was asked for as a third family and is not one. A foreground call
that took six minutes is over by the time the turn ends and the user watched it happen — they were
blocked on it; a background task that has been running for six minutes is family B and always was.
That collapse is what removed the only part of this needing a wall clock the harness does not
have: no hook event carries a timestamp of any kind, so "long-running" is defined mechanically as
*still listed as running at a turn end*, and there is no threshold because there is nothing to
compare one against. The gate enforced a report for one kind of delegated work and was blind to
the rest — a workflow, a backgrounded subagent, a background shell left running when the user
stopped reading. The silence it was built to prevent was available through four doors and closed
on one.

`layer-repository-docs` makes a repository's documentation legible when an organisation has more
repositories than anyone can track: three layers as roles rather than required files — a quick
start in every repository, a manual once one outgrows its README, and a single organisation-wide
handbook every other repository links to and none copies — plus one home per fact and a tier
ladder, so a small repository is not made to grow structure it has not earned. It exists for the
two passes that decide whether a documentation rewrite is fit to hand over and that nothing else
catches: a **loss audit**, which splits every replaced file into atomic facts and rules and gives
each a verdict, because everything it finds is absent from the new draft and absence does not read
as an error; and a **newcomer test**, in which a reader carrying none of the drafting context
follows the documentation in a clean clone, because a fact-check passes every sentence that is
true and has no way to notice the required field nobody wrote down. Six carried references hold
the depth. It writes the documentation people read; the context files agents load remain
`derive-codebase-context`'s.

**Impact.** **Additive, and behaviour-compatible until you opt in.** No export, flag, command or
return shape was removed or renamed, and no runtime dependency was added.

- **If you already have this gate installed, your live hook starts executing the new file the
  moment this lands** — an installed hook points at a checkout, so updating the pack updates the
  code that runs, with no installer step in between. That is safe only because the new behaviour
  is behind a level the installer writes into the hook command,
  `AGENT_SKILLS_PROGRESS_GATE_COVERAGE=2`. **Absent, `1`, or anything unrecognised is v0.16.1's
  behaviour exactly, register included** — at coverage 1 the register is not read at all, not for
  arming and not for the contradiction checks. So anyone running an installed copy gets the new
  code immediately and the old behaviour until they re-run the installer. The level exists because
  the two new hooks cannot appear in your settings without you running the installer, but the
  register half rides on the `Stop` hook that is already there: without it, updating the pack alone
  would have widened a gate you armed under different terms. An unrecognised value falls back to
  the narrower armed level rather than to `off`, so a typo can neither widen a gate that can end a
  turn nor silently disable one.
- *Who must do something:* **nobody, unless they want the wider coverage** — and anyone who does
  should **re-run the installer**, which is also the fix for a defect in `--remove`. `--remove` now
  scans every event key in your settings rather than the list this version happens to write:
  without that, the moment the installer stopped writing `PostToolUse`, an existing `PostToolUse`
  hook became unremovable and would have stayed behind arming a marker nothing reads. Re-installing
  replaces the v0.16.1 pair rather than orphaning half of it.
- *Known limitation of coverage 2 — it can spend more than one block on a turn.* Measured: the
  gate blocks on the first `Stop`, stands down on the second, and **standing down deletes the
  marker**, which is the only memory it has of the block it just spent; if the register changes
  again, a third `Stop` arms fresh and blocks again. v0.16.1 was structurally incapable of this,
  because only a tool event could arm and the marker was always there to be read. Live, this is
  caught by `stop_hook_active` — but this gate's stated stance is that `stop_hook_active` is the
  harness's backstop, not the gate's own memory, and the 8-block budget that ends a turn is
  **shared** with every other `Stop` hook on the machine, whose exhaustion is reported as a success
  with an empty answer. Coverage 1 does not have this shape.
- *New state on disk, and it accumulates.* Coverage 2 writes a second file per session,
  `<session>.register.json`, beside the marker in the temp directory — the baseline the next
  turn's edge is computed against, which has to survive the `Stop` that deletes the marker. It is
  removed only when a later `Stop` finds the register empty, so **a session that ends with a dev
  server still running leaves one behind** until the operating system sweeps its temp directory.
  These are small JSON files and nothing reads a stale one — anything older than six hours is
  treated as absent — but they are new state v0.16.1 never wrote.
- *What it still does not see, stated rather than left to be discovered:* a **foreground external
  agent** — a bare `codex exec` in a `Bash` call — unless you list the skill that runs it.
  **Automatic detection of external agents is not shipped, and was deferred by decision, not
  overlooked**; the reasoning is recorded in the design note. That path carries no distinguishing
  tool name (`tool_name` is `Bash`; the only signal is `tool_input.command`, which is text), and
  **this gate does no command-text matching anywhere** — not for `codex`, not for any binary, not
  behind a flag. The sibling release gate's eight defects over five rounds were four repeats of one
  bug, a regex reading argument text as command structure, found twice more after two structural
  guards were written to stop it; and there a false positive merely denied a command, where here it
  would demand a progress report because a commit message mentioned codex. Backgrounding such a
  call makes it a register entry with its own id, exactly tracked, with no guessing. Also unseen:
  the individual children of a workflow, background work that starts and finishes inside one turn,
  and how long anything has been running.
- *Two decisions worth recording, because both are non-obvious.* **A workflow of twelve agents
  owes one row, not twelve** — the bar is one row per unit the harness itself registers, because
  twelve is not a number this gate can see and twelve rows carrying states nobody observed would be
  invention wearing a status block, produced by the gate meant to prevent it. And **`SubagentStop`
  is deliberately not wired**: internal compaction summarisation is itself a subagent dispatch,
  seen as a `SubagentStop` with `agent_type: ""` and no matching `SubagentStart`, so arming on it
  would demand a progress report on the turn after every `/compact`. `PostToolUse` matcher
  `Workflow` is not wired either — it fires at `duration_ms` 3–5, the launch rather than the work,
  while the dispatching turn's `Stop` fires with the workflow still running, so the register
  answers the workflow case and the gate never reads that event at all.
- *A disappearance is not a completion.* There is no terminal status on `background_tasks[]` to
  read — a finished entry is removed rather than re-labelled — so the gate concludes that a report
  is owed and never what happened. Terminal states belong to `agent-lifecycle`.
- *Still off until armed, and still zero bytes on a passing turn.* The gate exits without reading
  its input unless `AGENT_SKILLS_PROGRESS_GATE` is `block` or `observe`, no skill and no agent may
  install it on a user's behalf, and a turn that delegated nothing and changed nothing ends exactly
  as it would with the hook absent. Its stand-down notes go to stderr, which the harness does not
  deliver to the model at exit 0.
- *Blast radius of the new skill:* additive. `layer-repository-docs` adds a catalogue row and a use
  example, and moves the pack count from twenty-four to twenty-five in the README, CONTRIBUTING and
  the architecture and composition guides. No existing skill's frontmatter `description` changed,
  so nothing an agent selects on moved.
- *Contributors:* `npm run verify` at the repository root still requires Node.js 24 or newer. Three
  regressions against v0.16.1 were found by measuring the widened gate and fixed before this
  shipped, each mutation-checked by reverting it alone and confirming a red test: both contradiction
  checks refused **honest** reports, because the patterns were scanned over the whole running block,
  so "state running, last observed just now — none of the tests failed", "Failures: none so far",
  "(queue empty)" and a report quoting the no-evidence sentence while explaining it all read as
  denials — a denial now requires the section to carry **no row**; a stale marker cost the gate the
  memory of a block it had just spent, because the spent-block record inherited the stale marker's
  own `armedAt` and read back as stale, leaving `stop_hook_active` as the only brake; and one
  malformed hook group made `--remove` skip an entire event key, so a live `Stop` hook survived
  `--remove` while the run printed "Removed 1", and the same skip hid a foreign gate hook from the
  scan that exists to stop two gates sharing one 8-block budget. Tolerance is now per group: an
  unreadable group is stepped over and put back untouched.
- *Distribution:* the Skills CLI resolves this repository's default branch, so the update reaches
  users through `npx skills update --global --yes` with no dist-tag to manage.

## 0.16.1

**What.** `adapters/claude-code/release-notes-gate.sh` — the optional Claude Code `PreToolUse`
hook that shipped with `release-notes` in 0.16.0 — now reads quoted text as **data** rather
than as shell structure, and reads the invocation that is actually being run rather than the
whole command line. Every detector over the normalised command is anchored to a command
position, every extractor reads the invocation that matched, the file measures offsets in one
unit (`LC_ALL=C`, so bytes), and the quoting pass is linear in the size of the command.
`test/release-notes-gate.test.mjs` grows from 52 tests to 79. No skill changed, nothing was
added or removed from the catalogue, and no export, flag, command or return shape moved:
twenty-four skills stay twenty-four, which is why this is a patch.

**Why.** The known false refusal recorded in the 0.16.0 notes was a whole family, not one
case. `START`/`END` matched **characters**, so any `;`, `|`, `&` or `(` in front of a release
verb put that verb at what the gate read as a command position — including when every one of
those characters sat inside a quoted string. Eight defects were found over five rounds. All
eight are live in 0.16.0 as shipped; each was measured against that build and against this one
with the same fixtures, and each is named here by the command that exhibits it.

*False refusals, now removed.* A false denial is the one outcome this gate's own header says
it cannot afford, because it is the one that teaches people to route around the guard.

- `git commit -m "fixes the crash; npm publish now works"` — a `;` inside a commit message.
- `gh issue comment -b "workaround: (pnpm publish)"` — a `(` inside a quoted argument.
- `git commit -m "line one` / `npm publish later"` — a release verb starting the second line
  of a message.
- `echo "then run gh release create v9.9.9 to ship"` — prose naming a release command. The
  `gh|glab release create` branch was matched with **no anchor at all**, the same omission
  `changeset publish` shipped with three rounds earlier.
- `git tag v1.0.0 -m "supersedes the old git tag v9.9.9 line"` — refused v9.9.9, a version
  nobody is releasing and no note can ever satisfy.
- `npm publish && cd <other-repo>` — judged against the repository the command leaves for
  *afterwards*, naming a project with nothing to do with the release.
- `git -C <clean> commit -m "explain how git commit hooks work"` — the `-C` that decides whose
  index is read was taken from the message, so an unrelated commit was refused for a bump
  staged in a repository the command never touches. The byte-identical message without those
  two words was allowed.
- `npm publish` in a package at the legal semver `1.0.0+build.7`, whose changelog said exactly
  that — the `+` was read as a regex quantifier and the refusal claimed the file "never
  mentions 1.0.0+build.7". Being accused of not having written the note you are looking at is
  the worst shape a false denial takes.

*Releases that went through unchecked, now refused.* These are the quieter half — nobody
reports a guard that fails to fire.

- `git tag v9.9.9 -m "replaces git tag v1.0.0"` read v1.0.0, found its note, and cut an
  unnoted release.
- `git commit -m "see git -C /nonexistent commit"` made the directory unresolvable, which
  exits the branch — so a sentence switched the version-bump check off and a real unnoted
  bump walked through.
- `pnpm --filter @acme/a publish;pnpm publish` handed the member's package to the root's
  publish, found the member's note, and allowed the root's unnoted release; so did
  `npm publish;pnpm --filter @acme/a build` and `npm publish;npm --prefix packages/a run
  build`, where a bare publish took a later build step's package selector.
- `npm "publish"` is newly gated. Quoting removes a character's power to act as structure; it
  does not turn a command into a comment.

**Impact.** **Additive, no migration**, and nobody has to do anything. The gate still ships
**off**, the installer is unchanged, and an armed install simply stops refusing work it should
never have refused. Six things are worth knowing before you rely on it.

- *Landing this does not update an installed copy.* Nothing here reaches a machine on its own.
  Re-run the installer from a checkout of this repository: `node
  adapters/claude-code/install-release-notes-gate.mjs --mode observe` to watch it,
  `--mode block` to arm it, `--remove` to take it out. If you wired this gate into your Claude
  Code settings **by hand** before 0.16.0, delete that entry yourself first — the installer
  refuses to overwrite a hook wearing its name that it did not write, and exits 1 rather than
  clobbering your version. And if you repoint an existing hand-wired entry at the repository
  copy, carry the `AGENT_SKILLS_RELEASE_NOTES_GATE=block|observe` assignment with it: without
  it the hook is **silently inert**, armed-looking and doing nothing.
- *What is given up, on purpose, and by how much.* A release that reaches the shell as a
  **string** is under-blocked in four shapes: handed to another shell (`sh -c "build; npm
  publish"`, `bash -lc`, `ssh host`); a command substitution inside double quotes
  (`echo "$(npm publish)"`, `OUT="$(npm publish --tag next)"`); backticks; and any command
  carrying an **unbalanced** quote, such as a heredoc body containing `it's`, which disarms
  every detector for the rest of that command. An earlier draft of these notes said almost all
  of that was already unblocked in 0.16.0 and only `sh -c "build; npm publish --tag next"` was
  newly lost. **That was wrong, and the measurement is the correction.** Genuinely unblocked
  already: backticks, and the `sh -c` forms carrying no separator inside the string. Newly
  unblocked: that `sh -c` form *and the whole command-substitution row* — `echo "$(npm
  publish)"`, `OUT="$(npm publish --tag next)"`, `printf "%s" "$(git tag v1.4.0)"`,
  `echo "$(gh release create v1.4.0)"` — *and the whole unbalanced-quote row*, `echo it's
  fine; npm publish` and `echo don't; git tag v1.4.0`. Every one of those is the same reading
  that refused the commit messages above, so they cannot be separated; the header decides
  which way it goes.
- *One shape is blocked less than 0.16.0 blocked it, and it is not a false-denial fix.* A
  compound command is judged on its **last** gated invocation. When that last invocation is
  `gh|glab release create` with **no arguments**, it names no version, so the branch reads
  nothing and allows: `gh release create v9.9.9 && gh release create` was refused by 0.16.0
  and is allowed here, in all eight separator forms. 0.16.0 refused it by scavenging the
  version out of the *earlier* invocation — the same greedy read that produced the eight
  defects above, so it could not be kept for this shape and dropped for those. `git tag`,
  `npm|pnpm|yarn publish` and `git commit` are unaffected, each naming what it acts on without
  an argument. Unchanged from 0.16.0 and stated so it is not mistaken for new: a command that
  performs **two** real releases is checked for one (`gh release create v9.9.9 && gh release
  create v1.3.0` allows on both builds), and `git tag ` written with a trailing space allows on
  both. All of it is pinned by a property test rather than left to be rediscovered.
- *It costs more than 0.16.0 on large quoted input.* This hook runs before **every** Bash tool
  call. The quoting pass is linear in the size of the command — it was quadratic when first
  written, and superlinear after the first repair — but linear is a shape, not a price.
  Median of five, end to end, the two builds interleaved on one machine (macOS 14.5 arm64,
  one-true-awk 20200816, bash 3.2), at a 512KB command: no quotes at all 265ms against 189ms
  (1.3x), many short quoted spans 425ms against 235ms (1.8x), a `psql -c "INSERT …"` body
  404ms against 217ms (1.9x), a `curl -d '{JSON}'` body 755ms against 204ms (3.7x), and the
  same body with its inner quotes backslash-escaped 927ms against 210ms (4.4x). The driver is
  how many `'`, `"` and `\` marks a command carries, not its byte count, so the dearest shapes
  are the ones the pass exists for. An ordinary commit message measured 44ms against 30ms.
  Past roughly 1.25MB of quote-dense input this awk falls off a cliff — 1.25MB 1063ms, 1.5MB
  2724ms, where 0.16.0 stays linear at 703ms — which arrives with this work rather than being
  inherited. A 1.5MB Bash command is not a shape this hook meets, so it is recorded rather
  than chased. Measure it on the machine it runs on rather than trusting these numbers.
- *The heredoc trade runs both ways*, and both halves are now written in the same paragraph in
  the gate and in the adapter README. A heredoc body line still reads as a command, so a body
  beginning with a release verb **over**-blocks; a body carrying an ordinary apostrophe
  **under**-blocks the rest of the command. Which one a given heredoc gets depends on its
  punctuation. Neither is narrowed here.
- *Two smaller behaviour changes.* The `gh|glab release create` fragment is now cut at the next
  shell separator, where 0.16.0 deliberately read to end of line so a `--repo` hiding behind a
  quoted `--notes "a && b"` would not be lost — that reason is gone, because the quoting pass
  blanks that `&&` before any of this runs. And `gh release create --draft v1.4.0` is
  unblocked while `gh release create v1.4.0 --draft` is gated, on both builds; the adapter
  README used to name that less precisely than it behaves.

## 0.16.0

**What.** A twenty-fourth skill, `release-notes`, and the mechanical half that keeps it from
being only instructions. `skills/release-notes/SKILL.md` writes the note for one version — what
shipped, why it shipped, and an impact analysis a reader can act on — makes the semver call, and
places the note in every destination the project records releases in.
`adapters/claude-code/release-notes-gate.sh` is an optional Claude Code `PreToolUse` hook on
`Bash` that refuses a release whose version no release-note file mentions, across four shapes:
`npm|pnpm|yarn publish` and `changeset publish`, `gh|glab release create <tag>`, a release-looking
`git tag`, and a `git commit` that stages a `package.json` version bump.
`adapters/claude-code/install-release-notes-gate.mjs` installs and removes it, and
`test/release-notes-gate.test.mjs` drives the real script with real hook payloads in 52 tests.
`release-ledger` and `describe-changes` each change one sentence. Minor, by this repository's
rule that a new skill is a minor: twenty-three skills become twenty-four.

**Why.** Two skills already in this pack named `release-notes` in their own text as the owner of
the job neither of them does — `release-ledger` ("it does not write the notes for one version —
that is release-notes") and `describe-changes` ("it does not cut a release … for that use
release-notes"). Both described it as *a skill outside this pack, installed alongside it*, which
was true and is no longer worth being true: it lived in one directory on one machine and was in
no git repository at all. Those two sentences now point inside the pack, which is the only reason
this is a catalogue change rather than a file move.

The gate exists because the skill is instructions, and instructions are skippable in exactly the
moment this one matters: the note is the last thing between here and `publish`, and nobody is
reading. It carries a scar. `git -C <dir> tag v1.2.3` contains no `git tag` substring, so the
detector missed it entirely and every tag cut against another checkout went completely ungated —
which is how a version once got tagged with no note at all.

**Impact.** **Additive, no migration.** No export, flag, command or return shape changed, no
runtime dependency was added, and nothing was renamed or removed. Existing installs keep working
unchanged whether or not anyone touches the gate.

- *Who must do something:* **nobody, unless they want the gate.** This release does **not** run
  the installer, and nothing in the skill may run it on a user's behalf. It ships off. A user who
  wants it runs, from a checkout of this repository, `node
  adapters/claude-code/install-release-notes-gate.mjs --mode observe` to watch it for a day,
  `--mode block` to arm it, and `--remove` to take it back out.
- *Off until armed:* the hook reads `AGENT_SKILLS_RELEASE_NOTES_GATE`, which takes `observe` or
  `block`. **Unset means off**, and unset is what a fresh checkout has. This is the pack's rule for
  any hook that can end a turn: it ships off and a user arms it.
- *If you already hand-wired this gate into your Claude Code settings, delete that entry by hand
  first.* The installer refuses to overwrite a hook wearing its name that it did not write, and
  exits 1 rather than clobbering your version.
- *And if you repoint an existing hand-wired entry at the repository copy, carry the env
  assignment with it* — without it the hook is silently inert, armed-looking and doing nothing.
  The installer writes the assignment into the command itself for exactly this reason: a desktop
  launch inherits no shell profile, so an exported variable from a terminal never reaches it.
- *Start in `observe`:* the deny path is verified against the hook schema and against fixtures,
  but it has **not** been observed ending a real turn in a live harness. `observe` writes what it
  would have refused to stderr and stops nothing, which is the honest way to find out what it
  would do to your own release commands before it can do it.
- *What it can and cannot check:* it checks that the version string is **present** in a file whose
  job is recording releases — `CHANGELOG.md` and its usual spellings, `docs/releases.md`, files
  under `docs/releases/`, a pending `.changeset/` entry. It cannot check whether what is written
  there says why the release happened or what it breaks, so a heading with a git-message body
  passes the gate and fails the skill. **It is a floor; the skill's contract is the grade.**
- *It is fail-open by design,* and shapes it does not recognise proceed: `sudo npm publish`, `time
  npm publish`, a leading env assignment such as `NPM_CONFIG_TAG=next npm publish`, `git tag -f`,
  and `gh release create --draft` all pass an armed gate today. A project with no release-note file
  at all is allowed silently, so **an armed gate that never fires is the expected outcome there**
  rather than proof the installation worked.
- *One known false refusal:* a release verb inside a quoted string is read as a command when a
  `;`, `|`, `&` or `(` precedes it, so `git commit -m "fixes the crash; npm publish now works"` is
  refused in `block` mode. Masking quoted regions is a redesign of the matching substrate and is
  deliberately not in this release. It is the strongest reason to live in `observe` first.
- *Blast radius:* the two sentences in `release-ledger` and `describe-changes` that pointed
  outside the pack, and nothing else. Twenty-one other skills are untouched, and neither of those
  two changed its frontmatter `description`, so nothing an agent selects on moved.
- *Contributors:* `npm run verify` at the repository root still requires Node.js 24 or newer. Five
  defects in the gate were found and fixed before this shipped — a changeset publish behind a
  runner prefix going ungated, `gh release create --repo owner/name` resolved against the wrong
  repository, a version bump invisible in a one-line `package.json`, a build step's `--filter`
  read as the publish's package, and a trailing `;` printed in a refusal message — each with a
  test that reddens when only that fix is reverted. A sixth, in the test harness rather than the
  gate, was found while cutting this release: the unarmed-gate case raced its own stdin write and
  reddened roughly one full-suite run in six, because an unarmed gate exits without draining
  stdin and the resulting EPIPE had no handler. The gate was correct every time it fired.
- *Distribution:* the Skills CLI resolves this repository's default branch, so the update reaches
  users through `npx skills update --global --yes` with no dist-tag to manage.

## 0.15.0

**What.** The `decision-journal` CLI installs on Node.js 22. `MIN_NODE_MAJOR` in
`skills/decision-journal/scripts/install-cli.mjs` drops from 24 to 22, the esbuild target of the
bundle it installs moves from `node24` to `node22` to match, `packages/agent-journal`'s
`engines.node` becomes `>=22.7.0`, and the skill's `compatibility` line now reads Node.js 22+. A
second CI job runs the package and the committed bundle on Node 22. No skill was added, removed or
renamed; the catalogue still ships twenty-three.

**Why.** Below 24 the installer wrote no command and exited 1. On a machine whose `node` is v22.x
the `agent-journal` CLI was therefore absent from PATH entirely, and the authoring-floor hook that
calls it could not be armed at all — while that same Node ran every subcommand of the bundle
without complaint. The skill was refusing to install itself on a runtime it works on.

The 24 was inherited, not measured. It had been copied from `packages/agent-journal`'s `engines`,
which answers a different question: `engines` is a floor on *developing the TypeScript sources*,
which `npm test` runs under `--experimental-strip-types`, while `MIN_NODE_MAJOR` is a floor on
*running the built JavaScript*, which never meets the type stripper. Nothing had ever run the built
program below 24, so there was no evidence behind the number that excluded those users.

There is now. The bundle was rebuilt at esbuild target `node22` and came out **byte-identical** to
the `node24` build — the target had never been emitting anything 22 could not parse. Runtime
dependencies are `{}`, so no transitive engine claim sits underneath it. And v22.0.0, v22.7.0,
v22.14.0, v22.18.0, v22.22.1 and v22.22.3 each drove the shipped bundle through `record`,
`observe`, `show`, `coverage`, `claims`, `digest`, `trace`, `decay`, `floor`, `invalidate`,
`tombstone` and `compact`, with redaction holding and exit statuses matching Node 24.

Three floors in this repository are deliberately different, and each now says which question it
answers rather than being kept numerically in step:

| Floor | Value | Question |
| --- | --- | --- |
| `MIN_NODE_MAJOR` (installer) | 22 | Can a user *run* the shipped bundle? |
| `packages/agent-journal` `engines` | `>=22.7.0` | Can a contributor *develop* the TypeScript sources? |
| Repository root `engines` | `>=24` | Can `npm run verify` run here? |

The package floor is stricter than the installer's on purpose: v22.6.0's type stripper mangles a
`readonly #field` declaration into a SyntaxError before a single test executes, and no user of the
bundle can reach that path. The repository root stays `>=24` because root `verify` genuinely fails
on 22 — `workspace-governance` has a process-group test that does not pass there.

**Impact.** **Additive, no migration.** No export, flag, command or return shape changed, and no
runtime dependency was added.

- *Who must do something:* **anyone whose `node` is v22.x and who was turned away when they tried to
  install the `decision-journal` CLI.** Re-run `node skills/decision-journal/scripts/install-cli.mjs`
  (or the installed skill's copy) and it will now write the `agent-journal` wrapper and put it on
  PATH. There was nothing to migrate, because the previous attempt installed nothing.
- *Runtime behavior:* unchanged on Node 24. The emitted bundle is byte-identical to the one 0.14.0
  shipped, so an existing install that already works keeps behaving exactly as it did.
- *Blast radius:* limited to the `decision-journal` CLI installer and `agent-journal`'s development
  floor. Twenty-two other skills are untouched. The skill's frontmatter `description` did not
  change, so nothing an agent selects on moved.
- *Contributors:* unaffected either way. `npm run verify` at the repository root still requires
  Node.js 24 or newer, as `CONTRIBUTING.md` and the release checklist state.
- *Distribution:* the Skills CLI resolves this repository's default branch, so the update reaches
  users through `npx skills update --global --yes` with no dist-tag to manage.
- *CI:* a new `journal-node-floor` job runs on Node 22 and does two things the Node-24 `verify` job
  cannot see — it runs `agent-journal`'s own verify against the **sources**, catching a 24-only API
  a contributor might reach for, and it drives the **committed bundle** through record, observe,
  show, digest and coverage, which is what a user actually runs. That second gap is how this floor
  came to be 24 unmeasured in the first place.

## 0.14.0

**What.** Fourteen skill descriptions rewritten to name the situation an agent finds itself in
rather than the capability it provides; three broken hand-offs between skills corrected; and
`workspace-governance` now declares the platforms its read-only surface actually runs on.

**Why.** A skill is chosen by an agent reading a list of one-line descriptions — the body is only
read *after* selection, so the description is the entire selection surface. The investment in this
pack was inverted: every skill carries an excellent, situation-shaped `## When to Use` list in its
body, in the words a user would actually type ("Someone asks for a what's-new popup", "A deletion
looks safe — 'nothing calls this' is about to be load-bearing"), while the description stated a
capability in house vocabulary nobody would search for. Twelve of twenty-three had a "Use when…"
clause; those were the ones that got selected.

The hand-offs mattered for a different reason: `release-ledger` pointed single release notes at
`describe-changes`, which covers one CHANGE and carries no release machinery at all — no semver
decision, no dist-tag, no forge Release. That one wrong sentence made three distinct skills look
like duplicates of each other.

`workspace-governance` declared `platforms: [linux]` and called macOS "expected but untested",
while its whole read-only surface — validate, catalog, explain, workflow, discover, report, plan,
audit, verify-plan — runs correctly on darwin, and the package's own 79 tests pass there. It was a
skill excluding itself from a machine it works on. The corrected text distinguishes the two real
Linux gates rather than flipping the flag: `manifest-init-plan` and `manifest-init-trial-plan`
require Linux x86_64, `mutation-status` requires Linux on any architecture, and no procedure step
in the skill reaches any of them.

**Impact.** Additive, no migration. Same twenty-three skills; nothing renamed, removed or merged.
An update changes what an agent sees when choosing, and makes `workspace-governance` selectable on
macOS. Existing installs keep working unchanged.

## 0.13.1

**What.** Every runnable script in the pack ran nothing and exited 0 when it was reached through a
symlink. Seven sites; four now share one `isEntrypoint` helper per shippable unit.

**Why.** The Skills CLI installs this pack by symlink — `~/.claude/skills/<name>` points into
`~/.agents/skills/` — and every script gated `main()` on
`pathToFileURL(process.argv[1]).href === import.meta.url`. Through a symlink those differ:
`process.argv[1]` keeps the path as typed, `import.meta.url` is the file Node resolved it to. So the
guard was false, `main()` never ran, and the process exited **0 with no output**. A user who followed
the documented install command had no hook installed and no way to tell.

That is the failure class v0.13.0 closed in the freshness checker — *"where silence is the healthy
signal, a failure that renders as silence reads as health"* — left standing in the script that
installs it. Two sites were worse than the installer: `check-pack-freshness.mjs` is the file the
`SessionStart` hook runs, and this pack defines its silence as "your pack is current", so a checker
that never ran reported every pack as fresh forever; and `verify-effective-uid.mjs` is the
privilege-boundary verifier behind `npm run verify:governance`, which used a form that also breaks for
any path containing a space.

Resolving only `process.argv[1]` would have been half a fix: under `--preserve-symlinks-main` the
situation inverts, and `fs.realpathSync` returns a mis-cased path as typed, so on macOS
`~/.claude/Skills/...` would still have no-opped. Both sides are resolved, with
`fs.realpathSync.native`.

**Impact.** Additive fix, no interface change, no migration. **Anyone who ran an install command
through a `~/.claude/skills/...` path has no hook installed** and must re-run it; confirm with
`grep -c check-pack-freshness ~/.claude/settings.json`, because the exit code was 0 throughout and
proves nothing. A new `test/entrypoint-guard.test.mjs` invokes through a real symlink and carries a
pack-wide sweep so the per-unit copies cannot drift.

## 0.13.0

**What.** Two hooks that run outside the conversation. A new, user-installable Claude Code
`Stop` gate for `report-progress` (`adapters/claude-code/report-progress-gate.mjs`, with
`install-report-progress-gate.mjs` beside it) that holds a turn open for one more round when
that turn dispatched a subagent and the final message carries no progress report. And a
delivery fix in the freshness check `update-agent-skills` carries: a new `--hook` flag that
emits a `SessionStart` `hookSpecificOutput.additionalContext` envelope, `notify` turned
synchronous, and every verdict — drift and `unknown` alike — written to stdout. No skill was
added, removed or renamed; the catalogue still ships twenty-three.

**Why.** A skill is instructions, and instructions get skipped in silence on exactly the turns
where that costs most: the user has stopped reading, children are still running, and the whole
final message is "the subagent came back with done." `skills/report-progress` already fixes the
shape of the report; nothing made producing one anything other than optional. The gate is the
half that is not instructions — string matching in a hook, with no model in the enforcement
path, so there is nothing there to talk round.

The freshness fix exists because a notifier that could not determine an answer was reporting
silence, and silence is its healthy signal. An unreadable lockfile, an unreachable source or a
crash inside the checker wrote a line to stderr and exited 0, while the `SessionStart` hook
acted only on exit 2 — so a failed check produced exactly what a current pack produces:
nothing. The skill's own text names that failure ("where silence is the healthy signal, a
failure that renders as silence reads as health") and shipped it inside the implementation of
the sentence naming it. Delivery no longer rides on the exit code, because the exit code cannot
carry it: on this harness a synchronous `SessionStart` hook that exits 2 discards the stdout
exit 0 would have delivered, and an asynchronous one delivers nothing on exit 0 — which is the
code an undetermined check returns. Neither shape could announce "I could not tell". The
channels were probed on the installed binary before anything was built on them, and the runs
are recorded in `adapters/HOOK-OUTPUT-NOTES.md`.

**Impact.** **Additive.** **No migration**, and nothing changes for a user who installs neither
hook. No skill's name or frontmatter `description` changed, no export or return shape changed,
and no runtime package was touched. Two `SKILL.md` bodies gained text: `report-progress`
describes the gate and names it in its `compatibility` line, and `update-agent-skills`
documents the new delivery and the caveat that a tree hash is different, never newer.

- *Blast radius:* the gate is off until a human runs its installer and gone when they run it
  with `--remove`. It lives in this repository rather than inside the skill — `npx skills add`
  copies `skills/report-progress/SKILL.md` and nothing else — so installing the pack does not
  install it and cannot.
- *Runtime behavior:* one thing does change without being asked for. A `SessionStart` freshness
  hook installed before this release keeps the command string it was written with, so it keeps
  reporting drift but still cannot carry an `unknown` verdict; re-running
  `install-freshness-hook.mjs` rewrites the entry and is the whole migration. Freshly installed
  `notify` hooks are now synchronous: the session waits for the check, roughly ten seconds cold
  (two requests fenced at five seconds each) and a process spawn when cached. That cost buys a
  report that arrives.
- *What the gate cannot do, stated because over-trusting it is the risk:* it checks the SHAPE
  of a report and never whether anything in it is true — it cannot tell whether `npm test` was
  run, whether `child-7f2` exists, or whether "40s ago" was observed. It acts at most once per
  turn and then stands down, because Claude Code ends a turn after 8 consecutive `Stop` blocks
  and that budget is shared with every other `Stop` hook on the machine. Its marker is keyed by
  session, so a turn that dispatched a subagent and then died without a `Stop` leaves it behind
  and the next turn in that session pays one block for a dispatch it did not make.
- *Dependencies:* none added. `engines.node` remains `>=24`, required to run this repository's
  verification rather than to use the skills.
- *Downstream surfacing:* `README.md` gains an "Optional hooks (adapters)" section,
  `docs/architecture.md` an "Adapters and hooks" boundary, `docs/composition.md` the note that
  the gate carries `agent-lifecycle`'s no-evidence sentence as a shared constant, and
  `CONTRIBUTING.md` the rules for changing anything under `adapters/`. `docs/releases.md`
  carries the reader-facing prose for the tag.

## 0.12.0

**What.** Six new skills, taking the catalogue from seventeen to twenty-three:
`report-progress`, `work-in-external-repo`, `workspace-governance`, `decision-journal`,
`delphi-ground` and `delphi-imagine`; plus two new packages, `agent-journal` and
`workspace-governance`. Also a test-only fix that makes `npm run verify` pass on macOS.

**Why.** Four of these six have been on `main` since before v0.10.0 with no release announcing
them — v0.11.0 was bumped but never tagged, so `workspace-governance`, `decision-journal`,
`delphi-ground` and `delphi-imagine` were installable but unannounced. This release closes that
gap and adds two more.

The two new ones come from an observed failure each. `report-progress` exists because long
agent work fails its reader in one of two ways — silence, or fluent narration that relays a
child agent's "all tests pass" as though the reporter had watched it run — and neither is
visible to the person reading it. `work-in-external-repo` exists because every failure mode of
working in another repository is quiet: a checkout hundreds of commits behind its origin looks
normal from the inside, and two agents sharing one worktree can silently revert each other.

The macOS fix matters for this document's own process. `docs/releases.md` step 3 asks for
`npm run verify` on Node 24+, and thirty-one of seventy-two `workspace-governance` tests had
been failing on every macOS machine since that package landed. CI runs Linux, where `/var` is a
real directory rather than a symlink to `/private/var`, so nothing could see it.

**Impact.** **Additive.** No existing skill's name, description, guidance or contract changed;
no export, flag or return shape changed. **No migration** — existing installs keep working and
existing call sites are unchanged.

- *Blast radius:* anyone who installed from this pack before v0.10.0 gains six skills on their
  next update. Nobody loses one. No skill was removed or renamed, so no local copy becomes a
  removal candidate.
- *Runtime behavior:* unchanged for consumers. The macOS fix touches only `test/` and
  `scripts/verify-package.mjs`; no file under any `src/` changed, and on Linux the fix is the
  identity function (`realpath` of a path with no symlink ancestors returns that same path).
  Contributors on macOS go from a `verify` that cannot pass to one that does.
- *Distribution:* the Skills CLI resolves this repository's default branch, so an update reaches
  users through `npx skills update --global --yes` with no dist-tag to manage. `--agent '*'`
  covers only the agents the installed CLI supports; native plugin, manual-upload and remote
  planes are independent targets with their own freshness.
- *Dependencies:* none added. `engines.node` remains `>=24` — required to run this repository's
  verification, not to use the skills.
- *Downstream surfacing:* `README.md`, `docs/architecture.md` and `docs/composition.md` all
  state the catalogue size and were updated to twenty-three in the same change; a test asserts
  the count so the claim cannot drift.
