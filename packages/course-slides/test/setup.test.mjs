// The Slidev setup hooks that hold logic: the runner wrapper (in either order of the addons' setups) and the Mermaid
// classDef recolouring. Node runs the .ts files as they are (type stripping).
import { test } from 'node:test'
import assert from 'node:assert/strict'

globalThis.document ??= { createElement: () => ({ className: '' }) }
const { default: setup, trimTraceback, wrapRunners } = await import('../setup/code-runners.ts')
const { recolourClassDefs } = await import('../setup/transformers.ts')

const raw = async (code) => () => [{ text: `ran ${code}` }]
// Slidev's loop: each setup's result Object.assign()ed into one map (client/setup/code-runners.ts)
async function slidev(setups) {
  const runners = { js: () => {} }
  for (const s of setups) Object.assign(runners, await s(runners))
  return runners
}
const pythonRunner = () => ({ python: raw, py: raw })

for (const [name, order] of [['after', [pythonRunner, setup]], ['before', [setup, pythonRunner]]]) {
  test(`the python runner is wrapped when this setup runs ${name} the runner's`, async () => {
    const runners = await slidev(order)
    assert.notEqual(runners.python, raw)
    assert.equal(runners.python, runners.py)
    const out = (await runners.python('1', {}))()
    assert.deepEqual(out[0], { text: 'ran 1' })
    assert.equal(out[1].element.className, 'slidev-python-figures')
    assert.equal(document.pyodideMplTarget, out[1].element)
  })
}

test('no python runner: nothing is added', async () => {
  const runners = await slidev([setup])
  assert.equal(runners.python, undefined)
  wrapRunners(runners)
  assert.deepEqual(Object.keys(runners).filter((k) => runners[k]), ['js'])
})

test('a deck that sets its own python runner later gets it wrapped too', async () => {
  const mine = async () => () => [{ text: 'mine' }]
  const runners = await slidev([pythonRunner, setup, () => ({ python: mine })])
  assert.deepEqual((await runners.python('x', {}))()[0], { text: 'mine' })
})

test('tracebacks: Pyodide\'s own frames and the PythonError prefix dropped, no empty rows under the message', () => {
  const red = (text) => ({ text, class: 'text-red' })
  const out = trimTraceback([
    red('PythonError: Traceback (most recent call last):'),
    red('  File "/lib/python3.12/site-packages/_pyodide/_base.py", line 597, in eval_code_async'),
    red('    await CodeRunner('),
    red('  File "<exec>", line 1, in <module>'),
    red('ZeroDivisionError: division by zero'),
    red(''),
  ])
  assert.deepEqual(out.map((o) => o.text), ['Traceback (most recent call last):', '  File "<exec>", line 1, in <module>', 'ZeroDivisionError: division by zero'])
})

test('mermaid: the semantic classDefs lose fill, stroke and color; others are left', () => {
  assert.equal(recolourClassDefs('  classDef input fill:#123,stroke:#456,color:#fff,font-size:12px;'), '  classDef input font-size:12px;')
  assert.equal(recolourClassDefs('classDef check,warn fill:#000'), 'classDef check,warn stroke-width:1px')
  assert.equal(recolourClassDefs('classDef box fill:none,stroke:#fff'), 'classDef box fill:none,stroke:#fff')
})
