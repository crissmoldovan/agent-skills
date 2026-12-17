import assert from 'node:assert/strict';
import test from 'node:test';
import { assertCatalogueShape, fenced, prerequisiteItems, procedureSteps, readSkill, section } from './helpers/skill-contract.mjs';

const name = 'run-ci-on-blacksmith';
const loaded = readSkill(name);
const { skill, read, fit } = loaded;
const workflow = read('references/workflow.md');
const results = read('references/results-cost-and-agents.md');
const flat = (text) => text.replace(/\s+/g, ' ');

const PROCEDURE_ORDER = [
  /^1\. \*\*Check that the repository can use Blacksmith/,
  /^2\. \*\*Measure the suite and choose the shards/,
  /^3\. \*\*Write the sharded workflow/,
  /^4\. \*\*Run a trial on a new branch/,
  /^5\. \*\*Read each shard's results as soon as it ends/,
  /^6\. \*\*Sort the failures, and fix each kind where it belongs/,
  /^7\. \*\*Make it faster and cheaper/,
  /^8\. \*\*Record the run, and clean up/,
];

test('run-ci-on-blacksmith carries the catalogue shape', () => {
  assertCatalogueShape(name, loaded);
  assert.equal(fit.kind, 'signals');
});

test('the procedure runs its eight acts in order', () => {
  const steps = procedureSteps(skill);
  assert.equal(steps.length, PROCEDURE_ORDER.length, `expected ${PROCEDURE_ORDER.length} steps, found ${steps.length}`);
  PROCEDURE_ORDER.forEach((pattern, index) => assert.match(steps[index], pattern, `step ${index + 1} is not the expected act`));
});

test('organizations only: a transfer is the owner\'s call, never a copy, and the app must be installed', () => {
  const text = flat(skill);
  assert.match(text, /Blacksmith serves GitHub organizations only/);
  assert.match(text, /never make a copy repository/);
  assert.match(text, /Repoint the local remotes/);
  assert.match(text, /hard-coded `<owner>\/<repo>` strings/);
  assert.match(text, /Jobs queue forever without it/);
});

test('the workflow shards with fail-fast off, a concurrency group, a timeout, artifacts always, and no GitHub fallback', () => {
  const yaml = fenced(workflow, 'yaml').join('\n');
  assert.match(yaml, /fail-fast: false/);
  assert.match(yaml, /cancel-in-progress: true/);
  assert.match(yaml, /timeout-minutes: \d+/);
  assert.match(yaml, /if: always\(\)/);
  assert.match(yaml, /runs-on: \$\{\{ vars\.SUITE_RUNNER \|\| 'blacksmith-4vcpu-ubuntu-2404' \}\}/);
  assert.match(yaml, /--test-shard=\$\{\{ matrix\.shard \}\}\/\$\{\{ strategy\.job-total \}\}/);
  assert.match(yaml, /fetch-depth: 0/);
  assert.doesNotMatch(yaml, /ubuntu-latest/, 'the workflow falls back to a GitHub-hosted runner');
  assert.match(flat(skill), /push experiments to a new branch name/);
});

test('the AppArmor fix is conditional on the sysctl file, and macOS paths are found on PATH', () => {
  const text = flat(workflow);
  assert.match(text, /if \[ -e \/proc\/sys\/kernel\/apparmor_restrict_unprivileged_userns \]; then sudo sysctl -w kernel\.apparmor_restrict_unprivileged_userns=0; fi/);
  assert.match(text, /Blacksmith's machines have no such file/);
  assert.match(text, /`\/usr\/sbin\/lsof`/);
  assert.match(text, /find the tool on `PATH`/);
  assert.match(flat(skill), /skip on other platforms/);
  assert.match(flat(skill), /don't widen timeouts blindly/);
});

test('results are read per shard from artifacts, and failures are sorted into four kinds', () => {
  const text = flat(skill + results);
  assert.match(text, /GitHub serves a run's logs only after every job has finished/);
  assert.match(text, /gh api repos\/<org>\/<repo>\/actions\/runs\/<run-id>\/artifacts/);
  assert.match(text, /gh api repos\/<org>\/<repo>\/actions\/artifacts\/<artifact-id>\/zip/);
  for (const kind of ['environment', 'macOS-only', 'flaky', 'real']) assert.match(text, new RegExp(`\\*\\*${kind}\\*\\*`, 'i'));
});

test('prices are the docs\' numbers, dated, with the 2-vCPU free allowance', () => {
  const text = flat(results);
  assert.match(flat(skill), /as of December 2026; check the docs/);
  assert.match(text, /as of December 2026; check the docs/);
  for (const price of ['$0.004', '$0.008', '$0.016', '$0.032', '$0.064', '$0.0025', '$0.005', '$0.01', '$0.02', '$0.04']) {
    assert.ok(results.includes(price), `missing list price ${price}`);
  }
  assert.match(text, /3,000 x64 2-vCPU minutes/);
  assert.match(text, /a 4-vCPU minute counts as 2/);
  assert.match(text, /;scheduling=flex/);
  assert.match(text, /40% off/);
  assert.match(text, /useblacksmith\/checkout@v1/);
  assert.match(text, /useblacksmith\/select@v1/);
  assert.match(text, /Vitest, Jest and Mocha/);
  assert.match(text, /not `node:test`/);
  assert.match(text, /--test-reporter=junit --test-reporter-destination=out\/junit-\$\{\{ matrix\.shard \}\}\.xml/);
  assert.match(text, /Block new work/);
});

test('every hosted, billed or sign-in step is the owner\'s, and no token appears', () => {
  const text = flat(skill + results);
  assert.match(text, /curl -fsSL https:\/\/get\.blacksmith\.sh \| sh/);
  assert.match(text, /https:\/\/mcp\.blacksmith\.sh\/mcp/);
  assert.match(text, /Recommend \*\*Read only\*\*/);
  assert.match(text, /blacksmith testbox init/);
  assert.match(text, /30-minute idle timeout/);
  assert.match(text, /app\.blacksmith\.sh\/optimize/);
  assert.match(text, /the owner's to switch on/);
  assert.match(text, /owner's to approve/);
  for (const source of [skill, workflow, results]) {
    assert.doesNotMatch(source, /Bearer [A-Za-z0-9]{12,}/, 'a token value in an example');
    assert.doesNotMatch(source, /gh[pousr]_[A-Za-z0-9_]{10,}/, 'a GitHub token in an example');
  }
});

test('the data point names no project and no organization', () => {
  const text = flat(skill);
  assert.match(text, /330-file Node suite with headless Chrome/);
  assert.match(text, /more than 4 hours/);
  assert.match(text, /17–31 minutes a shard/);
  assert.match(text, /About 98% passed/);
});

test('every prerequisite and step ends on a completion clause', () => {
  for (const item of [...prerequisiteItems(skill), ...procedureSteps(skill)]) assert.match(item, /\*\*Complete when:\*\*/);
  assert.ok(section(skill, 'Usage Examples').includes('```'));
});
