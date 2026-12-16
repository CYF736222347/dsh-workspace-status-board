import assert from 'node:assert'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { loadClientBundle } from './load-client.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const clientFile = join(here, '..', 'client.js')

const mod = loadClientBundle(clientFile)
assert.ok(mod.__test__, 'client bundle must expose __test__')

console.log('board.test.mjs: all assertions passed')
