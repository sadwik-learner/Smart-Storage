import { useState } from 'react'
import { PieChart, Pie, Sector, Tooltip } from 'recharts'
import { useNavigate } from 'react-router-dom'
import { Info } from 'lucide-react'
import { useReducedMotion } from 'motion/react'
import { useWorkspace } from '../context/Workspace'
import { AnimatedCounter, Tool } from '../components/Shared'
import { health } from '../utils/inventory'
import styles from './Charts.module.css'
export default function HealthChart() {
  const { rows, open } = useWorkspace(),
    navigate = useNavigate(),
    reduced = useReducedMotion()
  const [selected, set] = useState(null)
  const data = (rows.some((x) => x.status === 4) ? [...health, 'No forecast'] : health).map(
    (name, i) => ({
      name,
      value: rows.filter((x) => x.status === i).length,
      fill: 'var(--' + ['mint', 'amber', 'coral', 'violet', 'muted'][i] + ')',
      status: i,
    }),
  )
  const go = (i) => navigate('/inventory?health=' + i)
  return (
    <article className="card health">
      <h2>
        Inventory health{' '}
        <Tool icon={Info} label="How health is calculated" onClick={() => open('health')} />
      </h2>
      <div className="ring">
        <div className={styles.pie}>
          <PieChart width={167} height={167}>
            <Pie
              data={data.filter((x) => x.value)}
              dataKey="value"
              startAngle={90}
              endAngle={-270}
              innerRadius={57}
              outerRadius={77}
              stroke="none"
              paddingAngle={3}
              animationDuration={980}
              isAnimationActive={!reduced}
              shape={(props) => (
                <Sector
                  {...props}
                  outerRadius={props.outerRadius + (selected === props.payload.status ? 4 : 0)}
                  opacity={selected === null || selected === props.payload.status ? 1 : 0.65}
                />
              )}
              onMouseEnter={(p) => set(p.payload.status)}
              onMouseLeave={() => set(null)}
              onClick={(p) => go(p.payload.status)}
            />
            <Tooltip
              contentStyle={{
                background: 'var(--layer)',
                border: '1px solid var(--edge)',
                borderRadius: 10,
              }}
              itemStyle={{ color: 'var(--ink)' }}
            />
          </PieChart>
        </div>
        <div className="center">
          <strong>
            {selected === null || !data[selected] ? (
              <AnimatedCounter value={rows.length} />
            ) : (
              data[selected].value
            )}
          </strong>
          <span>{data[selected]?.name || 'Total items'}</span>
        </div>
      </div>
      <div className="legend">
        {data.map(({ name, value, fill }, i) => (
          <button
            key={name}
            className={selected === i ? 'lit' : ''}
            onMouseEnter={() => set(i)}
            onMouseLeave={() => set(null)}
            onFocus={() => set(i)}
            onBlur={() => set(null)}
            onClick={() => go(i)}
          >
            <i style={{ background: fill }} />
            {name}
            <b>{value}</b>
            <span>{Math.round((value * 100) / Math.max(1, rows.length))}%</span>
          </button>
        ))}
      </div>
    </article>
  )
}
