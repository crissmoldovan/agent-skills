---
name: run-ci-on-blacksmith
description: "Run a repository's test suite on Blacksmith's GitHub Actions runners when it is too slow or too heavy for the developer's machine: split it into shards, one runner each, with no fallback to GitHub's runners; make a suite born on macOS pass on Linux; read each shard's results as soon as it ends and sort the failures into environment, macOS-only, flaky and real; then make it faster and cheaper there. Blacksmith serves GitHub organizations only, and every hosted, billed or sign-in step is the owner's to approve. Symptoms: the suite takes hours locally or must run one batch at a time, run the tests on CI, use Blacksmith, the CI on Blacksmith failed, jobs queue forever, why is CI slow, make CI cheaper, let the agent run the tests on CI hardware. Not for fixing a real failure the run finds, which is resolve-problem-report's, or placing a token, which is secure-credential-setup's."
license: MIT
compatibility: "A GitHub repository under an organization, or an owner willing to move it into one; the Blacksmith GitHub App installed on that organization; the GitHub CLI signed in with read access to Actions. Prices, labels and features are as of December 2026; check the docs. Output is a sharded workflow, a sorted list of failures, and the owner's decision on every billed or sign-in step."
metadata:
  group: workflow
  lifecycle: release
  version: "1.0.0"
  author: crissmoldovan
allowed-tools: Read Write Edit Grep Glob Bash
---

# Run the test suite on Blacksmith

Some suites are too slow or too heavy for the machine they were written on. They take hours, or
they must run one batch at a time so the machine stays usable. Blacksmith runs GitHub Actions jobs
on its own machines, with no limit on how many run at once. So the suite can be split into shards,
each on its own runner, and finish in the time of the slowest shard.

Getting there has traps. Blacksmith serves organizations only. A suite written on a Mac fails on
Linux in ways that look like real bugs. GitHub holds a run's logs back until every job ends. And a
bigger runner costs more without running faster unless the suite is told to use it.

This skill moves the suite, reads the results, sorts the failures, and then tunes speed and cost.
Prices, labels and features here are as of December 2026; check the docs.

### What this skill does not own

| The job | Whose it is | What this skill does with it |
|---|---|---|
| Fixing a real failure the suite found | `resolve-problem-report` | Hands over the spec file, the first error line and the shard's log. |
| Placing a token or secret the workflow needs | `secure-credential-setup` | Names the secret; never asks for its value in the chat. |
| Finding every hard-coded owner and repository after a transfer | `investigate-codebase` | Asks it for the search, with its negatives. |
| Removing downloaded artifacts and scratch folders | `manage-workspace` | Lists what it downloaded and where. |
| Telling the owner where the run stands | `report-progress` | Supplies the shards, their times and the sorted failures. |

Install the companions with `npx skills add crissmoldovan/agent-skills`.

## When to Use

- The suite takes hours on the developer's machine, or has to run one batch at a time.
- Someone asks to run the tests on CI, to use Blacksmith, or why the CI on Blacksmith failed.
- Someone asks why CI is slow, or how to make it cheaper.
- An agent should run the suite on CI hardware instead of a laptop that cannot hold it.

Not for a repository that has to stay under a person's account: Blacksmith cannot serve it. Not for
a single failing test once the suite runs: that is a bug to reproduce and fix.

## Prerequisites

1. **The owner, named.** The person who decides about the GitHub organization, billing, and any
   transfer of the repository. Every hosted, billed or sign-in step below is the owner's to approve.
   **Complete when:** you know who the owner is and how to ask them.
2. **The repository's home.** Whether it sits under an organization or under a person's account.
   **Complete when:** `gh repo view <org>/<repo> --json owner` shows the owner's type.
3. **The suite's runner and shape.** The test command, the runner (`node --test`, Vitest, Jest,
   Playwright and so on), how many spec files there are, and how long a local run takes.
   **Complete when:** the command, the runner, the file count and a measured or reported local time
   are written down.
4. **Read access to Actions.** The GitHub CLI signed in with access to the repository's runs and
   artifacts.
   **Complete when:** `gh run list --repo <org>/<repo> --limit 1` answers.
5. **A scratch folder outside the repository** for downloaded artifacts.
   **Complete when:** it exists and is named, so it can be removed at the end.

## Procedure

