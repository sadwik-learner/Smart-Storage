import { useState } from 'react'
import { Boxes } from 'lucide-react'
import { api } from '../services/api'
export default function Login({ setup, onChange }) {
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    try {
      await api(
        '/auth/' + (setup ? 'setup' : 'login'),
        Object.fromEntries(new FormData(event.currentTarget)),
      )
      await onChange()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="access">
      <article className="card prose">
        <h2>
          <Boxes color="var(--violet)" /> SmartStorage
        </h2>
        <h1>{setup ? 'Set up local access' : 'Sign in'}</h1>
        <p>
          {setup
            ? 'Choose a separate password for each local login. The initial accounts cover every seeded store.'
            : 'Inventory planning · January 2024 simulation'}
        </p>
        <form key={String(setup)} onSubmit={submit}>
          {!setup && (
            <label>
              Login
              <input
                name="login"
                required
                autoComplete="username"
                placeholder="owner, manager or admin"
              />
            </label>
          )}
          {(setup ? ['owner', 'manager', 'admin'] : ['password']).map((n) => (
            <label key={n}>
              {setup ? n + ' password' : 'Password'}
              <input
                type="password"
                name={n}
                minLength={10}
                maxLength={128}
                placeholder="10+ characters"
                required
                autoComplete={setup ? 'new-password' : 'current-password'}
              />
            </label>
          ))}
          {error && <p role="alert">{error}</p>}
          <button disabled={busy} className="primary">
            {setup ? 'Create accounts' : 'Sign in'}
          </button>
        </form>
      </article>
    </div>
  )
}
