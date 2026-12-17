# The workflow

A sharded workflow for a suite run with Node's own runner, and the fixes a suite born on macOS
needs on Linux. Labels and keys are as of December 2026; check the docs.

## The sharded workflow

Each shard runs a share of the spec files on its own runner. Adapt the install and test commands to
the repository; keep every other part.

```yaml
name: suite

on:
  push:
    branches: ['ci/**']
  workflow_dispatch:

concurrency:
  group: suite-${{ github.ref }}
  cancel-in-progress: true

jobs:
  test:
    # A repository variable picks the size; the default is Blacksmith's. There is no fallback to
    # GitHub's runners, so a broken Blacksmith setup queues instead of running elsewhere.
    runs-on: ${{ vars.SUITE_RUNNER || 'blacksmith-4vcpu-ubuntu-2404' }}
    timeout-minutes: 60
    strategy:
      fail-fast: false
      matrix:
        shard: [1, 2, 3, 4, 5, 6, 7, 8]
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0 # tests that read git tags need the whole history

      - uses: actions/setup-node@v4
        with:
          node-version: 24
          cache: npm

      - name: Let Chrome's sandbox start (only where AppArmor restricts it)
        run: |
          if [ -e /proc/sys/kernel/apparmor_restrict_unprivileged_userns ]; then sudo sysctl -w kernel.apparmor_restrict_unprivileged_userns=0; fi

      - name: Tools at macOS paths
        run: |
          [ -e /usr/sbin/lsof ] || sudo ln -s "$(command -v lsof)" /usr/sbin/lsof
          [ -e /bin/ps ] || sudo ln -s "$(command -v ps)" /bin/ps

      - run: npm ci

      - name: Test shard ${{ matrix.shard }}
        run: |
          mkdir -p out
          node --test --test-concurrency=1 \
            --test-shard=${{ matrix.shard }}/${{ strategy.job-total }} \
            --test-reporter=spec --test-reporter-destination=stdout \
            --test-reporter=junit --test-reporter-destination=out/junit-${{ matrix.shard }}.xml \
            2>&1 | tee out/shard-${{ matrix.shard }}.log
          exit "${PIPESTATUS[0]}"

      - uses: actions/upload-artifact@v4
        if: always()
        with:
          name: shard-${{ matrix.shard }}
          path: out/
          retention-days: 7
```

What each part is for:

- **`fail-fast: false`.** One failing shard does not cancel the others, so a run reports every
  failure at once.
- **`concurrency` per ref, `cancel-in-progress: true`.** A new push to the same branch cancels the
  run in progress, which saves minutes. It also cancels a trial you meant to keep: push each
  experiment to a new branch name.
- **`timeout-minutes`.** A hung browser or a test waiting on a port stops at the limit instead of
  billing for hours. Set it to about twice the slowest shard.
- **`if: always()` on the upload.** The artifact is what you read when the shard fails, so it must
  upload when the shard fails.
- **The runner variable.** The owner can change the size from the repository's settings
  (`SUITE_RUNNER`) without a commit. The default is a Blacksmith label, never `ubuntu-latest`.
- **`exit "${PIPESTATUS[0]}"`.** `tee` keeps a log, and this keeps the test runner's exit code
  instead of `tee`'s.
- **`--test-concurrency=1`.** The safe start for a suite that ran one batch at a time. Raise it only
  after a measured run (see speed and cost in the other reference). In the measured example there,
  three files at a time on 4 vCPUs took half the runner-minutes of one at a time.
- **A per-test limit.** Add `--test-timeout=600000` (10 minutes) once a run has shown how long the
  slowest test takes. Without it, one test that waits forever holds its shard until the job's
  limit, and every minute of that is billed.

For another runner, use its own sharding: `npx playwright test --shard=N/M`, `npx jest --shard=N/M`,
`npx vitest run --shard=N/M`. Each writes JUnit XML with its own reporter option.

## A suite born on macOS, on Linux

Each of these was found by a failed run on a real migration.

### Chrome will not start

The error reads "exited before DevTools listened". On GitHub's Ubuntu 24.04 image, Chrome's sandbox
needs unprivileged user namespaces, and AppArmor withholds them. `sudo sysctl -w
kernel.apparmor_restrict_unprivileged_userns=0` fixes it, but only when
`/proc/sys/kernel/apparmor_restrict_unprivileged_userns` exists. Blacksmith's machines have no such
file, and an unconditional `sysctl` fails the step. So the step tests for the file first, as above.
Do not turn Chrome's sandbox off in the code to get past this.

### Tools at macOS paths

Code that calls `/usr/sbin/lsof` or `/bin/ps` by full path fails quietly on Linux, where the tool
sits elsewhere or the call returns nothing useful. Linking them in a setup step, as above, gets the
run going. The better fix is in the code: find the tool on `PATH` (`command -v lsof`, or the
language's own lookup) instead of naming a Mac path.

### Git tags

Tests that read git tags (a version from `git describe`, a changelog check) need `fetch-depth: 0`
on checkout. The default is one commit and no tags, and the test fails as if the tag were missing.

### Tests that are truly macOS-only

Memory and swap readings, launchd, process names read from `ps`, an app found at a Mac path, and
tests that assert a program is installed on "this Mac" cannot pass on Linux. Tell them apart with a
skip on other platforms, with the reason, so they stop hiding real failures:

```js
test('reads swap use from the machine', { skip: process.platform !== 'darwin' && 'macOS only: reads vm.swapusage' }, () => {
  // ...
});
```

### Time-sensitive tests

Wording such as "12 min ago", and timeouts of a few seconds, can flake on a machine with another
speed or clock. Note each one with its file and the line that failed. Don't widen timeouts blindly:
a test that needs a longer wait on new hardware may be telling you about a real race.

## JUnit output for test analytics

Blacksmith's test analytics read any JUnit XML file a job writes, wherever it lands, with no
upload step. Node's runner writes one beside the readable output with two reporters:

```bash
node --test --test-reporter=spec --test-reporter-destination=stdout \
  --test-reporter=junit --test-reporter-destination=out/junit-N.xml
```

In the workflow above, `N` is `${{ matrix.shard }}`.
