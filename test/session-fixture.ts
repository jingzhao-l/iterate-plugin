/**
 * test/session-fixture.ts — build a real Session for the current dsh line.
 *
 * dsh `0.2.3-alpha.3` replaced the `Session.create` static factory with
 * construction over writable Session data (`Session.fromData`). The real class
 * is still required here: `appendPluginRecord` commits through a private
 * method, so a structural fake would throw instead of exercising the store.
 */

import { buildSessionHeader, checkSessionLog, SessionId } from '@deepseek-ai/dsh-session'
import { ArraySessionData } from '@deepseek-ai/dsh-session-data'
import { Session } from '@deepseek-ai/dsh-session-store'

/** Create a detached, writable Session whose id is the supplied string. */
export function createRealSession(id: string): Session {
  const sessionId = SessionId(id)
  const header = buildSessionHeader(sessionId)
  const data = new ArraySessionData(checkSessionLog(sessionId, header, undefined, undefined, 'snapshot'))
  return Session.fromData(data, { mode: 'create' })
}
