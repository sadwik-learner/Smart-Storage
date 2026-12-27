import { Fragment, useRef } from 'react'
import { useCountUp } from 'react-countup'
import { motion, useReducedMotion } from 'motion/react'
import { ShoppingBasket, Sofa, Shirt, Laptop, Puzzle, Plus, CalendarDays } from 'lucide-react'
import { useWorkspace } from '../context/Workspace'
import { fmt, health } from '../utils/inventory'

function Count({ value }) {
  const ref = useRef(null)
  useCountUp({ ref, end: Math.round(value), separator: ',', duration: 1.12 })
  return <span ref={ref} />
}
export function AnimatedCounter({ value }) {
  const reduced = useReducedMotion()
  return reduced ? fmt(value) : <Count key={value} value={value} />
}
export function AnimatedCard({ index = 0, children, className = '', onClick, style }) {
  const reduced = useReducedMotion()
  const Card = onClick ? motion.button : motion.article
  return (
    <Card
      onClick={onClick}
      className={'card ' + className}
      style={style}
      initial={reduced ? false : { opacity: 0, y: 9 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.38, delay: index * 0.065 }}
      whileTap={onClick && !reduced ? { scale: 0.98 } : undefined}
    >
      {children}
    </Card>
  )
}
export function StatusBadge({ item }) {
  return (
    <span className={'badge s' + item.status}>
      {health[item.status] || 'No forecast'}
      {item.capacityWarning ? ' · Above cap' : item.stale ? ' · Stale' : ''}
    </span>
  )
}
const icons = {
  Electronics: Laptop,
  Furniture: Sofa,
  Toys: Puzzle,
  Groceries: ShoppingBasket,
  Clothing: Shirt,
}
export function Item({ item }) {
  const Icon = icons[item.category] || ShoppingBasket
  return (
    <div className="item">
      <i className={item.category}>
        <Icon size={18} />
      </i>
      <div>
        {item.name && item.name !== item.sku ? item.name + ' · ' : ''}
        {item.sku}
        <span>{item.category}</span>
      </div>
    </div>
  )
}
export function Facts({ values }) {
  return (
    <dl>
      {Object.entries(values).map(([k, v]) => (
        <Fragment key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </Fragment>
      ))}
    </dl>
  )
}
export function StockFacts({ item: x }) {
  return (
    <Facts
      values={{
        'Inventory position': x.position ?? x.stock,
        'Reorder point': x.point,
        'Lead-time demand':
          x.leadDemand?.toFixed(2) ??
          (x.rawForecast && x.rate > 0
            ? (
                (x.rawForecast.slice(0, x.lead).reduce((a, b) => a + b, 0) * x.daily) /
                x.rate
              ).toFixed(2)
            : '—'),
        'Planned EOQ': x.eoq,
        'Planned safety stock': x.safety,
        'Minimum order': x.moq,
        'Lead time': x.lead + ' days',
        'Storage capacity': x.cap,
        'Recommended order': x.qty,
      }}
    />
  )
}
export function Gauge({ item: x, threshold = false }) {
  const max = threshold ? Math.max(x.point, x.stock, 1) * 1.1 : Math.max(1, x.cap)
  return (
    <div
      className={'gauge s' + x.status}
      title={x.stock + ' on hand · ' + (threshold ? 'Reorder at ' + x.point : 'Capacity ' + x.cap)}
    >
      <i style={{ width: Math.min(100, (100 * x.stock) / max) + '%' }} />
      {threshold && <b style={{ left: (100 * x.point) / max + '%' }} />}
    </div>
  )
}
export function Empty() {
  return (
    <div className="empty">
      <h3>No items here</h3>
      <p>Try another store or change your filters.</p>
    </div>
  )
}
export function Engine() {
  const { snapshot, jobs } = useWorkspace()
  const ready =
    snapshot.items.length > 0 &&
    snapshot.items.every((x) => !x.stale && x.rate >= 0 && x.sales.length >= 56)
  return (
    <span className="engineState">
      <i className={ready ? 'green' : 'red'} />
      {jobs[0]?.active
        ? 'Forecast running'
        : jobs[0]?.status === 'failed'
          ? 'Job failed'
          : ready
            ? 'Demo forecast'
            : 'Refresh needed'}
    </span>
  )
}
export function SnapshotDate() {
  const { snapshot } = useWorkspace()
  return new Date(snapshot.date).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  })
}
export function Actions({ welcome = false }) {
  const { open, user } = useWorkspace()
  return (
    <>
      {!welcome && (
        <button className="outline" onClick={() => open('snapshot')}>
          <CalendarDays size={16} />
          <SnapshotDate />
        </button>
      )}
      {user.role !== 'manager' && (
        <button className="primary" onClick={() => open('add')}>
          <Plus size={18} />
          Add data
        </button>
      )}
    </>
  )
}
export function Tool({ icon: Icon, label, className = '', ...props }) {
  return (
    <button {...props} className={'tool ' + className} title={label} aria-label={label}>
      <Icon size={19} />
    </button>
  )
}
