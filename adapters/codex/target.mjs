/**
 * WHERE A CODEX HOOK GOES, AND WHAT THE USER STILL HAS TO DO.
 *
 * Codex reads `hooks.json` in its own folder, in the shape Claude Code's settings file uses for hooks:
 * the same events, matchers, commands, payload fields and answers for the four hooks this pack
 * installs (OBSERVED on Codex 0.180.0, `../NOTES.md`, addendum of 2026-12-27). So each installer
 * writes one or the other from the same code, and `--agent codex` chooses.
 *
 * The difference a user meets is trust: Codex runs a hook only once a person has approved it, keeps
 * that approval by the hook's position and content, and says nothing in the session about one that
 * is waiting beyond its own review prompt at start-up.
 */
import { homedir } from 'node:os';
import path from 'node:path';

export const AGENTS = Object.freeze(['claude', 'codex']);

export function resolveCodexHooksPath(env = process.env) {
  return path.join(env.CODEX_HOME || path.join(env.HOME || homedir(), '.codex'), 'hooks.json');
}

/** `--agent <name>`, checked. */
export function readAgent(value) {
  if (!AGENTS.includes(value)) throw new Error(`--agent must be one of: ${AGENTS.join(', ')}`);
  return value;
}

export const TRUST_AFTER_INSTALL = [
  '',
  'CODEX DOES NOT RUN THIS UNTIL YOU APPROVE IT. Start codex in a terminal: it says "Hooks need',
  'review". Or type /hooks there and press t. Approve again after any run that changes a command.',
  '',
].join('\n');

export const TRUST_AFTER_REMOVE = 'Codex keeps its approvals by position, so it may ask you to approve the hooks that came after this one again.\n';
