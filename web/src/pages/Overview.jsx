import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Boxes,
  TrendingUp,
  TriangleAlert,
  PackageOpen,
  ArrowUpRight,
  ArrowDownRight,
  Sparkles,
  ArrowRight,
  Database,
} from 'lucide-react'
import { AreaChart, Area, ResponsiveContainer, YAxis } from 'recharts'
import { useReducedMotion } from 'motion/react'
import Category from '../components/Category'
import Welcome from '../components/Welcome'
import ForecastChart from '../charts/ForecastChart'
import HealthChart from '../charts/HealthChart'
import StockTable from '../components/StockTable'
import { AnimatedCard, AnimatedCounter, Engine, SnapshotDate } from '../components/Shared'
import { useWorkspace } from '../context/Workspace'
import { metrics, fmt } from '../utils/inventory'

const cards = [
  ['Total stock', Boxes, '/inventory'],
  ['Next-day demand', TrendingUp, '/forecast'],
  ['Stockout risk', TriangleAlert, '/inventory?health=2'],
  ['Overstock', PackageOpen, '/inventory?health=3'],
]
function KPI({ index: i, series }) {
  const [label, Icon, path] = cards[i],
    navigate = useNavigate(),
    reduced = useReducedMotion()
  const value = series.at(-1)[i],
    prior = series.at(-2)[i],
    diff = value - prior
  const Arrow = diff > 0 ? ArrowUpRight : ArrowDownRight
  return (
    <AnimatedCard className="metric" index={i} onClick={() => navigate(path)}>
      <div className="label">
        <i>
          <Icon size={18} />
        </i>
        {label}
        {i === 2 && value > 0 && <u />}
      </div>
      <strong>
        <AnimatedCounter value={value} />
      </strong>{' '}
      {i < 2 ? 'units' : 'items'}
      <div className="compare">
        <b className={!diff ? 'flat' : (i >= 2 ? diff > 0 : diff < 0) ? 'bad' : ''}>
          {!!diff && <Arrow size={14} />}
          {prior ? ((Math.abs(diff) / prior) * 100).toFixed(1) + '%' : fmt(Math.abs(diff))}
        </b>{' '}
        {i === 1 ? 'vs last sales' : 'vs prior day'}
      </div>
      <div className="spark">
        <ResponsiveContainer width="100%" height="100%" minWidth={1} minHeight={1}>
          <AreaChart
            data={series.map((row) => ({ v: row[i] }))}
            accessibilityLayer={false}
            margin={{ top: 4, bottom: 3, left: 1, right: 1 }}
          >
            <defs>
              <linearGradient id={'kpi' + i} x2="0" y2="1">
                <stop stopColor="var(--c)" stopOpacity=".3" />
                <stop offset="1" stopColor="var(--c)" stopOpacity="0" />
              </linearGradient>
            </defs>
            <YAxis hide domain={['dataMin', 'dataMax']} />
            <Area
              dataKey="v"
              type="monotone"
              stroke="var(--c)"
              strokeWidth={1.8}
              fill={'url(#kpi' + i + ')'}
              fillOpacity={1}
              isAnimationActive={!reduced}
              animationDuration={900}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </AnimatedCard>
  )
}
export default function Overview() {
  const { rows, store, stores, open } = useWorkspace(),
    navigate = useNavigate()
  const series = useMemo(() => {
    return Array.from({ length: 15 }, (_, i) =>
      i === 14
        ? metrics(rows)
        : [0, 1, 2, 3].map((j) => rows.reduce((total, x) => total + (x.trend?.[i]?.[j] || 0), 0)),
    )
  }, [rows])
  const suggestions = rows.filter((x) => x.qty)
  return (
    <>
      <Welcome critical={series.at(-1)[2]} count={suggestions.length} />
      <div className="summaryTools">
        <Category />
        <span>
          {rows.length} items · {store ? 1 : stores.length} stores ·{' '}
          {rows.filter((x) => x.pending > 0).length} open orders
        </span>
      </div>
      <div className="metrics">
        {cards.map(([label], i) => (
          <KPI key={label} index={i} series={series} />
        ))}
      </div>
      <div className="charts">
        <ForecastChart />
        <HealthChart />
      </div>
      <article className="card">
        <div className="panel">
          <h2>
            <i className="magic">
              <Sparkles size={18} />
            </i>
            Reorder recommendations
          </h2>
          <button className="link" onClick={() => navigate('/replenishment')}>
            View all <ArrowRight size={16} />
          </button>
        </div>
        <StockTable data={suggestions.slice(0, 5)} />
      </article>
      <footer>
        <button onClick={() => open('snapshot')}>
          <Database size={15} />
          Inventory snapshot · <SnapshotDate />
        </button>
        <Engine />
      </footer>
    </>
  )
}
