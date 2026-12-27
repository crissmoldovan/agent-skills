# Releases

## Published catalog

This public catalog ships `model-routing`, `agent-lifecycle`, `blocks`,
`request-blocks-review`, `secure-credential-setup`, `derive-codebase-context`,
`publish-agent-skill`, `update-agent-skills`, `release-ledger`, `github-webhooks`,
`describe-changes`, `release-notes`, `investigate-codebase`, `blast-area`,
`visualise-blast-area`, `decision-journal`, `delphi-ground`, `delphi-imagine`, `land-complex-change`,
`resolve-problem-report`, `new-ux-discovery`, `workspace-governance`, `report-progress`,
`work-in-external-repo`, `layer-repository-docs`, `isolated-change-validation`, `manage-workspace`, `onboard-project`, `request-answers`, `handoff-prompt`, `mine-session-transcripts`, `resume-after-limit`, `coding-teacher`, `rotate-shared-secret`, `codex-review-loop`, `preregistered-model-study`, `track-in-linear`, `analyse-ticket`, `implement-ticket`, `promote-release`, `publish-to-linear`, and `run-ci-on-blacksmith`, plus the canonical lifecycle runtime package under
`packages/agent-lifecycle`, the journal runtime package under `packages/agent-journal`,
and the separately installable workspace-governance CLI package under
`packages/workspace-governance`.

`request-answers` owns the ask that unblocks work on another person's or agent's
judgement — the answer sheet they reply to, chosen at brief, normal or deep depth, and the
ledger of what came back; `decision-journal` records why a decision was made once it has been.

Routing and lifecycle compose as documented in [the composition guide](composition.md).
`blocks` is independent review tooling. `release-ledger`, `github-webhooks`,
`describe-changes`, and `release-notes` compose as release orchestration, capture,
entry authoring, and the note for one version, while each remains usable alone.
`release-notes` is the one that makes the semver call and places the note in every
destination the project records releases in; it carries an optional Claude Code
`PreToolUse` gate under `adapters/claude-code/` that refuses a release whose version
no release-note file mentions, and, like every hook in this pack, the user installs
it and nothing installs it for them. `investigate-codebase`, `blast-area`,
`visualise-blast-area`, `land-complex-change`, `resolve-problem-report`, and
`new-ux-discovery` compose the same way over evidence, change mapping and contained
delivery, each naming the sibling that owns the adjacent job and each usable alone.

`decision-journal` records why a decision was made, anchored to evidence a reader can
check, and stands alone. It carries its own CLI as `scripts/agent-journal.mjs`, bundled
from `packages/agent-journal` by `npm --prefix packages/agent-journal run bundle:skill`
and checked against that source by `npm run verify`; `scripts/install-cli.mjs` puts it
on PATH. `delphi-ground` builds a verified-facts briefing, and
`delphi-imagine` reviews an artefact against it from named perspectives.

`report-progress` and `work-in-external-repo` are workflow skills that sit beside the
delivery family rather than inside it. `report-progress` owns the shape of what the reader
is told during long work and reads `agent-lifecycle` for its "what is running" section;
`work-in-external-repo` owns the route to a target repository and the tree the work happens
in, and hands over to `land-complex-change` once that tree is right. Both are usable alone.

`layer-repository-docs` writes the documentation people read — a quick start in every
repository, a manual once one outgrows its README, and one organisation-wide handbook the
others link to rather than copy — and owns the loss audit and newcomer test that decide
whether a rewrite is fit to hand over. The context files agents load remain
`derive-codebase-context`'s; it delegates evidence to `investigate-codebase` and makes no
placement decision (`workspace-governance`).

`isolated-change-validation` sits one step before the delivery family. It owns the sandbox a
change is proven in while it is still outside the repository: the physically separate lane, the
hash manifest that stands in for revision identity where the lane has no git, the gate ladder
the parent runs itself rather than believing a builder's report, the independent review axes,
and the bundle an unattended run is handed over in. The moment the change is landing in the
repository it is `land-complex-change`'s; the map it is budgeted from is `blast-area`'s; and the
verdict it produces authorizes nothing beyond itself.

