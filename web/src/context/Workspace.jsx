import { createContext, useRef, useContext, useState, useMemo, useEffect } from 'react'
import { toast, Toaster } from 'sonner'
import Login from '../components/Login'
import { api } from '../services/api'
import { alertGroups } from '../utils/inventory'
import LoadingSkeleton from '../components/LoadingSkeleton'

const Context = createContext(null)
export const useWorkspace = () => useContext(Context)
export function Workspace({ children }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [session, setSession] = useState(null)
  const [busy, setBusy] = useState(false)
  const [evaluation, setEvaluation] = useState(null)
  const state = data?.state
  const user = data?.user
  const [store, changeStore] = useState('')
  const [filter, setCategory] = useState('')
  const [refreshError, warn] = useState('')
  const pending = useRef(false),
    poll = useRef(null)
  const category = data?.snapshot.items.some(
    (x) => (!store || x.store === store) && x.category === filter,
  )
    ? filter
    : ''
  function setStore(s) {
    changeStore(s)
    setCategory('')
    // A view preference only. Store access always comes from the current server session.
    if (user) sessionStorage.setItem('smart-view-' + user._id, s)
  }
  const [period, setPeriod] = useState(30)
  const [theme, setTheme] = useState(() => localStorage.smartTheme || 'dark')
  const [compact, setCompact] = useState(() => localStorage.smartRail === '1')
  const [modal, open] = useState(null)
  async function identify() {
    poll.current?.abort()
    warn('')
    setError('')
    setData(null)
    setEvaluation(null)
    changeStore('')
    setCategory('')
    open(null)
    try {
      setSession(await api('/auth/me'))
    } catch (e) {
      setError(e.message)
    }
  }
  useEffect(() => {
    identify()
  }, [])
  async function refresh() {
    poll.current?.abort()
    const result = await api('/dashboard/summary')
    warn('')
    if (result.user._id !== session.user._id) return identify()
    setData(result)
  }
  useEffect(() => {
    if (!session?.user) return
    let active = true
    async function load(first) {
      if (!first && (pending.current || poll.current)) return
      const controller = new AbortController()
      poll.current = controller
      try {
        const result = await api('/dashboard/summary', undefined, 'GET', controller.signal)
        if (!active || controller.signal.aborted) return
        warn('')
        if (result.user._id !== session.user._id) return identify()
        if (first) {
          const metrics = await api('/evaluation', undefined, 'GET', controller.signal)
          if (active) {
            const selected = sessionStorage.getItem('smart-view-' + result.user._id)
            if (result.stores.includes(selected)) changeStore(selected)
            setEvaluation(metrics)
          }
        }
        if (active) setData(result)
      } catch (e) {
        if (active && !controller.signal.aborted) {
          if (e.status === 401) identify()
          else if (first) setError(e.message)
          else warn(e.message)
        }
      } finally {
        if (poll.current === controller) poll.current = null
      }
    }
    load(true)
    const id = setInterval(() => {
      if (!document.hidden) load(false)
    }, 7000)
    return () => {
      active = false
      poll.current?.abort()
      clearInterval(id)
    }
  }, [session])
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.documentElement.classList.toggle('compact', compact)
    localStorage.smartTheme = theme
    localStorage.smartRail = compact ? '1' : '0'
  }, [theme, compact])
  const all = useMemo(
    () =>
      data
        ? data.snapshot.items
            .map((x) =>
              x.decision
                ? x
                : {
                    ...x,
                    status: 4,
                    cover: Number.MAX_SAFE_INTEGER,
                    daily: 0,
                    qty: 0,
                    future: [],
                    avg: 0,
                    point: 0,
                  },
            )
            .sort((a, b) => a.cover - b.cover)
        : [],
    [state, data],
  )
  const scoped = useMemo(() => all.filter((x) => !store || x.store === store), [all, store])
  const rows = useMemo(
    () => scoped.filter((x) => !category || x.category === category),
    [scoped, category],
  )
  const unreadCount = (data?.unread || [])
    .filter((x) => !store || x.store === store)
    .reduce((n, x) => n + x.count, 0)
  const alerts = useMemo(() => alertGroups(rows), [rows])
  async function mutate(path, body = {}, message = 'Saved', method = 'POST', close = true) {
    if (pending.current) return false
    pending.current = true
    poll.current?.abort()
    setBusy(true)
    try {
      await api(path, body, method)
      try {
        await refresh()
      } catch (e) {
        if (e.status === 401) {
          await identify()
          return false
        }
        warn('Saved. Dashboard refresh failed. Do not repeat the operation. ' + e.message)
      }
      if (close) open(null)
      toast.success(message)
      return true
    } catch (e) {
      toast.error(e.message)
      if (e.status === 401) identify()
      throw e
    } finally {
      pending.current = false
      setBusy(false)
    }
  }
  const action = (...args) => mutate(...args).catch(() => {})
  async function logout() {
    try {
      await api('/auth/logout', {})
      await identify()
    } catch (e) {
      toast.error(e.message)
    }
  }
  function toggleTheme() {
    setTheme((t) => (t === 'dark' ? 'light' : 'dark'))
  }
  if (error)
    return (
      <div role="alert" className="empty">
        Unable to load the workspace. {error}{' '}
        <button className="soft" onClick={identify}>
          Retry
        </button>
      </div>
    )
  if (session && !session.user) return <Login setup={session.setup} onChange={identify} />
  if (!data || !evaluation) return <LoadingSkeleton />
  return (
    <Context.Provider
      value={{
        ...data,
        category,
        setCategory,
        unreadCount,
        refreshError,
        state,
        evaluation,
        user,
        action,
        mutate,
        busy,
        logout,
        all,
        rows,
        alerts,
        store,
        setStore,
        period,
        setPeriod,
        theme,
        toggleTheme,
        compact,
        setCompact,
        modal,
        open,
      }}
    >
      {children}
      <Toaster theme={theme} position="bottom-center" richColors />
    </Context.Provider>
  )
}
