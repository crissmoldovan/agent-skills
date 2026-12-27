/**
 * What is wrong with a skill's header (its YAML frontmatter) for the two programs this catalogue is
 * read in, so that a skill only one of them can use is never published.
 *
 * Measured by loading faulty headers in both, on Codex 0.170.0 (`skills/list` of `codex app-server`)
 * and Claude Code 2.1.355 (the commands its `initialize` request returns):
 *
 * - Codex refuses the whole skill when the block does not open on the first line or never closes,
 *   when it is not YAML, when `description` is missing, empty or not a string, when `name` is over 64
 *   characters, and when `metadata` is not a map or its `short-description` is not a string.
 * - Claude Code refuses none of these. It offers the skill with what it could read, so a header that
 *   is not YAML, or a `description` that is not a string, leaves it with the first line of the body as
 *   its description, and nothing says so.
 *
 * There is no YAML parser here (the check has no dependency), so this accepts a subset that both
 * parsers read the same way, and refuses the rest, valid YAML or not. Keys outside the Agent Skills
 * specification are refused because each program ignores the other's: `context`, `paths` or
 * `disable-model-invocation` would make one skill behave in two ways.
 */
const SPECIFIED = ['name', 'description', 'license', 'compatibility', 'metadata', 'allowed-tools'];
// The frontmatter of two skills' own releases (CONTRIBUTING, "What every skill carries"). Both
// programs ignore these three keys.
const OWN_RELEASE = {
  'agent-lifecycle': ['version', 'author'],
  'workspace-governance': ['version', 'author', 'platforms'],
};
const STRINGS = new Set(['name', 'description', 'license', 'compatibility', 'allowed-tools']);
// Claude Code loads neither outside a plugin: the first is its own, and it keeps the folder name of the second.
const RESERVED = /^(?:anthropic-skills|synced)(?::|$)/i;
const NOT_A_STRING = /^(?:y|n|yes|no|on|off|true|false|null|~|[-+]?[.\d][\d_.,:eExXa-fA-F+-]*)$/i;
const BLOCK_SCALAR = /^[>|][+-]?$/;

/** Whether an inline value is a string to both parsers: quoted and closed, or plain and unambiguous. */
function isInlineString(value) {
  if (value.startsWith('"')) return /^"(?:[^"\\]|\\["\\/nt])+"$/.test(value);
  if (value.startsWith("'")) return /^'(?:[^']|'')+'$/.test(value);
  return /^[^\s\-?:,[\]{}#&*!|>'"%@`]/.test(value) && !/:(?:\s|$)|\s#/.test(value) && !NOT_A_STRING.test(value);
}

/** Whether an inline value is a string or a list of plain words on one line (`[linux, darwin]`, `[]`). */
const isInlineValue = (value) => isInlineString(value) || /^[\w.-]+$/.test(value) || /^\[(?:[\w.-]+(?:, ?[\w.-]+)*)?\]$/.test(value);

/** The problems in a SKILL.md's header, each a sentence; empty when both programs load it as written. */
export function headerProblems(source, name) {
  if (!source.startsWith('---\n')) return ['the header must open with --- on the first line'];
  const all = source.slice(4).split('\n');
  const close = all.findIndex((line) => line.trim() === '---');
  if (close < 0) return ['the header must close with ---'];
  if (all[close] !== '---') return ['the header must close with --- alone at the start of its line'];
  const lines = all.slice(0, close);
  const problems = [];
  if (RESERVED.test(name)) problems.push(`the name ${name} is reserved by Claude Code`);
  const hidden = lines.findIndex((line) => /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/.test(line));
  if (hidden >= 0) problems.push(`header line ${hidden + 2} holds a tab, a control character or an invisible one`);

  const allowed = new Set([...SPECIFIED, ...(OWN_RELEASE[name] ?? [])]);
  const blank = (line) => /^ *(?:#.*)?$/.test(line);
  const seen = new Set();
  for (let at = 0; at < lines.length;) {
    let end = at + 1;
    while (end < lines.length && (lines[end].trim() === '' || lines[end].startsWith(' '))) end += 1;
    const line = lines[at];
    const block = lines.slice(at + 1, end);
    at = end;
    if (blank(line)) {
      if (block.some((inner) => !blank(inner))) problems.push('the header has an indented line under no key');
      continue;
    }
    const entry = line.match(/^([A-Za-z][\w-]*):(?: +(.*?))? *$/);
    if (!entry) {
      problems.push(`a header line is not \`key: value\`: ${line.slice(0, 60)}`);
      continue;
    }
    const [, key, value = ''] = entry;
    if (seen.has(key)) problems.push(`${key} is given twice`);
    seen.add(key);
    if (!allowed.has(key)) {
      problems.push(`${key} is not a key of the Agent Skills specification, so only one program may act on it`);
      continue;
    }
    if (key === 'metadata') {
      const problem = metadataProblem(value, block.filter((inner) => !blank(inner)));
      if (problem) problems.push(problem);
    } else if (BLOCK_SCALAR.test(value)) {
      if (!block.some((inner) => inner.trim() !== '')) problems.push(`${key} is empty`);
    } else if (block.some((inner) => !blank(inner))) {
      problems.push(`${key} must be a string on its own line, or a block scalar`);
    } else if (STRINGS.has(key) ? !isInlineString(value) : !isInlineValue(value)) {
      problems.push(`${key} must be a string both programs read: not empty, and in closed double quotes when it holds a colon, a quote or a #`);
    }
  }
  if (!seen.has('description')) problems.push('description is missing');
  return problems;
}

/** `metadata` is a map in block form, one key per line; a value may itself be such a map. */
function metadataProblem(value, block) {
  const form = 'metadata must be a map, one key per line, never a string: Codex skips a skill whose metadata is a string';
  if (value !== '' && !value.startsWith('#')) return form;
  if (block.length === 0) return form;
  const base = block[0].match(/^ */)[0].length;
  const open = [base];
  let deeper = false; // the last key had no value, so the next line may open a map under it
  const seen = new Map();
  for (const line of block) {
    const entry = line.match(/^( +)([A-Za-z][\w.-]*):(?: +(.*?))? *$/);
    if (!entry) return form;
    const [, indent, key, raw = ''] = entry;
    const depth = indent.length;
    if (depth > open.at(-1)) {
      if (!deeper) return form;
      open.push(depth);
      seen.set(depth, new Set());
    } else {
      while (open.length && depth < open.at(-1)) open.pop();
      if (open.at(-1) !== depth) return form;
    }
    if (!seen.has(depth)) seen.set(depth, new Set());
    if (seen.get(depth).has(key)) return `metadata gives ${key} twice`;
    seen.get(depth).add(key);
    const inner = raw.startsWith('#') ? '' : raw.replace(/^((?:"[^"]*"|'[^']*'|[^"'#]*?)) +#.*$/, '$1');
    if (inner !== '' && !isInlineValue(inner)) return `metadata's ${key} must be a plain or quoted value on its own line`;
    if (key === 'short-description' && depth === base && !isInlineString(inner)) return 'metadata\'s short-description must be a string: Codex skips a skill where it is a map';
    deeper = inner === '';
  }
  return null;
}
