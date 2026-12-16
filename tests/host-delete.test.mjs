import assert from 'node:assert'
import { isSessionId, sessionDirCandidates, isWithin } from '../index.js'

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

console.log('host-delete.test.mjs: all assertions passed')
