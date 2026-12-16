/**
 * Host half of the workspace status board.
 *
 * The board itself is a browser-side UI layer; this half exists for one job:
 * permanently deleting Session storage the Client cannot reach. DSH exposes no
 * Session-delete API, so the route below validates a UUID, locates the
 * `session-<id>` / `<id>` directory under `<DSH home>/sessions`, and removes it.
 *
 * Safety: only UUID ids are accepted and only directories that are exact
 * children of a workspace directory are removed.
 */
import { readdir, rm, stat } from 'node:fs/promises'
import { join, resolve, sep } from 'node:path'
import { homedir } from 'node:os'

const DELETE_PATH = '/api/workspace-status-board/delete'
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isSessionId(value) {
  return typeof value === 'string' && UUID_RE.test(value)
}

export function sessionDirCandidates(workspaceDir, sessionId) {
  if (!isSessionId(sessionId)) return []
  return [join(workspaceDir, 'session-' + sessionId), join(workspaceDir, sessionId)]
}

export function isWithin(root, target) {
  const base = resolve(root).toLowerCase()
  const candidate = resolve(target).toLowerCase()
  return candidate === base || candidate.startsWith(base + sep)
}

function dshHome() {
  const configured = process.env.DSH_HOME
  if (typeof configured === 'string' && configured.length > 0) return configured
  return join(homedir(), '.dsh')
}

function reply(body, status) {
  return new Response(JSON.stringify(body), {
    status: status === undefined ? 200 : status,
    headers: { 'content-type': 'application/json' },
  })
}

function failure(code, message, status) {
  return reply({ ok: false, error: { code, message } }, status === undefined ? 400 : status)
}

async function listWorkspaceDirs(sessionsRoot) {
  try {
    const entries = await readdir(sessionsRoot, { withFileTypes: true })
    return entries.filter((entry) => entry.isDirectory()).map((entry) => join(sessionsRoot, entry.name))
  } catch {
    return []
  }
}

async function removeSessions(sessionIds) {
  const sessionsRoot = join(dshHome(), 'sessions')
  const workspaceDirs = await listWorkspaceDirs(sessionsRoot)
  const deleted = []
  const missing = []
  for (const sessionId of sessionIds) {
    if (!isSessionId(sessionId)) {
      missing.push(sessionId)
      continue
    }
    let hit = false
    for (const workspaceDir of workspaceDirs) {
      for (const candidate of sessionDirCandidates(workspaceDir, sessionId)) {
        if (!isWithin(workspaceDir, candidate)) continue
        let info
        try {
          info = await stat(candidate)
        } catch {
          continue
        }
        if (!info.isDirectory()) continue
        try {
          await rm(candidate, { recursive: true, force: true })
          deleted.push(sessionId)
          hit = true
        } catch {
          /* a locked directory surfaces through the missing list below */
        }
        if (hit) break
      }
      if (hit) break
    }
    if (!hit) missing.push(sessionId)
  }
  return { deleted, missing }
}

export function createDeleteHandler() {
  return async (request) => {
    if (request.method !== 'POST') return failure('bad-request', 'POST required', 405)
    const contentType = (request.headers.get('content-type') || '').split(';')[0].trim().toLowerCase()
    if (contentType !== 'application/json') return failure('bad-request', 'content-type must be application/json', 415)
    let payload
    try {
      payload = await request.json()
    } catch {
      return failure('bad-request', 'body is not JSON')
    }
    if (payload === null || typeof payload !== 'object') return failure('bad-request', 'body must be an object')

    let sessionIds = []
    if (payload.kind === 'session') {
      if (!isSessionId(payload.sessionId)) return failure('bad-request', 'sessionId must be a UUID')
      sessionIds = [payload.sessionId]
    } else if (payload.kind === 'workspace') {
      if (!Array.isArray(payload.sessionIds)) return failure('bad-request', 'sessionIds must be an array')
      sessionIds = payload.sessionIds.filter(isSessionId)
      if (sessionIds.length !== payload.sessionIds.length) return failure('bad-request', 'sessionIds must be UUIDs')
    } else {
      return failure('bad-request', 'kind must be session or workspace')
    }

    try {
      const result = await removeSessions(sessionIds)
      return reply({ ok: true, deleted: result.deleted, missing: result.missing })
    } catch (error) {
      const message = error !== null && error !== undefined && typeof error.message === 'string' ? error.message : String(error)
      return failure('internal', message, 500)
    }
  }
}

export function apply(ctx) {
  ctx.inject(['connection'], (scope) => {
    scope.effect(() => scope.connection.fetch.register({
      path: DELETE_PATH,
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: createDeleteHandler(),
    }), 'workspace-status-board: delete route')
  })
}