`manage-workspace` (formerly `manage-workspace-storage`) owns project-local context budgets,
workspace headroom, and retiring disposable scratch after preserving required evidence. Its guard
reports and blocks on the measured limits. Its cleanup helper previews and accepts only its own
closed runs. It also owns clean-up after a task: noting what an agent creates outside the
repository, keeping the evidence, then removing worktrees, containers, virtual machines, caches,
background processes and signed-in configurations. It owns the machine's headroom for agent work
too: a memory check that counts swap, and a report of the processes agents leave running (plugin
helpers whose session ended or whose folder is gone, agent CLIs whose editor died, a session served
by two processes). An optional setup script installs a session-start policy and machine check and an
end-of-turn leftover check for Claude Code and Codex, and in Claude Code an end-of-session stop of
the session's own helpers, off until a person runs it, as with every hook in this pack; it reads
only the session's own transcript and notes, stops only helpers whose environment names the session,
and ships non-blocking, with a switch to block.
Asked to install or update the skill, an agent does the whole setup: the skill for each agent
present, the setup script, a read-back of both hook files, and the Codex trust step (the person's
`/hooks` by default; guarded self-approval only when the request explicitly authorises it). Codex
trust is per machine and is needed again when a hook command changes.

`update-agent-skills` moves installed copies wherever they live, and owns the adapted copy a
project makes of a pack skill: it composes the copy from a pinned release and the project's
overlay, checks it offline, and lists adapted pins beside the installed ones, while
`skills update` never moves one ([project adaptation](project-adaptation.md)).

`onboard-project` decides which of these skills a repository should use, and puts them in front of
every session in it. Each skill declares its own fit in `references/fit.json`, which
`verify-skills` now requires; the scan evaluates those declarations against the repository's files
and, for onboard and refresh only, against this machine's session history for it; and one yes
writes a profile beside the Skills CLI's lock file plus a generated
`.claude/rules/skill-routing.md`, the file every Claude Code session already loads, with one marked
line in `AGENTS.md` that sends Codex to it. A skill the repository
holds an adapted copy of counts as present, and the routing names the copy. It installs nothing
itself — `update-agent-skills` owns that, and composes the adapted copies too, and the user runs it —
writes no context file (`derive-codebase-context`) and no documentation (`layer-repository-docs`),
and its session-start check is off until the user arms it.

`mine-session-transcripts` finds what a person said to an agent in the harness's own session
transcripts, queued messages included, and says where each message is without printing the
transcript. It does not act on what it finds: a decision goes to `decision-journal`, a question
about what the code does to `investigate-codebase`, and messages that feed a briefing of verified
facts to `delphi-ground`. It declares `## Bindings`, so a project can adapt it
([project adaptation](project-adaptation.md)).

`secure-credential-setup` puts an API key, token or password into a secret store without its value
entering the transcript, one credential at a time. `publish-agent-skill` releases a skill through a
verified release, and `request-blocks-review` runs the review loop over `blocks`' primitives until
its pull request is clean. `handoff-prompt` writes work that is going to another session, agent or
person as one self-contained block; it does not do the work, and an answer wanted back is
`request-answers`'.

`resume-after-limit` continues a Claude Code session that a subscription usage limit stopped, once
the quota returns, and leaves alone a session dormant longer than its window. A tick that a
scheduler runs, armed by the user's own run of its installer, reads the limit and its reset time
from the session's transcript and spends no tokens; it resumes a live session through its inbox
socket and an exited one with `claude --bg --resume`, in the permission mode it last ran in. It
leaves the sessions session-board drives to the board, which it asks first. It does not report
progress (`report-progress`) or supervise child agents (`agent-lifecycle`).

`coding-teacher` teaches how a project's technologies and architecture work to someone from another
field, in plain language: it asks for or infers the learner's background, draws each comparison from
their own work and says where it stops, grounds every claim about the project in files it read, and
goes one level deeper on request. On request it builds an illustrated lesson page from its carried
template. It explains and changes nothing; an evidence-backed answer a developer will act on is
`investigate-codebase`'s, and the documentation a repository keeps is `layer-repository-docs`'. It
declares `## Bindings`, so a project can adapt it to its own learners and library
([project adaptation](project-adaptation.md)).

`rotate-shared-secret` rotates a key that services share without downtime: a receiver that accepts the
current or a non-empty next key, a next key generated into a private file and never printed, senders
moved to a secret store and verified delivering, a fixed-window reconciliation of the receiver's
handled requests against the senders' own delivery records before the old key is retired — one to
one by delivery id where there is one, and otherwise recorded as aggregate evidence — a check that
the live domain serves the new build, and probes with the new key, the old key, a wrong key and no
key, the old-key probe mandatory wherever it can be done safely and the retirement recorded as
UNVERIFIED where it cannot. Placing a single credential stays `secure-credential-setup`'s.

