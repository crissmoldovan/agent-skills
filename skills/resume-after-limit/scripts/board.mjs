/**
 * One owner of resumes. Session-board continues the sessions it drives after a limit itself, in
 * their own permission mode, and answers one read-only question, with no auth:
 *
 *   GET <url>/api/resumes/owner?session=<id>  ->  { "owner": "board", "mode": "<mode>" } | { "owner": null }
 *
 * The tick asks it before it resumes anything, and leaves the session alone when the answer is
 * "board". Any other outcome — refused, timed out, an error status, not JSON, `owner: null` — is no
 * answer, and the tick goes on as it would without a board. The board may not be running at all.
 *
 * The url must be on this machine (127.0.0.1, ::1 or localhost), so a session id never leaves it;
 * any other url is refused and the board is not asked. A redirect is refused for the same reason.
 */
import { SESSION_ID } from './state.mjs';

export const BOARD_TIMEOUT_MS = 2000;
export const OWNER_ROUTE = '/api/resumes/owner';

const LOOPBACK_HOSTS = new Set(['127.0.0.1', '[::1]', 'localhost']);

/** The url's origin when it is plain http(s) on this machine, or null. */
export function loopbackUrl(url) {
  if (typeof url !== 'string' || !url) return null;
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
  if (parsed.username || parsed.password) return null;
  return LOOPBACK_HOSTS.has(parsed.hostname.toLowerCase()) ? parsed.origin : null;
}

/** Whether a tick asks the board, from the config: a url off this machine turns asking off. */
export function boardSetting(config) {
  const board = config?.board ?? {};
  const url = typeof board.url === 'string' ? board.url : '';
  const refused = board.ask === true && !loopbackUrl(url);
  return { ask: board.ask === true && !refused, url, refused };
}

/**
 * Ask the board who resumes a session. Resolves `{ owner: 'board', mode }` or `{ owner: null,
 * reason? }`; never throws.
 */
export async function askBoard(sessionId, { url, fetchImpl = globalThis.fetch, timeoutMs = BOARD_TIMEOUT_MS } = {}) {
  const origin = loopbackUrl(url);
  if (!origin) return { owner: null, reason: 'not-loopback' };
  if (!SESSION_ID.test(String(sessionId ?? ''))) return { owner: null, reason: 'bad-session-id' };
  const target = new URL(OWNER_ROUTE, origin);
  target.searchParams.set('session', sessionId);
  try {
    const response = await fetchImpl(target, { headers: { accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(timeoutMs) });
    if (!response.ok) return { owner: null, reason: `http-${response.status}` };
    const body = JSON.parse(await response.text());
    if (body?.owner !== 'board') return { owner: null };
    return { owner: 'board', mode: typeof body.mode === 'string' ? body.mode.slice(0, 40) : null };
  } catch (error) {
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError') return { owner: null, reason: 'timeout' };
    if (error instanceof SyntaxError) return { owner: null, reason: 'not-json' };
    return { owner: null, reason: 'unreachable' };
  }
}
