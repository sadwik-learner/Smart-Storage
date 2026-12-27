import { useState, useEffect } from 'react'
import { useWorkspace } from '../context/Workspace'
import { api } from '../services/api'
import { Empty } from './Shared'
export default function NotificationPanel() {
  const { notes, open, all, action, store, unreadCount } = useWorkspace()
  const [only, setOnly] = useState(false),
    [rows, setRows] = useState(null),
    [error, fail] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    api(
      '/notifications?unread=' + only + '&store=' + encodeURIComponent(store),
      undefined,
      'GET',
      controller.signal,
    )
      .then((x) => {
        setRows(x)
        fail('')
      })
      .catch((e) => {
        if (!controller.signal.aborted) fail(e.message)
      })
    return () => controller.abort()
  }, [store, notes, only])
  return (
    <>
      <p>{unreadCount} unread · Latest 500 in-app updates</p>
      <button className="soft" onClick={() => setOnly(!only)}>
        {only ? 'All messages' : 'Unread only'}
      </button>
      <div className="inbox">
        {error ? (
          <p role="alert">{error}</p>
        ) : !rows ? (
          <p>Loading messages…</p>
        ) : rows.length ? (
          rows.map((n) => {
            const available = all.some((x) => x.id === n.item)
            return (
              <button
                key={n._id}
                disabled={n.seen && !available}
                onClick={async () => {
                  if (
                    !n.seen &&
                    !(await action(
                      '/notifications/' + n._id + '/read',
                      {},
                      'Marked read',
                      'POST',
                      false,
                    ))
                  )
                    return
                  if (available) open(n.item)
                }}
              >
                <span>
                  {n.seen ? '' : '● '}
                  {n.item}
                  {!available ? ' · Archived' : ''}
                  <br />
                  {n.message}
                </span>
                <small>{new Date(n.at).toLocaleString()}</small>
              </button>
            )
          })
        ) : (
          <Empty />
        )}
      </div>
    </>
  )
}
