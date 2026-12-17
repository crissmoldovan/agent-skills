# Results, cost and agents

How to read a sharded run while it is still going, what Blacksmith costs, what makes it faster and
cheaper, and how an agent can reach it. Prices, labels and features are as of December 2026; check
the docs. Every hosted, billed or sign-in step here is the owner's to approve.

## Reading results

GitHub serves a run's logs only after every job has finished. A run with one slow shard holds back
the logs of the seven that finished. Artifacts are different: each job's uploaded artifact can be
downloaded as soon as that job ends.

```bash
# The run's artifacts so far: id, name, size.
gh api repos/<org>/<repo>/actions/runs/<run-id>/artifacts \
  --jq '.artifacts[] | [.id, .name, .size_in_bytes] | @tsv'

# One shard's artifact, into the scratch folder.
gh api repos/<org>/<repo>/actions/artifacts/<artifact-id>/zip > "$SCRATCH/<name>.zip"
unzip -o "$SCRATCH/<name>.zip" -d "$SCRATCH/<name>"
```

Which jobs have ended: `gh run view <run-id> --repo <org>/<repo> --json jobs --jq '.jobs[] |
[.name, .status, .conclusion] | @tsv'`.

### Sorting the failures

Group the failures by spec file and first error line: one group per cause, not per test. Then sort
each group into one kind:

| Kind | What it looks like | What to do |
|---|---|---|
| **Environment** | Many files fail the same way: a browser that will not start, a tool not found, a missing tag | Fix the workflow, rerun |
| **macOS-only** | The test reads memory or swap, launchd, `ps` process names, an app at a Mac path, or asserts a program is installed on "this Mac" | Skip on other platforms, with the reason |
| **Flaky** | Time wording, short timeouts; passes on a rerun or on another shard | Note it with file and line; don't widen the timeout blindly |
| **Real** | Reproduces, and is none of the above | Fix the code, through `resolve-problem-report` |

Fix the environment kind first: one workflow change often clears dozens of failures, and what is
left is easier to read.

## Sizes and prices

List prices per minute, as of December 2026; check the docs. Ubuntu 24.04 labels shown; Ubuntu
26.04 labels end in `2604` instead, and ARM labels end in `-arm`.

| Runner | Memory (x64) | x64 list price | ARM list price |
|---|---|---|---|
| `blacksmith-2vcpu-ubuntu-2404` | 8 GB | $0.004 | $0.0025 |
| `blacksmith-4vcpu-ubuntu-2404` | 16 GB | $0.008 | $0.005 |
| `blacksmith-8vcpu-ubuntu-2404` | 32 GB | $0.016 | $0.01 |
| `blacksmith-16vcpu-ubuntu-2404` | 64 GB | $0.032 | $0.02 |
| `blacksmith-32vcpu-ubuntu-2404` | 128 GB | $0.064 | $0.04 |

ARM runners have less memory: 6, 12, 24, 48 and 96 GB.

**The free allowance** is 3,000 x64 2-vCPU minutes a month per organization. Bigger runners use it
faster in proportion to their vCPUs: a 4-vCPU minute counts as 2, an 8-vCPU minute as 4. An ARM
minute counts at 0.625 of the x64 rate for its size.

**Concurrency is unlimited.** Blacksmith does not cap how many jobs run at once, so more shards cost
little more than each job's setup time (checkout, install, browser download). Eight shards of 20
minutes bill the same runner minutes as one job of 160, plus eight setups.

## Making it faster

### A measured example

One Node suite, about 660 spec files (170 of them drive a headless browser against a server the test
starts), run three times from the same commit on `blacksmith-4vcpu-ubuntu-2404`:

| Setup | Runner-minutes | Slowest shard |
|---|---|---|
| 8 shards, one file at a time | 280 | 91 min (hit the job limit) |
| 16 shards, one file at a time | 211 (15 shards) | 24 min |
| **16 shards, three files at a time** (chosen) | **100** (15 shards) | **11 min** |

- Doubling the shards cut the wall time by more than half, and the runner-minutes too: the 91-minute
  shard held one heavy file that also hung.
- Three files at a time on 4 vCPUs halved the minutes again, with no new failures. The browser tests
  did not contend at three; measure before going higher.
