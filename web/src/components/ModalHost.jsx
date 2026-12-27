import { useRef, useLayoutEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { X } from 'lucide-react'
import { motion, AnimatePresence, useReducedMotion } from 'motion/react'
import { useWorkspace } from '../context/Workspace'
import { SnapshotDate, Tool } from './Shared'
import CommandPalette from './CommandPalette'
import NotificationPanel from './NotificationPanel'
import ProductDetail from './ProductDetail'
import InventoryEntry from './InventoryEntry'

const metrics = {
  MAE: 'Mean absolute error is the average distance between a forecast and actual sales in units.',
  RMSE: 'Root mean squared error gives larger misses more weight.',
  'WAPE (%)':
    'Weighted absolute percentage error divides total absolute error by total actual sales.',
  'MAPE (%)':
    'Mean absolute percentage error averages the absolute percentage miss. Zero-sales observations are excluded.',
}
function Modal({ title, drawer, children }) {
  const { open } = useWorkspace(),
    ref = useRef(null),
    reduce = useReducedMotion()
  useLayoutEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])
  const hidden = drawer ? { x: '100%' } : { opacity: 0, y: 10 }
  return (
    <motion.dialog
      initial={hidden}
      animate={{ x: 0, y: 0, opacity: 1 }}
      exit={hidden}
      transition={{ duration: reduce ? 0 : 0.2 }}
      ref={ref}
      className={drawer ? 'drawer' : ''}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        open(null)
      }}
    >
      <div className="panel">
        <h2>{title}</h2>
        <Tool icon={X} label="Close" onClick={() => open(null)} />
      </div>
      {children}
    </motion.dialog>
  )
}
export default function ModalHost() {
  const { modal, open, state, all } = useWorkspace(),
    navigate = useNavigate()
  const item = all.find((x) => x.id === modal)
  const entries = {
    search: ['Search workspace', <CommandPalette />],
    add: ['Add inventory data', <InventoryEntry />],
    notifications: ['Notifications', <NotificationPanel />, true],
    snapshot: [
      'Data snapshot',
      <>
        <p>
          <SnapshotDate /> is the latest date in the retail dataset. Forecasts extend seven days.
          This workspace uses local data and simulated supplier terms.
        </p>
        <button
          className="soft"
          onClick={() => {
            open(null)
            navigate('/model-insights')
          }}
        >
          Model insights
        </button>
      </>,
    ],
    health: [
      'Inventory health',
      <>
        <p>
          Critical items have less than one day of stock. Low stock means one to two days. Overstock
          means reaching the store’s configured days of cover with trailing 14-day sales below
          forecast. Remaining items are healthy by cover, although long lead times may still trigger
          orders.
        </p>
        <p>Each item represents one product at one store.</p>
      </>,
    ],
    help: [
      'SmartStorage guide',
      <>
        <p>
          Choose a store or search across locations with Ctrl+K. Add data accepts manual
          transactions and CSV exports.
        </p>
        <p>
          Approve a recommendation to notify the warehouse queue. The manager acknowledges the order
          and records deliveries in the warehouse queue.
        </p>
        <p>Changes persist in local MongoDB. No supplier orders or external messages are sent.</p>
      </>,
    ],
  }
  const [title, content, drawer] = item
    ? ['Product details', <ProductDetail item={item} />, true]
    : entries[modal] || [
        'Holdout metric',
        <p>{metrics[modal]} Lower values indicate smaller errors.</p>,
      ]
  return (
    <AnimatePresence mode="wait">
      {modal && (
        <Modal key={modal} title={title} drawer={drawer}>
          {content}
        </Modal>
      )}
    </AnimatePresence>
  )
}
