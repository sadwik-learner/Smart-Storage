import { memo } from 'react'
import { CalendarDays, ShoppingCart } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Actions, Engine, SnapshotDate } from './Shared'
import { useWorkspace } from '../context/Workspace'
const Ribbon = memo(function Ribbon() {
  const curve = (t, x) =>
    100 + 48 * Math.sin(x / 101 + t * 0.85) - x * 0.035 + 43 * t * Math.cos(x / 76) - 20 * t
  const points = Array.from({ length: 91 }, (_, j) => j * 10)
  return (
    <svg aria-hidden="true" className="ribbon" viewBox="0 0 900 175" preserveAspectRatio="none">
      <defs>
        <linearGradient id="ribbon">
          <stop stopColor="#9b71ff" stopOpacity="0" />
          <stop offset=".36" stopColor="#9853ff" />
          <stop offset=".68" stopColor="#c7aaff" />
          <stop offset="1" stopColor="#716dff" />
        </linearGradient>
      </defs>
      {Array.from({ length: 39 }, (_, i) => (
        <path
          key={i}
          d={'M' + points.map((x) => x + ',' + curve(i / 38, x).toFixed(1)).join(' ')}
          fill="none"
          stroke="url(#ribbon)"
          strokeWidth={i % 8 === 0 ? 1.15 : 0.65}
          opacity={0.28 + (0.53 * i) / 38}
        />
      ))}
      {points.map((x, i) => (
        <circle
          key={i}
          cx={x}
          cy={(i * 79) % 175}
          r={i % 6 === 0 ? 1.7 : 0.8}
          fill="#ddd1ff"
          opacity={(i % 7) / 9}
        />
      ))}
    </svg>
  )
})
export default function Welcome({ critical, count }) {
  const { state } = useWorkspace(),
    navigate = useNavigate()
  return (
    <div className="welcome">
      <Ribbon />
      <div>
        <div className="today">
          <CalendarDays size={15} />
          {new Date().toLocaleDateString('en-US', {
            weekday: 'long',
            month: 'long',
            day: 'numeric',
            year: 'numeric',
          })}
          <span className="sourceDate">
            <Engine />
            <span>
              <SnapshotDate /> snapshot
            </span>
          </span>
        </div>
        <h1>Welcome back{state.name ? ', ' + state.name : ''}</h1>
        <div className="summaryText">
          {critical} item{critical === 1 ? '' : 's'} at risk within 24 hours <em>·</em> {count}{' '}
          reorder suggestions
        </div>
      </div>
      <div className="actions">
        <button className="glass" onClick={() => navigate('/replenishment')}>
          <ShoppingCart size={17} />
          Review orders
        </button>
        <Actions welcome />
      </div>
    </div>
  )
}