1. **Check that the repository can use Blacksmith.** Blacksmith serves GitHub organizations only,
   not personal accounts. A repository under a person's account cannot use it. The way out is to
   transfer the repository into an organization. That is the owner's decision: ask, and never make
   a copy repository instead. After a transfer, the old address redirects, but do not rely on it.
   Repoint the local remotes (`git remote set-url origin <new address>`), and search code and tests
   for hard-coded `<owner>/<repo>` strings. Then the owner installs the Blacksmith GitHub App on the
   organization, with access to this repository. Jobs queue forever without it.
   **Complete when:** the repository is under an organization, its remotes point at the new
   address, no stale `<owner>/<repo>` string is left, and the owner confirms the app can see it.

2. **Measure the suite and choose the shards.** Count the spec files and find the slow ones from a
   past run, a local timing, or the file sizes as a last resort. Pick a shard count that brings the
   slowest shard under the time you want. Blacksmith has no limit on concurrent jobs, so more shards
   cost little more than each job's setup time. Use the runner's own sharding: `node --test
   --test-shard=N/M` for Node's runner, `--shard=N/M` for Playwright, Jest or Vitest.
   **Complete when:** the shard count and the reason for it are written down.

3. **Write the sharded workflow.** One job, a matrix of shards, each running its share of the spec
   files on its own runner ([the workflow](references/workflow.md)). It has `fail-fast: false`, so
   one failing shard does not cancel the rest. It has a `concurrency` group per ref with
   `cancel-in-progress: true`, which means a push to the same branch cancels the running trial: push
   experiments to a new branch name. It has `timeout-minutes`. It uploads each shard's log and
   results as an artifact with `if: always()`. It names the runner through a repository variable
   with a Blacksmith default, `${{ vars.SUITE_RUNNER || 'blacksmith-4vcpu-ubuntu-2404' }}`, and no
   fallback to GitHub's runners, so nothing silently runs elsewhere. A suite born on macOS needs the
   Linux fixes in the same file before the first run.
   **Complete when:** the workflow has every one of those parts, and the owner has seen it before it
   is pushed.

4. **Run a trial on a new branch.** Push the workflow on a branch made for the trial, with the
   owner's go: every run bills minutes past the free allowance. Watch that every shard starts within
   a minute. A shard that sits queued means the app cannot see the repository, or the label is
   wrong.
   **Complete when:** every shard has started on a Blacksmith runner, shown by the runner name in
   the job's log.

5. **Read each shard's results as soon as it ends.** GitHub serves a run's logs only after every
   job has finished. Each job's uploaded artifact can be downloaded as soon as that job ends: list
   them with `gh api repos/<org>/<repo>/actions/runs/<run-id>/artifacts`, then fetch one with
   `gh api repos/<org>/<repo>/actions/artifacts/<artifact-id>/zip` into the scratch folder
   ([reading results](references/results-cost-and-agents.md)). Group the failures by spec file and
   first error line.
   **Complete when:** every finished shard's results are downloaded and its failures are grouped.

6. **Sort the failures, and fix each kind where it belongs.** Four kinds:
   - **Environment**: the runner lacks something the suite assumed. Fix the workflow.
   - **macOS-only**: the test reads something only a Mac has: memory and swap readings, launchd,
     process names from `ps`, an app at a Mac path, a program "installed on this Mac". Mark it with
     a skip on other platforms, not left failing.
   - **Flaky**: time-sensitive tests ("12 min ago", 15-second timeouts) that pass on a rerun or on
     another machine. Note them, and don't widen timeouts blindly.
   - **Real**: a failure that reproduces and is not one of the above. Fix the code, through
     `resolve-problem-report`.
   **Complete when:** every failure group has one kind and one action, and the environment and
   macOS-only groups are fixed and rerun.

7. **Make it faster and cheaper.** The slowest shard sets the wall time: balance shards by measured
   time, or raise the shard count. A bigger runner helps only if the suite's own concurrency rises
   with it: a 4-vCPU runner at `--test-concurrency=1` is mostly idle. Try a change on one run first,
   because browser tests can contend. Then look at caching, job and test selection, flex scheduling
   for nightly runs, and spend limits ([speed and cost](references/results-cost-and-agents.md)).
   Anything that signs in, bills, or opens a pull request on its own is the owner's to switch on.
   **Complete when:** each change made is measured against the run before it, and each change left
   for the owner is written down with its price.

8. **Record the run, and clean up.** Write the shard count, the runner label, each shard's time,
   the pass rate, the sorted failures and what is left. Remove the downloaded artifacts and the
   scratch folder.
   **Complete when:** the record is written and nothing downloaded is left outside the repository.

## Usage Examples

```text
Use run-ci-on-blacksmith: our test suite takes four hours on my laptop. Move it to Blacksmith in
eight shards, push the trial to a new branch, and tell me what failed, sorted by kind.
```

