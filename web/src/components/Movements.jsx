import { useState, useEffect } from 'react'
import { api } from '../services/api'
export default function Movements({ item }) {
  const [show, toggle] = useState(false),
    [rows, set] = useState(null),
    [error, fail] = useState('')
  useEffect(() => {
    if (!show) return
    const controller = new AbortController()
    api('/movements?item=' + encodeURIComponent(item.id), undefined, 'GET', controller.signal)
      .then(set)
      .catch((e) => {
        if (!controller.signal.aborted) fail(e.message)
      })
    return () => controller.abort()
  }, [item.id, item.revision, show])
  return (
    <details onToggle={(e) => toggle(e.currentTarget.open)}>
      <summary>Inventory movement history</summary>
      {error ? (
        <p role="alert">{error}</p>
      ) : rows === null ? (
        <p>Loading movements…</p>
      ) : rows.length ? (
        rows.map((x) => (
          <p key={x._id}>
            {new Date(x.at).toLocaleString()} · {x.type} · {x.before} → {x.after}
          </p>
        ))
      ) : (
        <p>No movements since the snapshot.</p>
      )}
    </details>
  )
}
