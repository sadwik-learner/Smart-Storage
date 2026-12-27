import { useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { motion, useReducedMotion } from 'motion/react'
import { pages } from '../utils/navigation'
import { useWorkspace } from '../context/Workspace'
import { useMobile } from '../hooks/useMobile'
import Navbar from '../components/Navbar'
import Sidebar from '../components/Sidebar'
import ModalHost from '../components/ModalHost'
import { Actions } from '../components/Shared'

export default function RootLayout() {
  const {
    rows,
    user,
    store,
    planning,
    refreshError,
    category,
    setCategory,
    action,
    busy,
    jobs,
    open,
  } = useWorkspace()
  const selectedPolicies = store
    ? [planning.byStore[store]].filter(Boolean)
    : Object.values(planning.byStore)
  const lifts = new Set(selectedPolicies.map((s) => s.lift))
  const lift = selectedPolicies[0]?.lift
  const { pathname } = useLocation()
  const title = pages.find(([path]) => path === pathname)?.[1]
  const [drawer, setDrawer] = useState(false)
  const mobile = useMobile(),
    reduced = useReducedMotion()
  useEffect(() => {
    setDrawer(false)
    open(null)
    window.scrollTo(0, 0)
    document.title = title + ' · SmartStorage'
  }, [pathname, title, open])
  useEffect(() => {
    if (!mobile) setDrawer(false)
  }, [mobile])
  useEffect(() => {
    function shortcut(e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setDrawer(false)
        open('search')
      }
      if (e.key === 'Escape') setDrawer(false)
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [open])
  const close = () => setDrawer(false)
  return (
    <div className={'shell' + (drawer ? ' open' : '')}>
      {drawer && <div className="shade" onClick={close} />}
      <Sidebar hidden={mobile && !drawer} close={close} />
      <main inert={drawer}>
        <Navbar title={title} showMenu={() => setDrawer(true)} />
        <motion.section
          key={pathname}
          initial={reduced ? false : { opacity: 0, y: 9 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32 }}
        >
          {pathname !== '/' && (
            <div className="title">
              <h1>{title}</h1>
              <div className="actions">
                <Actions />
              </div>
            </div>
          )}
          <div className="demoBar">
            {refreshError && <b role="alert">{refreshError}</b>}
            {category && (
              <button className="link" onClick={() => setCategory('')}>
                Clear category · {category}
              </button>
            )}
            {jobs[0]?.status === 'failed' && <b>Last run failed · {jobs[0].error}</b>}
            <span>
              Demo · 1 Jan 2024 · ARIMA{' '}
              {lifts.size > 1
                ? ' · Mixed store scenarios'
                : lift > 0
                  ? ' + ' + lift + '% festival simulation'
                  : ''}
            </span>
            {rows.some((x) => x.stale) && <b>Stale after sales · refresh before ordering</b>}
            {rows.some((x) => !x.decision) && <b>Missing forecasts excluded from demand</b>}
            {user.role !== 'manager' && (
              <button
                disabled={busy || jobs[0]?.active}
                className="link"
                onClick={() =>
                  action(
                    '/jobs',
                    { store: store || (user.role === 'admin' ? '' : user.stores[0]) },
                    'Forecast started',
                  )
                }
              >
                {jobs[0]?.active
                  ? jobs[0].phase || 'Running…'
                  : 'Run forecast · ' +
                    (store || (user.role === 'admin' ? 'all stores' : user.stores[0]))}
              </button>
            )}
          </div>
          <Outlet />
        </motion.section>
      </main>
      <ModalHost />
    </div>
  )
}
