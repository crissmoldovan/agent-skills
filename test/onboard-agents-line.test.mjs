import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { chmod, lstat, mkdir, readFile, rm, stat, symlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { tempDir } from './helpers/temp-dir.mjs';
import { AGENTS_LINE, readAgentsLine, withAgentsLine, withoutAgentsLine } from '../skills/onboard-project/scripts/agents-line.mjs';

const cli = fileURLToPath(new URL('../skills/onboard-project/scripts/onboard.mjs', import.meta.url));

function run(args, home) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [cli, ...args], { env: { ...process.env, HOME: home, USERPROFILE: home }, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => { stdout += chunk; });
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    child.on('close', (status) => resolve({ status, stdout, stderr }));
  });
}

/** A repository whose origin owner takes committed files, or does not. */
async function fixture({ committed = true, agents = null } = {}) {
  const repo = await tempDir('agents-line-');
  const home = await tempDir('agents-line-home-');
  await writeFile(path.join(repo, 'package.json'), JSON.stringify({ name: 'a-repo', version: '1.0.0' }));
  await mkdir(path.join(repo, '.git'), { recursive: true });
  await writeFile(path.join(repo, '.git', 'config'), '[remote "origin"]\n\turl = https://github.com/an-owner/a-repo.git\n');
  await mkdir(path.join(home, '.agents'), { recursive: true });
  if (committed) await writeFile(path.join(home, '.agents', 'onboard-project.json'), JSON.stringify({ commitOwners: ['an-owner'] }));
  const file = path.join(repo, 'AGENTS.md');
  if (agents !== null) await writeFile(file, agents);
  const cmd = (command, ...args) => run([command, '--repo', repo, ...args], home);
  const plan = async (...args) => JSON.parse((await cmd('plan', '--json', ...args)).stdout);
  const row = async (...args) => (await plan(...args)).rows.find((entry) => entry.path === 'AGENTS.md');
  const profile = async () => JSON.parse(await readFile(path.join(repo, 'skills-profile.json'), 'utf8'));
  return { repo, home, file, cmd, plan, row, profile, text: () => readFile(file, 'utf8') };
}

test('the line is one line, names the routing file, and carries its own mark', () => {
  assert.equal(AGENTS_LINE.split('\n').length, 1);
  assert.match(AGENTS_LINE, /`\.claude\/rules\/skill-routing\.md`/);
  assert.match(AGENTS_LINE, /<!-- onboard-project: skill routing -->$/);
});

// Codex cuts a long AGENTS.md at the end, and another tool may own a marked block anywhere in it, so
// the line goes to the top: under the title when the file opens with one, else before everything.
test('adding the line and taking it away gives back the same bytes, whatever the file opens with', () => {
  for (const [why, before, after] of [
    ['a title', '# Guide\n\nText.\n', `# Guide\n\n${AGENTS_LINE}\n\nText.\n`],
    ['a title with no blank line under it', '# Guide\nText.\n', `${AGENTS_LINE}\n\n# Guide\nText.\n`],
    ['a block another tool manages', '<!-- BEGIN TOOL (managed; do not edit; checksum=1) -->\n# Tool\n\nx\n<!-- END TOOL -->\n', `${AGENTS_LINE}\n\n<!-- BEGIN TOOL (managed; do not edit; checksum=1) -->\n# Tool\n\nx\n<!-- END TOOL -->\n`],
    ['frontmatter', '---\na: b\n---\n\nText.\n', `---\na: b\n---\n\n${AGENTS_LINE}\n\nText.\n`],
    ['no final line ending', 'Text.', `${AGENTS_LINE}\n\nText.`],
    ['Windows line endings', '# Guide\r\n\r\nText.\r\n', `# Guide\r\n\r\n${AGENTS_LINE}\r\n\r\nText.\r\n`],
    ['a byte order mark', '\ufeff# Guide\n\nText.\n', `\ufeff# Guide\n\n${AGENTS_LINE}\n\nText.\n`],
    ['a byte order mark and no title', '\ufeffText.\n', `\ufeff${AGENTS_LINE}\n\nText.\n`],
    ['a title and nothing else', '# Guide\n', `${AGENTS_LINE}\n\n# Guide\n`],
  ]) {
    assert.equal(withAgentsLine(before), after, why);
    assert.equal(withAgentsLine(after), after, `${why}: added twice`);
    assert.equal(withoutAgentsLine(after), before, `${why}: not given back`);
  }
  assert.equal(withAgentsLine(''), `${AGENTS_LINE}\n`);
  assert.equal(withoutAgentsLine(`${AGENTS_LINE}\n`), '');
  const older = 'Intro.\n\nAn older wording. <!-- onboard-project: skill routing -->\n\nMore.\n';
  assert.equal(withAgentsLine(older), `Intro.\n\n${AGENTS_LINE}\n\nMore.\n`, 'a line somebody moved stays where they put it');
  const mixed = 'One.\nTwo.\r\nThree.\n';
  assert.equal(withoutAgentsLine(withAgentsLine(mixed)), mixed, 'mixed line endings');
  const around = `One.\nOld. <!-- onboard-project: skill routing -->\nTwo.\r\nThree.\n`;
  assert.equal(withAgentsLine(around), `One.\n${AGENTS_LINE}\nTwo.\r\nThree.\n`, 'text around the line was lost');
  assert.equal(withoutAgentsLine(around), 'One.\nTwo.\r\nThree.\n');
  assert.equal(withoutAgentsLine('No line here.\n'), 'No line here.\n');
});

