import Permissions from '../components/Permissions'
import Catalog from '../components/Catalog'
import { useWorkspace } from '../context/Workspace'
import Planning from '../components/Planning'
export default function Settings() {
  const { user, busy, action, stores, store } = useWorkspace()
  const admin = user.role === 'admin'
  return (
    <article className="card prose planning">
      <Planning key={store} />
      {admin && (
        <details>
          <summary>Add a store account</summary>
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              const f = e.currentTarget
              const d = new FormData(f)
              if (
                await action(
                  '/users',
                  { ...Object.fromEntries(d), stores: d.getAll('stores') },
                  'Account added',
                )
              )
                f.reset()
            }}
          >
            <label>
              Login
              <input name="login" minLength={3} required />
            </label>
            <label>
              Password
              <input
                name="password"
                type="password"
                autoComplete="new-password"
                minLength={10}
                required
              />
            </label>
            <label>
              Role
              <select name="role">
                <option value="owner">Owner</option>
                <option value="manager">Warehouse manager</option>
              </select>
            </label>
            <label>
              Stores
              <select name="stores" multiple required>
                {stores.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <button disabled={busy} className="soft">
              Add account
            </button>
          </form>
        </details>
      )}
      {admin && (
        <>
          <Permissions />
          <Catalog />
        </>
      )}
    </article>
  )
}