```text
The CI on Blacksmith failed on six shards with Chrome errors. Read the shard artifacts, group the
failures by spec file, and tell me which are environment, which are macOS-only, and which are real.
```

```text
Why is our CI slow, and how do we make it cheaper? Show me the slowest shard, what a bigger runner
would cost, and what you would ask me to switch on.
```

```bash
# Results from one shard as soon as it ends, without waiting for the whole run.
gh api repos/<org>/<repo>/actions/runs/<run-id>/artifacts \
  --jq '.artifacts[] | [.id, .name, .size_in_bytes] | @tsv'
gh api repos/<org>/<repo>/actions/artifacts/<artifact-id>/zip > "$SCRATCH/shard-3.zip"
unzip -o "$SCRATCH/shard-3.zip" -d "$SCRATCH/shard-3"
```

## What it looks like

A specimen, not a prompt.

```text
Suite on Blacksmith: 8 shards, blacksmith-4vcpu-ubuntu-2404, trial branch ci/blacksmith-trial-3
Shard times: 17, 19, 22, 23, 24, 26, 29, 31 min (wall time 31 min; locally more than 4 hours)
Passed: about 98%

Failures by kind
  environment  0 left  (Chrome sandbox, /usr/sbin/lsof, git tags: fixed in the workflow)
  macOS-only   9       swap readings, launchd, an app at a Mac path: skipped on Linux
  flaky        2       "12 min ago" wording; a 15 s wait: noted, not widened
  real         3       sent to resolve-problem-report with file, first error line and log

For the owner
  Spend limit: Settings › Spend limits, Block new work, alert at 80%: recommended, not set
  Tune CI parallelism card: starts a billed run that opens a pull request: not switched on
```

**The real data point.** A 330-file Node suite with headless Chrome took more than 4 hours one
batch at a time on a laptop. On 8 Blacksmith 4-vCPU shards it ran in 17–31 minutes a shard. About
98% passed after the three environment fixes: the Chrome sandbox, macOS tool paths, and git tags.

## Pitfalls

- **A personal account.** Blacksmith cannot serve it. Ask the owner about a transfer; a copy
  repository splits issues, history and settings, and is never the answer.
- **The app not installed.** Jobs sit queued with no error. Check the app's access before blaming
  the workflow.
- **A fallback to `ubuntu-latest`.** It hides a broken Blacksmith setup and bills GitHub minutes.
  The runner comes from the variable or the Blacksmith default, nothing else.
- **Two pushes to one branch.** With `cancel-in-progress: true`, the second cancels the first.
  Each trial gets its own branch name.
- **Waiting for the run's logs.** GitHub serves them only when every job is done. Read artifacts
  per shard instead.
- **An unconditional `sysctl`.** On Blacksmith's machines the AppArmor file does not exist, and the
  step fails. Guard it.
- **macOS-only tests left failing.** They bury real failures. Skip them on other platforms, with
  the reason.
- **Timeouts widened to make red go green.** A flaky test on new hardware is information. Note it.
- **A bigger runner at the same concurrency.** It costs more and runs no faster.
- **Flex scheduling on a check someone waits on.** It may start up to 24 hours later.
- **A billed or sign-in step taken without the owner.** The CLI, the MCP server, Testbox, the
  optimization cards, machine images and spend limits are each the owner's to approve.

## Verification

- [ ] The repository is under an organization, the app can see it, and any transfer was the
      owner's decision.
- [ ] Local remotes and hard-coded `<owner>/<repo>` strings point at the current address.
- [ ] The workflow has a shard matrix, `fail-fast: false`, a per-ref `concurrency` group,
      `timeout-minutes`, artifacts uploaded with `if: always()`, and a runner from a variable with
      a Blacksmith default and no GitHub fallback.
- [ ] The AppArmor fix runs only when its file exists; macOS tool paths are linked or found on
      `PATH`; checkout has `fetch-depth: 0` where tests read tags.
- [ ] Every shard started on a Blacksmith runner, and its artifact was read when it ended.
- [ ] Every failure group is sorted into environment, macOS-only, flaky or real, with its action.
- [ ] Each speed or cost change was measured; each owner's decision is written down with its price.
- [ ] Downloaded artifacts and the scratch folder are removed.

## Deeper reading

- [The workflow](references/workflow.md): the sharded workflow, the Linux fixes for a suite born on
  macOS, and JUnit output for test analytics.
- [Results, cost and agents](references/results-cost-and-agents.md): reading artifacts per shard,
  sorting failures, sizes and prices, caching and selection, spend limits, and the CLI, MCP server
  and Testbox.