test('a committed placement shows the line in the change list, writes it on the yes, and keeps the rest', async () => {
  const f = await fixture({ agents: '# Guide\n\nText.\n' });
  await chmod(f.file, 0o664);
  const row = await f.row();
  assert.equal(row.kind, '~');
  assert.match(row.undo, /--no-agents-line/);
  assert.deepEqual(row.diff, { removed: [], added: [AGENTS_LINE] });
  const shown = await f.cmd('apply');
  assert.ok(shown.stdout.includes(`adds:    ${AGENTS_LINE}`));
  assert.equal(await f.text(), '# Guide\n\nText.\n', 'written without a yes');

  const applied = await f.cmd('apply', '--yes');
  assert.equal(applied.status, 0, applied.stderr);
  assert.match(applied.stdout, /^written: AGENTS\.md$/m);
  assert.equal(await f.text(), `# Guide\n\n${AGENTS_LINE}\n\nText.\n`);
  assert.equal((await stat(f.file)).mode & 0o777, 0o664, 'the file mode changed');
  assert.equal((await f.profile()).agentsLine, true);

  assert.equal((await f.row()).where, 'unchanged');
  const again = await f.cmd('apply', '--yes');
  assert.doesNotMatch(again.stdout, /written: AGENTS\.md/);
  assert.equal(await f.text(), `# Guide\n\n${AGENTS_LINE}\n\nText.\n`);
});

test('a repository with no AGENTS.md gets one holding the line, and the undo removes the file', async () => {
  const f = await fixture();
  assert.match((await f.row()).where, /a new file/);
  await writeFile(path.join(f.repo, 'CLAUDE.md'), '# C\n');
  assert.match((await f.row()).where, /CLAUDE\.md/, 'a Codex set to fall back to CLAUDE.md would stop reading it');
  await f.cmd('apply', '--yes');
  assert.equal(await f.text(), `${AGENTS_LINE}\n`);
  await f.cmd('apply', '--no-agents-line', '--yes');
  assert.equal(existsSync(f.file), false);
  assert.equal(await readFile(path.join(f.repo, 'CLAUDE.md'), 'utf8'), '# C\n');
});

test('a no is remembered, takes the line away, and can be taken back', async () => {
  const f = await fixture({ agents: '# Guide\n\nText.\n' });
  await f.cmd('apply', '--yes');
  assert.deepEqual((await f.row('--no-agents-line')).diff, { removed: [AGENTS_LINE], added: [] });
  await f.cmd('apply', '--no-agents-line', '--yes');
  assert.equal(await f.text(), '# Guide\n\nText.\n');
  assert.equal((await f.profile()).agentsLine, false);
  assert.equal(await f.row(), undefined, 'offered again after a no');
  await f.cmd('apply', '--yes');
  assert.equal(await f.text(), '# Guide\n\nText.\n');
  await f.cmd('apply', '--agents-line', '--yes');
  assert.ok((await f.text()).includes(AGENTS_LINE));
  assert.equal((await run(['apply', '--repo', f.repo, '--agents-line', '--no-agents-line'], f.home)).status, 1);
});

