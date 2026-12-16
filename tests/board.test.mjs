import assert from 'node:assert'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { loadClientBundle } from './load-client.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const clientFile = join(here, '..', 'client.js')

const mod = loadClientBundle(clientFile)
assert.ok(mod.__test__, 'client bundle must expose __test__')

const workspaces = {
  items: [
    { workspaceId: 'w1', title: 'Alpha', path: 'C:\\a', sessionIds: ['s1'] },
    { workspaceId: 'w2', title: 'Beta', path: 'C:\\b', sessionIds: ['s2'] },
  ],
  archivedSessionIds: [],
}
const sessions = {
  byId: {
    s1: { id: 's1', title: 'Task One', updatedAt: 100, origin: 'user' },
    s2: { id: 's2', title: 'Task Two', updatedAt: 200, origin: 'user' },
  },
  ids: ['s1', 's2'],
  projectionsBySession: {},
}
const statuses = new Map()
const archivedSet = new Set(['w2'])

const buildModel = mod.__test__.buildModel
const filterRows = mod.__test__.filterRows

const normal = buildModel(workspaces, sessions, statuses, archivedSet, false)
assert.equal(normal.length, 1, 'archived workspace must be excluded when includeArchived=false')

const searched = buildModel(workspaces, sessions, statuses, archivedSet, true)
assert.equal(searched.length, 2, 'archived workspace must be included when includeArchived=true')
const beta = searched.find((row) => row.workspaceId === 'w2')
assert.equal(beta.archived, true, 'archived row must carry archived:true')
const alpha = searched.find((row) => row.workspaceId === 'w1')
assert.notEqual(alpha.archived, true, 'normal row must not be flagged archived')

const hits = filterRows(searched, 'beta', (key) => key)
assert.equal(hits.length, 1)
assert.equal(hits[0].workspaceId, 'w2')
assert.equal(hits[0].archived, true, 'search hits keep the archived flag')

const findResurrected = mod.__test__.findResurrectedWorkspaces
assert.equal(typeof findResurrected, 'function', 'findResurrectedWorkspaces must be exported')

const snapshots = { w1: { sessionIds: ['s1'], at: 1 } }
const unchanged = new Map([['w1', ['s1']]])
assert.deepEqual(findResurrected(new Set(['w1']), snapshots, unchanged), [], 'no new session must not unarchive')

const grown = new Map([['w1', ['s1', 's2']]])
assert.deepEqual(findResurrected(new Set(['w1']), snapshots, grown), ['w1'], 'a new session must unarchive')

const noSnapshot = new Map([['w2', ['s9']]])
assert.deepEqual(findResurrected(new Set(['w2']), {}, noSnapshot), [], 'missing snapshot must not unarchive')

const touched = new Map([['w1', ['s1']]])
assert.deepEqual(findResurrected(new Set(['w1']), { w1: { sessionIds: ['s1'], at: 1 } }, touched), [], 'pre-existing sessions must not trigger')

const collectIds = mod.__test__.workspaceSessionIds
assert.equal(typeof collectIds, 'function', 'workspaceSessionIds must be exported')
const mixedWorkspaces = {
  items: [
    { workspaceId: 'w3', title: 'Gamma', path: 'C:\\c', sessionIds: ['s1', 's2', 's3'] },
  ],
  archivedSessionIds: ['s3'],
}
assert.deepEqual(collectIds(mixedWorkspaces, 'w3'), ['s1', 's2', 's3'], 'snapshot must use every registry session id')
assert.deepEqual(collectIds(mixedWorkspaces, 'nope'), [])

const fullSnapshot = { w3: { sessionIds: ['s1', 's2', 's3'], at: 1 } }
assert.deepEqual(findResurrected(new Set(['w3']), fullSnapshot, new Map([['w3', ['s1', 's2', 's3']]])), [], 'a full snapshot must not self-unarchive')

console.log('board.test.mjs: all assertions passed')