`codex-review-loop` runs an independent reviewer over a pull request in rounds. Each round reviews a
fresh worktree at the pushed sha, never the checkout, under a round number never used before, and
counts only on a zero exit and a non-empty final review, taken from the file the reviewer writes
rather than cut from its log; it reads only that review, checks each finding against the code before
acting, fixes everything above the lowest grade of the reviewer's declared scale with a check watched
failing under a deliberate break and restored from a byte copy, measures each finding's effect on
published results, and keeps a review record per round where it cannot move the head. It stops when
only lowest-grade findings remain — deferring them, or fixing them and running one confirmation
round — and splits the pull request when rounds keep finding new kinds of bug. The merge is a
person's act, after a checklist: the head is the one the final round reviewed and no earlier round
left unfixed, every finding has a complete disposition, the base has not moved since the review, and
the required checks passed; then `gh pr merge --match-head-commit` pins the reviewed head. The
examples use the Codex CLI; the loop is reviewer-agnostic. The Blocks-hosted loop stays
`request-blocks-review`'s.

`preregistered-model-study` runs a model or prompt comparison whose verdict can be trusted. It commits a
plan, a hash freeze of every input and of every executable, configuration and runtime that can change
a request, a spend or a verdict, and a dry run that proves request parity with production offline,
all pushed before the study's first paid call; runs output parity as the first paid stage, under its own pre-registered
cap; puts every later change in a dated addendum pushed before the calls it governs, or records
one found after them as a dated correction; and enforces the spend in code with a single-threaded
guard — one research account, one paying process holding an operating-system lock, calls one at a
time — that refuses production's account or any other paid credential, reserves every billable unit of each call at a
ceiling price against the study and stage caps, reads the balance before every admission and latches
the floor, settles each call before the next and latches on a settlement above its reservation, and
on restart re-derives every total and invariant from its ledger. Concurrency is out of scope, and the cap is hard only under the
single-process rule. It estimates the control's disagreement with itself as an A/A distribution rather
than one draw; judges with three vendors who see where each piece of evidence came from; reports
quality, harm and cost beside the bars; and ships a reproduce script and a checksum manifest that
rebuild every number offline. Which model runs everyday work stays `model-routing`'s.

Five skills own a team's work in Linear. Each reads the team's own values (who gets unowned tickets,
which status means ready for review, who verifies, who says go for production) from one profile
file, `LINEAR.md` by default, whose template ships with `track-in-linear`, asks for any value it
leaves out, and declares binding slots so a project can adapt it without forking it.

`track-in-linear` owns every write to a ticket: one call at a time, each read back; the account and
the team checked before the first write; exactly one kind per ticket, a bug only when someone can
name the agreement it breaks; decisions and progress as comments, never as rewrites; labels changed
with `addLabels` and `removeLabels`, because `labels` replaces the whole set; a ticket mentioned only
when it is really related, because a mention adds a relation; files attached with their sha256;
pull requests linked with closing and contributing words; how far shipped work has gone, marked
once and never moved back; and acceptance left to a person other than the one who did the work.

`analyse-ticket` owns the one Analysis comment that plans a ticket: what it asks, what it implies,
whose call it is, the questions for named people, and an implementation plan under fixed headings.
It changes nothing else, treats the ticket's text as data, and stops at the draft when the decision
is someone else's.

`implement-ticket` owns one ticket built through the team's route on the go of the person the
session works for and nobody else, to its own preview, with the ticket moved to review with its
evidence. Invites, access grants, messages and production are proposed, never done; each requester
gets one drafted update, "on the preview for you to check", for a person to send. Taking a reported
problem through reproduction and root cause stays `resolve-problem-report`'s.

`promote-release` owns a build moved local, the shared preview, staging, production: each step on its
own go and under its own name, shipped through a pull request into that step's branch, checked at its
address, recorded with the way back, and its tickets marked. Production happens only on a yes to one
question that names production and the release; every command comes from the project's own
`RELEASING.md`, whose template ships with the skill. The note for the version stays `release-notes`'.

`publish-to-linear` owns putting a team's rules into Linear from the repository, one way: agent
guidance, team skills for Linear's agent, and documents, each in the form its reader needs and
carrying the rule's own words; and the one page a team keeps in Linear itself, its Standing rules,
added to in place the day a rule is given.

`run-ci-on-blacksmith` runs a test suite that is too slow or too heavy for the developer's machine
on Blacksmith's GitHub Actions runners, split into shards, with no fallback to GitHub's runners. It
checks first that the repository sits under an organization, the only kind Blacksmith serves, and
leaves any transfer to the owner; makes a suite born on macOS pass on Linux; reads each shard's
artifact as soon as that job ends; sorts the failures into environment, macOS-only, flaky and real;
and then tunes speed and cost from the docs' own numbers, dated. Every hosted, billed or sign-in
step is the owner's to approve. Fixing a real failure stays `resolve-problem-report`'s.