test('a file the line cannot safely go in is left alone, and the plan says why', async () => {
  const generated = '<!-- Generated from docs/agent-context/. Do not edit.\n     Run: npm run context -->\n# Guide\n';
  const cases = [
    ['generated', async (f) => writeFile(f.file, generated), /generated.*source/is],
    ['a link', async (f) => { await writeFile(path.join(f.repo, 'CLAUDE.md'), '# C\n'); await symlink('CLAUDE.md', f.file); }, /link/],
    ['overridden', async (f) => { await writeFile(f.file, '# G\n'); await writeFile(path.join(f.repo, 'AGENTS.override.md'), '# O\n'); }, /AGENTS\.override\.md/],
    ['not text', async (f) => writeFile(f.file, Buffer.from([0x23, 0x20, 0xff, 0xfe, 0x0a])), /UTF-8/],
    ['a folder', async (f) => mkdir(f.file), /not a file/],
  ];
  for (const [why, arrange, says] of cases) {
    const f = await fixture();
    await arrange(f);
    const kept = (await lstat(f.file)).isFile() ? await readFile(f.file) : null;
    const plan = await f.plan();
    assert.equal(plan.rows.some((row) => row.path === 'AGENTS.md'), false, why);
    assert.match(plan.codexNote, says, why);
    const applied = await f.cmd('apply', '--yes');
    assert.equal(applied.status, 0, why);
    assert.match((await f.cmd('plan')).stdout, /^Codex: /m, why);
    if (kept) assert.deepEqual(await readFile(f.file), kept, why);
    assert.equal((await f.profile()).agentsLine, undefined, why);
    assert.equal((await f.cmd('check')).stdout.includes('AGENTS.md'), false, `${why}: the check nags`);
  }
  const f = await fixture();
  await writeFile(path.join(f.repo, 'CLAUDE.md'), '# C\n');
  await symlink('CLAUDE.md', f.file);
  await f.cmd('apply', '--yes');
  assert.ok((await lstat(f.file)).isSymbolicLink());
  assert.equal(await readFile(path.join(f.repo, 'CLAUDE.md'), 'utf8'), '# C\n', 'CLAUDE.md was edited through the link');
});

test('a local placement never touches AGENTS.md, which everyone who clones the repository shares', async () => {
  const f = await fixture({ committed: false, agents: '# Guide\n\nText.\n' });
  const plan = await f.plan('--agents-line');
  assert.equal(plan.placement, 'local');
  assert.equal(plan.rows.some((row) => row.path === 'AGENTS.md'), false);
  assert.match(plan.codexNote, /local/);
  await f.cmd('apply', '--agents-line', '--yes');
  assert.equal(await f.text(), '# Guide\n\nText.\n');
});

test('the check speaks when the line it wrote is gone or changed, and only then', async () => {
  const f = await fixture({ agents: '# Guide\n\nText.\n' });
  await f.cmd('apply', '--yes');
  await writeFile(path.join(f.repo, 'skills-lock.json'), JSON.stringify({ version: 1, skills: Object.fromEntries(Object.keys((await f.profile()).skills).map((name) => [name, {}])) }));
  await f.cmd('apply', '--yes');
  assert.equal((await f.cmd('check')).stdout, '');
  await writeFile(f.file, '# Guide\n\nText.\n');
  assert.match((await f.cmd('check')).stdout, /AGENTS\.md/);
  await rm(f.file);
  assert.match((await f.cmd('check')).stdout, /AGENTS\.md/);

  // A profile written before 1.2.0 knows of no line: the upgrade itself is not news.
  await writeFile(f.file, '# Guide\n\nText.\n');
  const { agentsLine, ...older } = await f.profile();
  assert.equal(agentsLine, true);
  await writeFile(path.join(f.repo, 'skills-profile.json'), JSON.stringify(older));
  assert.equal((await f.cmd('check')).stdout, '');
});

// `derive-codebase-context` fits a repository that has an AGENTS.md. One this skill made to hold its
// line is no evidence of that, or the check would call the repository changed right after the apply.
test('an AGENTS.md that holds only the line is not evidence, so the check stays quiet after creating it', async () => {
  const f = await fixture();
  await writeFile(path.join(f.repo, 'CLAUDE.md'), '# C\n');
  const before = await f.plan();
  await f.cmd('apply', '--yes');
  await writeFile(path.join(f.repo, 'skills-lock.json'), JSON.stringify({ version: 1, skills: Object.fromEntries(Object.keys((await f.profile()).skills).map((name) => [name, {}])) }));
  assert.equal((await f.cmd('check')).stdout, '');
  const after = await f.plan();
  assert.deepEqual(after.profile.evidence, before.profile.evidence);
  assert.equal(after.rows.some((row) => row.name === 'derive-codebase-context'), before.rows.some((row) => row.name === 'derive-codebase-context'));
  await writeFile(f.file, `${await f.text()}\n# Now a real guide\n`);
  assert.match((await f.cmd('check')).stdout, /evidence for derive-codebase-context/);
});

test('readAgentsLine says absent, present or stale without writing', async () => {
  const f = await fixture({ agents: 'Text.\n' });
  assert.equal(readAgentsLine(f.repo).state, 'absent');
  await writeFile(f.file, `${AGENTS_LINE}\n`);
  assert.equal(readAgentsLine(f.repo).state, 'present');
  await writeFile(f.file, 'Old. <!-- onboard-project: skill routing -->\n');
  assert.equal(readAgentsLine(f.repo).state, 'stale');
});
