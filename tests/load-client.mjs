import { readFileSync } from 'node:fs'
import vm from 'node:vm'

export function loadClientBundle(file) {
  let captured = null
  const sandbox = {
    window: {
      __ModuleLoader__: {
        load: (mod) => { captured = mod },
      },
    },
    console,
    setTimeout,
    clearTimeout,
    Math,
    Date,
    Set,
    Map,
    Array,
    Object,
    Error,
    String,
    Number,
    Boolean,
    JSON,
    Promise,
  }
  vm.createContext(sandbox)
  vm.runInContext(readFileSync(file, 'utf8'), sandbox, { filename: file })
  if (captured === null) throw new Error('window.__ModuleLoader__.load was not called')
  const require = (name) => (name === 'react' ? { createElement: () => null } : {})
  return captured.factory(require)
}
