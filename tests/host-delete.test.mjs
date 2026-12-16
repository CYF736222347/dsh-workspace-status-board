import assert from 'node:assert'
import { mkdtemp, mkdir, writeFile, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { isSessionId, sessionDirCandidates, isWithin, removeSessions } from '../index.js'

const SID = '3eb421e2-ecb0-44f7-98a8-d3b9d6286ad9'

assert.equal(isSessionId(SID), true)
assert.equal(isSessionId('session-3eb421e2-ecb0-44f7-98a8-d3b9d6286ad9'), false)
assert.equal(isSessionId('../../etc'), false)
assert.equal(isSessionId(''), false)
assert.equal(isSessionId(null), false)

const root = 'C:\\Users\\u\\.dsh\\sessions\\--C-x--'
assert.deepEqual(sessionDirCandidates(root, SID), [
  root + '\\session-' + SID,
  root + '\\' + SID,
])
assert.deepEqual(sessionDirCandidates(root, 'bad/id'), [])

assert.equal(isWithin(root, root + '\\session-' + SID), true)
assert.equal(isWithin(root, root + '\\..\\other'), false)
assert.equal(isWithin(root, 'C:\\Windows'), false)

const exists = async (path) => {
  try {
    await stat(path)
    return true
  } catch {
    return false
  }
}

const home = await mkdtemp(join(tmpdir(), 'wsb-delete-'))
const sessionsRoot = join(home, 'sessions')
const workspaceDir = join(sessionsRoot, '--C-a--')
const targetWithPrefix = join(workspaceDir, 'session-' + SID)
const sibling = join(workspaceDir, 'unrelated')
for (const dir of [targetWithPrefix, sibling]) {
  await mkdir(dir, { recursive: true })
  await writeFile(join(dir, 'keep.txt'), 'x')
}

const first = await removeSessions([SID], home)
assert.deepEqual(first.deleted, [SID], 'session-<uuid> naming is removed')
assert.deepEqual(first.failed, [], 'no failure expected')
assert.equal(await exists(targetWithPrefix), false)
assert.equal(await exists(sibling), true, 'unrelated session dirs survive')
assert.equal(await exists(sessionsRoot), true, 'sessions root survives')
assert.equal(await exists(workspaceDir), true, 'workspace dir survives')

const homeBare = await mkdtemp(join(tmpdir(), 'wsb-delete-bare-'))
const bareRoot = join(homeBare, 'sessions')
const bareWorkspace = join(bareRoot, '--C-b--')
const bareTarget = join(bareWorkspace, SID)
await mkdir(bareTarget, { recursive: true })
const bare = await removeSessions([SID], homeBare)
assert.deepEqual(bare.deleted, [SID], 'bare <uuid> naming is removed')
assert.equal(await exists(bareTarget), false)

const unsafe = await removeSessions(['../../escape'], home)
assert.deepEqual(unsafe.deleted, [], 'non-UUID ids never delete')
assert.deepEqual(unsafe.missing, ['../../escape'])

const absent = await removeSessions(['11111111-1111-1111-1111-111111111111'], home)
assert.deepEqual(absent.deleted, [])
assert.deepEqual(absent.missing, ['11111111-1111-1111-1111-111111111111'])
assert.deepEqual(absent.failed, [])

console.log('host-delete.test.mjs: all assertions passed')