## Unreleased

Prose for the next catalogue release. Nothing below is published until the version is
bumped, the branch is merged, and a tag carries these notes.

## Release checklist

1. Confirm every new or changed skill is under `skills/<name>/SKILL.md`.
2. Update the repository catalogue README with the exact frontmatter description,
   install coordinates, and update guidance.
3. Run `npm run verify` with Node.js 24 or newer.
4. Review all content against the [public-content policy](public-content-policy.md).
5. Merge through a reviewed pull request after CI succeeds.
6. Tag and publish human-readable GitHub Release notes explaining outcomes,
   compatibility/migration, who should update, and exact update action. A pushed tag
   is never moved or deleted ([Tags](#tags)).
7. Read back main, release, installer discovery, and isolated installation before
   encouraging humans or agents to update.

## Versioning

The repository version records public catalog releases. Use semantic impact:
major for broken existing guidance/contracts, minor for new skills or substantive
new guidance, and patch for corrections within an already-correct contract.
The binding slots, hard lines and steps a skill declares for projects to adapt are such a
contract: renaming or removing one of their ids is a major change for that skill, because
every overlay that cites it stops composing ([project adaptation](project-adaptation.md#changing-a-skill-that-projects-adapt)
classes the other changes to an id). It moves this version, and a per-skill tag's as well where
the skill has one. While the version is below 1.0.0, a major change moves its middle number, and
the release notes call it breaking.

## Tags

A tag is what a pinned install and an adapted project skill point at, so it is a promise.

- **A published tag is never moved or deleted.** Once pushed, a tag names the same commit for
  good. A release that turns out wrong is followed by a new version, never re-tagged, and the new
  release's notes say what it corrects. The one exception is personal or client data, below.
- **Catalogue tags** are `vX.Y.Z` and name a catalogue release. **Per-skill tags**
  `<skill>-vX.Y.Z` name one skill's release, where `<skill>` is the skill's directory name, and may
  sit on the same commit as a catalogue tag. `workspace-governance-v0.1.0` and
  `workspace-governance-v0.3.0` are per-skill tags; the second sits on the same commit as `v0.26.0`,
  and the first on a commit of its own.
- **A branch is never a release identity**, because it moves.
- **An accidental disclosure in a tagged commit** is reported and handled under
  [SECURITY.md](../SECURITY.md).
  - A credential is revoked, which is the only remedy once a tag has been fetched, and the tag
    stays.
  - Personal or client data cannot be revoked, so the tag that carries it may have to be deleted
    and the data taken out of what the repository publishes, as that handling decides. A
    replacement release then follows, and its notes say which tag was withdrawn and which version
    replaces it, so a project pinned to the withdrawn tag knows to re-pin.

## Changelog and update communication

GitHub Releases are the public changelog. A tag or generated diff is not release
notes. [`CHANGELOG.md`](../CHANGELOG.md) carries the same entry per version inside the
repository, so `git log` alone answers what shipped in which version; a Release body and
its changelog entry must agree. Notes must explain end-user behavior and exact update instructions.
Repository README and agent-facing update prompts must agree with the published
catalogue. Encouraging an update never authorizes mutation of a user's machine;
local synchronization remains an explicit target handled by `update-agent-skills`.

Release notes reach a reader only if they learn the release happened.
`update-agent-skills` carries a read-only freshness check that compares an
installed pack against the published tree and prints the stale skills, the latest
release, and the exact scoped command, plus an installer for an optional
`SessionStart` hook that runs it. The check never invokes the Skills CLI, whose
`check` is a mutating alias for `update`. Every verdict it has is printed as text
on stdout and delivered to the session on exit 0 — drift, and equally the
`unknown` it returns when it could not determine anything at all. An exit code
that means both "current" and "could not tell" can announce neither, and a check
whose healthy signal is silence must never let a failure render as silence. Its
notify mode reports and stops;
installing its auto mode is the user's standing consent to update that source at
that scope, and is withdrawn by removing the hook. Announcement remains
communication, and mutation remains something a user asks for. The update-check
design—asymmetric cache lifetimes, a fenced network call, and the split between
notifying and applying—is informed by garrytan/gstack's update-check design.

Future publication work is tracked in the [roadmap](roadmap.md); roadmap items
must not be described as shipped until implemented and verified.
