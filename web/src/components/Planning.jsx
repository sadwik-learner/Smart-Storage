import { useState } from 'react'
import { useWorkspace } from '../context/Workspace'

function Editor({ target, value }) {
  const { user, mutate, busy, planning } = useWorkspace()
  const [draft, setDraft] = useState(null),
    [error, setError] = useState(''),
    [sending, setSending] = useState(false)
  const readOnly = user.role === 'manager'
  const current = draft || value
  const changed =
    draft && (draft.version !== value.version || draft.baseVersion !== value.baseVersion)
  const defaults = planning.defaults
  const scoped = target ? { store: target } : {}
  async function submit(mode) {
    if (readOnly || busy || sending) return
    setError('')
    const lift = Number(current.lift),
      limit = Number(current.limit)
    if (
      mode === 'save' &&
      (!String(current.lift).trim() ||
        !String(current.limit).trim() ||
        ![lift, limit].every(Number.isFinite) ||
        lift < 0 ||
        lift > 200 ||
        limit < 2 ||
        limit > 90)
    ) {
      setError('Enter an uplift of 0–200% and a cover threshold of 2–90 days.')
      return
    }
    setSending(true)
    const recalc = mode === 'recalculate'
    try {
      const payload = {
        ...scoped,
        version: current.version,
        baseVersion: current.baseVersion,
        ...(recalc ? {} : mode === 'reset' ? { inherit: true } : { lift, limit }),
      }
      const ok = await mutate(
        recalc ? '/settings/recalculate' : '/settings',
        payload,
        recalc ? 'Recommendations recalculated' : 'Planning settings saved',
        recalc ? 'POST' : 'PUT',
      )
      if (ok) setDraft(null)
    } catch (e) {
      setError(e.message)
    } finally {
      setSending(false)
    }
  }
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        submit('save')
      }}
      aria-busy={sending}
    >
      <p>
        {target
          ? (value.override ? 'Store override' : 'Inherits global defaults') + ' · ' + target
          : 'Global defaults · stores without overrides'}
        <br />
        Global values: {defaults.lift}% uplift and {defaults.limit} days of cover.
      </p>
      {readOnly && (
        <p>
          Read only. Owners and administrators manage planning. You can edit your profile above.
        </p>
      )}
      {['lift', 'limit'].map((k) => (
        <label key={k}>
          {k === 'lift'
            ? 'Festival or promotion demand uplift (%)'
            : 'Overstock threshold (days of cover)'}
          <input
            type="number"
            name={k}
            min={k === 'lift' ? 0 : 2}
            max={k === 'lift' ? 200 : 90}
            step="any"
            required
            disabled={readOnly || sending}
            value={current[k]}
            onChange={(e) => {
              setDraft({ ...current, [k]: e.target.value })
              setError('')
            }}
          />
          <small>
            {k === 'lift'
              ? '0–200%. A 40% uplift turns 100 forecast units into 140 planned units. ARIMA stays unchanged.'
              : '2–90 days. Excess stock also requires trailing 14-day sales below planned daily demand.'}
          </small>
        </label>
      ))}
      {!readOnly && (
        <>
          <p>
            Saving recalculates affected open proposals. Approved quantities and deliveries stay
            unchanged.
          </p>
          {changed && (
            <p role="alert">Another user updated planning. Reload saved values before editing.</p>
          )}
          <div className="actions">
            <button disabled={busy || sending || !!changed} className="primary">
              {sending ? 'Updating…' : 'Save settings'}
            </button>
            {draft ? (
              <button
                type="button"
                disabled={busy}
                className="outline"
                onClick={() => {
                  setDraft(null)
                  setError('')
                }}
              >
                Reload saved values
              </button>
            ) : (
              <button
                type="button"
                className="outline"
                disabled={busy}
                onClick={() => submit('recalculate')}
              >
                Recalculate {target || 'all stores'}
              </button>
            )}
            {target && value.override && (
              <button
                type="button"
                disabled={busy}
                className="outline"
                onClick={() => submit('reset')}
              >
                Use global defaults
              </button>
            )}
          </div>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </form>
  )
}
export default function Planning() {
  const { store, setStore, user, stores, planning, mutate, busy, state } = useWorkspace()
  const [error, setError] = useState('')
  const admin = user.role === 'admin'
  const target = store || (admin ? '' : stores[0])
  const value = target ? planning.byStore[target] : admin ? planning.defaults : null
  return (
    <>
      <h2>Personal profile</h2>
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          setError('')
          try {
            await mutate(
              '/profile',
              { name: new FormData(e.currentTarget).get('profile').trim() },
              'Profile saved',
              'PUT',
            )
          } catch (e) {
            setError(e.message)
          }
        }}
      >
        <label>
          Display name
          <input
            key={state.name}
            name="profile"
            defaultValue={state.name}
            maxLength={32}
            required
            pattern=".*\S.*"
          />
        </label>
        <button className="soft" disabled={busy}>
          Save profile
        </button>
        {error && <p role="alert">{error}</p>}
      </form>
      <hr />
      <h2>Planning settings</h2>
      <label>
        Planning scope
        <select
          aria-label="Planning scope"
          value={target || ''}
          onChange={(e) => setStore(e.target.value)}
          disabled={busy}
        >
          {admin && <option value="">Global defaults</option>}
          {stores.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </label>
      {value ? <Editor target={target} value={value} key={target} /> : <p>No store assigned.</p>}
    </>
  )
}
