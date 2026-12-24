/**
 * test/session-fixture.ts — build a real Session for the current dsh line.
 *
 * dsh `0.2.3-alpha.3` replaced the `Session.create` static factory with
 * construction over writable Session data (`Session.fromData`), and dsh
 * `0.3.0-alpha.1` made `ArraySessionData` bind the `sessionData` service that
 * created it. The real classes are still required here: `appendPluginRecord`
 * commits through a private method, so a structural fake would throw instead
 * of exercising the store.
 *
 * The bound service is only consulted for registered projection states
 * (`getState` / `getStates`). The plugin records exercised by these tests are
 * plain session events, so a detached no-state stub is enough — it must never
 * be a structural fake of `Session` itself.
 */

import { buildSessionHeader, checkSessionLog, SessionId } from '@deepseek-ai/dsh-session'
import { ArraySessionData } from '@deepseek-ai/dsh-session-data'
import type { SessionDataService } from '@deepseek-ai/dsh-session-data'
import { Session } from '@deepseek-ai/dsh-session-store'

/**
 * A service stand-in that reports no registered state. `ArraySessionData`
 * only reaches it from `getState` / `getStates`; the append path never does.
 */
function detachedSessionDataService(): SessionDataService {
  return {
    getState: () => undefined,
    getStates: () => ({}),
  } as unknown as SessionDataService
}

/** Create a detached, writable Session whose id is the supplied string. */
export function createRealSession(id: string): Session {
  const sessionId = SessionId(id)
  const header = buildSessionHeader(sessionId)
  const data = new ArraySessionData(
    checkSessionLog(sessionId, header, undefined, undefined, 'snapshot'),
    detachedSessionDataService(),
  )
  return Session.fromData(data, { mode: 'create' })
}
