import { useState } from 'react'
import { api } from '../services/api'
import { useWorkspace } from '../context/Workspace'
export default function Permissions() {
  const { user, stores, mutate, busy } = useWorkspace()
  const [accounts, set] = useState([]),
    [selected, select] = useState(''),
    [error, fail] = useState('')
  const row = accounts.find((a) => a._id === selected)
  async function load() {
    try {
      set((await api('/users')).filter((a) => a._id !== user._id))
      fail('')
    } catch (e) {
      fail(e.message)
    }
  }
  return (
    <details
      onToggle={(e) => {
        if (e.currentTarget.open) load()
      }}
    >
      <summary>Manage account permissions</summary>
      <p>
        Changes sign the affected user out. Another administrator must edit your own permissions.
      </p>
      <label>
        Account
        <select value={selected} onChange={(e) => select(e.target.value)}>
          <option value="">Select account</option>
          {accounts.map((x) => (
            <option key={x._id} value={x._id}>
              {x.login}
            </option>
          ))}
        </select>
      </label>
      {row && (
        <form
          key={selected}
          onSubmit={async (e) => {
            e.preventDefault()
            const f = new FormData(e.currentTarget)
            if (!confirm('Change permissions for ' + row.login + ' and end their sessions?')) return
            try {
              await mutate(
                '/users/' + selected,
                { role: f.get('role'), stores: f.getAll('stores') },
                'Permissions updated',
                'PUT',
              )
              select('')
              await load()
            } catch (e) {
              fail(e.message)
            }
          }}
        >
          <label>
            Account role
            <select name="role" defaultValue={row.role}>
              <option value="owner">Owner</option>
              <option value="manager">Manager</option>
              <option value="admin">Administrator · all stores</option>
            </select>
          </label>
          <label>
            Assigned stores
            <select name="stores" multiple required defaultValue={row.stores}>
              {stores.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <button disabled={busy} className="soft">
            Update permissions
          </button>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
    </details>
  )
}
