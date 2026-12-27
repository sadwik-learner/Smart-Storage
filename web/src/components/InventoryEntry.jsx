import { useState, useRef } from 'react'
import { useWorkspace } from '../context/Workspace'
import { SnapshotDate } from './Shared'
export default function InventoryEntry() {
  const { rows, mutate } = useWorkspace()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const intent = useRef({})
  function payload(data) {
    const key = JSON.stringify(data)
    if (key !== intent.current.key) intent.current = { key, requestId: crypto.randomUUID() }
    return { ...data, requestId: intent.current.requestId }
  }
  async function submit(e) {
    e.preventDefault()
    if (!rows.length || busy) return
    const form = new FormData(e.currentTarget)
    const [store, sku] = form.get('target').split('-')
    const record = { store, sku, type: form.get('type'), units: +form.get('units') }
    setBusy(true)
    try {
      await (record.type === 'sale'
        ? mutate('/pos', payload(record), 'Simulated sale recorded')
        : mutate('/transactions', payload({ records: [record] }), 'Stock updated'))
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  async function upload(e) {
    const input = e.target,
      file = input.files[0]
    if (!file) return
    setBusy(true)
    try {
      await mutate('/imports', payload({ csv: await file.text() }), 'CSV imported')
    } catch (err) {
      setError(err.message)
    } finally {
      input.value = ''
      setBusy(false)
    }
  }
  return (
    <>
      {!rows.length ? (
        <p>
          No inventory in this selection. Choose a stocked store or ask an administrator to add an
          item.
        </p>
      ) : (
        <form onSubmit={submit}>
          <label>
            Product and store
            <select name="target">
              {rows.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.sku} · {x.store} · {x.category}
                </option>
              ))}
            </select>
          </label>
          <label>
            Transaction
            <select name="type">
              <option value="sale">POS simulator · Record sale</option>
              <option value="receipt">Receive units</option>
              <option value="count">Set stock count</option>
            </select>
          </label>
          <label>
            Units
            <input name="units" type="number" min="0" max="999999" required />
          </label>
          <button disabled={busy} className="primary">
            Save entry
          </button>
        </form>
      )}
      <hr />
      <h3>Bulk import</h3>
      <p>
        Use a POS, barcode scanner or inventory CSV for <SnapshotDate />. Include a header row and
        use sale, receipt or count. Use assigned stores only. Use the warehouse queue to receive
        orders.
      </p>
      <code>
        store,product,type,units
        <br />
        S001,P0001,sale,5
      </code>
      <input type="file" aria-label="Upload CSV" accept=".csv" disabled={busy} onChange={upload} />
      {error && (
        <p id="error" role="alert">
          {error}
        </p>
      )}
    </>
  )
}