- One shard hung in all three runs, until the job's limit: a test that waits forever on Linux. A
  per-test limit (`--test-timeout=600000`, 10 minutes) and a job limit of 30 minutes (the slowest
  shard's 11, with room for a slow setup) make a hang cost minutes, not an hour and a half. Then find the test
  and sort it with the failures.

- **The slowest shard sets the wall time.** Balance shards by measured time, or raise the shard
  count. Splitting by file count alone leaves one shard with the heavy files.
- **A bigger runner helps only if the suite uses it.** A 4-vCPU runner at `--test-concurrency=1` is
  mostly idle. Raise the runner's size and the suite's concurrency together, and test it on one run
  first, because browser tests can contend for CPU and ports.
- **Actions cache is automatic.** `actions/cache` and the `setup-*` actions' cache options use
  Blacksmith's colocated cache with no change.
- **`useblacksmith/checkout@v1`** replaces `actions/checkout` and keeps a git mirror on a sticky
  disk, so a large repository is not cloned from scratch on every shard. Its storage is billed per
  GB-month.
- **Sticky disks** (`useblacksmith/stickydisk@v1`) keep a large directory, such as `node_modules`,
  between jobs. Billed per GB-month.
- **Machine images** (beta, on request from the dashboard) preinstall browsers and toolchains, so
  each shard stops downloading them. The owner requests access.
- **Job selection** (`useblacksmith/select@v1`, beta) skips a whole job that already passed on the
  same files. For shards, read its `stable-shards` input first.
- **Test selection** runs only the tests a change reaches, for Vitest, Jest and Mocha only, not
  `node:test`.

## Making it cheaper

- **Flex scheduling** (`;scheduling=flex` after the label, 40% off) starts within 24 hours when the
  fleet has room. It suits nightly runs, not checks someone waits on. Its limit is 8 hours a job.
- **Rightsizing.** The job's CPU and memory metrics show an oversized runner. Move it down a size
  only after a run shows the time does not grow.
- **The "CI optimizations" cards** at app.blacksmith.sh/optimize, including "Tune CI parallelism",
  each start a billed [code]smith run that opens a pull request, and repeat weekly. They are the
  owner's to switch on.
- **Spend limits.** In Settings › Spend limits, under GitHub Actions, a limit set to "Block new
  work" stops new jobs at the amount, with an alert added at 80%. New limits only notify until that
  is set. Recommend one to the owner; they set it.

## Test analytics

Blacksmith's test analytics read any JUnit XML file a job writes, with no upload step. For Node's
runner, in the workflow's matrix:

```bash
node --test --test-shard=${{ matrix.shard }}/${{ strategy.job-total }} \
  --test-reporter=spec --test-reporter-destination=stdout \
  --test-reporter=junit --test-reporter-destination=out/junit-${{ matrix.shard }}.xml
```

## Agents and Blacksmith

Each of these signs in or changes the agent's setup, so each needs the owner's word first. Never
read or copy the CLI's saved credentials, and never put a token value in a file, a command or the
chat.

- **The CLI.** Installed with `curl -fsSL https://get.blacksmith.sh | sh`, signed in with
  `blacksmith auth login` in a browser. Then `blacksmith jobs list`, `blacksmith jobs logs <job-id>`,
  `blacksmith jobs tests <job-id>`, `blacksmith logs`, `blacksmith usage`, and `blacksmith jobs
  diagnose rightsize` for runner-size advice. It updates itself on every run unless
  `BLACKSMITH_DISABLE_AUTO_UPDATE=1` is set.
- **The hosted MCP server** at `https://mcp.blacksmith.sh/mcp`, signed in with OAuth as **Read
  only** or **Read and write**. It reads jobs, logs, tests, spend and rightsizing advice; it does
  not run CI jobs. Read and write adds deleting caches and starting billed runs and sessions.
  Recommend **Read only**.
- **Testbox.** `blacksmith testbox init` writes a setup-only workflow for the repository, then
  `blacksmith testbox warmup <workflow>`, `blacksmith testbox run --id <id> "<command>"` and
  `blacksmith testbox stop --id <id>`. It runs local changes on CI hardware, which suits a machine
  that cannot run the suite itself. It mirrors the local working tree to the runner, so check what
  that tree holds first. It is billed per minute, with a 30-minute idle timeout: stop it when done.
