/**
 * THE ONE LINE THAT SENDS CODEX TO THE ROUTING FILE.
 *
 * Claude Code loads `.claude/rules/skill-routing.md` by itself. Codex does not: it reads the
 * repository's `AGENTS.md` (observed on Codex 0.170.0 with `codex debug prompt-input`). So this skill
 * adds one line to that file, and only that line is ever its own: it carries a mark, is found by the
 * mark wherever somebody moves it, and taking it away gives the file back byte for byte.
 *
 * WHERE IT GOES. At the top, because Codex cuts a long AGENTS.md at the end (32 KiB by default), and
 * outside every block another tool marks as its own, some of which carry a checksum: under the title
 * when the file opens with one, otherwise before everything.
 *
 * WHERE IT DOES NOT GO. A file a generator writes, because the next run drops the line and its check
 * fails until then; a link, because the text belongs to another file, often CLAUDE.md, which this
 * skill never edits; and an AGENTS.md beside an AGENTS.override.md, which Codex reads instead.
 */
import { chmodSync, lstatSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

export const AGENTS_FILE = 'AGENTS.md';
const OVERRIDE_FILE = 'AGENTS.override.md';
const MARK = '<!-- onboard-project: skill routing -->';
export const AGENTS_LINE = `Before you start, read \`.claude/rules/skill-routing.md\` at the root of this repository: it says which skills this project uses, and when. ${MARK}`;

// The marked line with its own ending and the blank line under it. It matches real lines, never a
// split on one kind of ending: a file that mixes both would otherwise lose text around the line.
const MARKED_LINE = new RegExp(`[^\\r\\n\\ufeff]*${MARK}[^\\r\\n]*(?:\\r?\\n){0,2}`, 'g');

const endingOf = (text) => (text.includes('\r\n') ? '\r\n' : '\n');

/** Where a new line goes: past a byte order mark, frontmatter and a title that has a blank line under it. */
function insertionPoint(text) {
  let at = text.startsWith('\ufeff') ? 1 : 0;
  const frontmatter = text.slice(at).match(/^---\r?\n(?:[^\n]*\n)*?---\r?\n(?:[ \t]*\r?\n)*/);
  if (frontmatter) at += frontmatter[0].length;
  const title = text.slice(at).match(/^# [^\n]*\n\r?\n/);
  if (title && at + title[0].length < text.length) at += title[0].length;
  return at;
}

/** The text with the line in it, once, in today's words. */
export function withAgentsLine(text) {
  const eol = endingOf(text);
  if (text.includes(MARK)) {
    let kept = false;
    return text.replace(MARKED_LINE, (found) => {
      if (kept) return '';
      kept = true;
      return `${AGENTS_LINE}${found.match(/(?:\r?\n)*$/)[0]}`;
    });
  }
  if (text === '') return `${AGENTS_LINE}\n`;
  const at = insertionPoint(text);
  return `${text.slice(0, at)}${AGENTS_LINE}${eol}${eol}${text.slice(at)}`;
}

/** The text without the line, and without the blank line that was added under it. */
export const withoutAgentsLine = (text) => text.replace(MARKED_LINE, '');

function kindOf(path) {
  try {
    const found = lstatSync(path);
    return found.isSymbolicLink() ? 'link' : found.isFile() ? 'file' : 'other';
  } catch {
    return null;
  }
}

/** Says in its first lines that a generator wrote all of it; a tool's own marked block does not count. */
function isGenerated(text) {
  const opening = text.split(/\r?\n/, 5).filter((line) => !/\bBEGIN\b/.test(line)).join('\n');
  return /\bgenerated\b/i.test(opening) && /\bdo not edit\b/i.test(opening);
}

/**
 * What the repository's AGENTS.md says now: `absent`, `present`, `stale` (our mark, other words), or
 * `blocked` with the reason the line cannot go there. `text` is null when there is no file.
 */
export function readAgentsLine(repoRoot) {
  const root = resolve(repoRoot);
  const kind = kindOf(join(root, AGENTS_FILE));
  const blocked = (reason) => ({ state: 'blocked', reason, text: null });
  if (kind === 'link') return blocked('AGENTS.md is a link to another file, which this skill does not edit; add the line there yourself');
  if (kind === 'other') return blocked('AGENTS.md is not a file');
  if (kindOf(join(root, OVERRIDE_FILE))) return blocked('Codex reads AGENTS.override.md here instead of AGENTS.md; add the line there yourself');
  if (kind === null) return { state: 'absent', text: null };
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(readFileSync(join(root, AGENTS_FILE)));
  } catch {
    return blocked('AGENTS.md could not be read as UTF-8 text');
  }
  const lines = text.replace(/^\ufeff/, '').split(/\r?\n/).filter((line) => line.includes(MARK));
  if (lines.length === 0 && isGenerated(text)) return blocked('AGENTS.md is generated, so the next run would drop the line; add it to the source it is generated from');
  if (lines.length === 0) return { state: 'absent', text };
  return { state: lines.length === 1 && lines[0] === AGENTS_LINE ? 'present' : 'stale', text };
}

/** Whether AGENTS.md holds nothing but the line, so that it is this skill's file and nobody's context. */
export function isOwnAgentsFile(repoRoot) {
  const { text } = readAgentsLine(repoRoot);
  return text !== null && text.includes(MARK) && withoutAgentsLine(text).trim() === '';
}

/** Puts the line in (`wanted`) or takes it out, reading the file again first. True when it is so. */
export function writeAgentsLine(repoRoot, wanted) {
  const path = join(resolve(repoRoot), AGENTS_FILE);
  const now = readAgentsLine(repoRoot);
  if (now.state === 'blocked') return false;
  if (now.state === (wanted ? 'present' : 'absent')) return true;
  const next = wanted ? withAgentsLine(now.text ?? '') : withoutAgentsLine(now.text);
  const temporary = `${path}.${process.pid}.tmp`;
  try {
    // A file that held nothing but the line was this skill's own, so it goes with it.
    if (next === '') {
      unlinkSync(path);
      return true;
    }
    writeFileSync(temporary, next);
    if (now.text !== null) chmodSync(temporary, statSync(path).mode & 0o777);
    renameSync(temporary, path);
    return true;
  } catch {
    try {
      unlinkSync(temporary);
    } catch {
      // nothing to clean up
    }
    return false;
  }
}
