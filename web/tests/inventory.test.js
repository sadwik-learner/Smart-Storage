import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import snapshot from '../snapshot.json' with { type: 'json' }
import { calculate, metrics, applyTransactions, alertGroups } from '../src/utils/inventory.js'
import { parseCSV } from '../src/services/data.js'
const state = { edits: {}, orders: {}, limit: 3, lift: 0 }
const { items } = snapshot
// Captured by running the pre-migration calculate() on every snapshot item.
// With new datasets the reference outputs must be reviewed and refreshed.
for (const [lift, digest] of [
  [0, 'bfaa96e6551fd566b3d2d55c5784c7c70b997b76952d504aec0ad70773462625'],
  [40, 'cf6459fa9320dd20d98ee2693116d4883811d0f447d229f791eef803e89a78ad'],
]) {
  test('All original calculations match at ' + lift + '% demand uplift', () => {
    const result = items.map((x) => calculate(x, { ...state, lift }))
    assert.equal(createHash('sha256').update(JSON.stringify(result)).digest('hex'), digest)
  })
}
test('Dashboard, approval and stock cover', () => {
  const rows = items.map((x) => calculate(x, state))
  assert.deepEqual(metrics(rows).map(Math.round), [26476, 13673, 22, 6])
  const x = items.find((x) => x.id === 'S002-P0007')
  assert.equal(calculate(x, state).qty, 815)
  const y = calculate(x, { ...state, orders: { [x.id]: 815 } })
  assert.equal(y.stock, 53)
  assert.equal(y.qty, 0)
  assert.equal(alertGroups([y]).Information.length, 1)
})
test('Transaction batches are atomic and respect available space', () => {
  const x = items.find((x) => x.id === 'S002-P0007')
  const batch = (text) =>
    applyTransactions(state, items, parseCSV('store,product,type,units\n' + text))
  assert.throws(() => batch('S002,P0007,sale,2\nS002,P0007,sale,52'))
  assert.throws(() => batch('S002,P0007,receipt,897'))
  assert.deepEqual(state.edits, {})
  const updated = batch('S002,P0007,count,10\nS002,P0007,sale,4\nS002,P0007,receipt,2')
  assert.equal(calculate(x, updated).stock, 8)
  assert.equal(updated.edits[x.id].sold, 4)
})
