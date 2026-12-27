import { useId } from 'react'
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceArea,
  ReferenceLine,
} from 'recharts'
import { useReducedMotion } from 'motion/react'
import { useWorkspace } from '../context/Workspace'
import { sum, fmt } from '../utils/inventory'
import styles from './Charts.module.css'
const date = (d) =>
  new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
function outlook(rows, period, start, raw) {
  return Array.from({ length: period + 7 }, (_, i) => {
    const day = i - period + 1,
      point = { date: date(Date.parse(start) + day * 86400000) }
    if (day <= 0) point.actual = sum(rows.map((x) => x.sales.at(day - 1)))
    if (day >= 0)
      point.forecast =
        day === 0 ? point.actual : sum(rows.map((x) => (raw ? x.rawForecast : x.future)[day - 1]))
    return point
  })
}
function holdout(evaluation, store, period, n) {
  const sets = Object.entries(evaluation.stores)
    .filter(([s]) => !store || s === store)
    .map(([, v]) => v)
  return Object.keys(sets[0] || {})
    .sort()
    .slice(-period)
    .map((d) => {
      const total = (i) => sum(sets.map((x) => x[d][i]))
      return { date: date(d), actual: total(0), forecast: total(1), error: total(2) / total(3) }
    })
}
function Tip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  return (
    <div role="status" className={styles.tooltip}>
      <b>{label}</b>
      {payload.map((p) => (
        <div key={p.dataKey}>
          {p.name}
          <b>{p.dataKey === 'error' ? p.value.toFixed(2) : fmt(p.value)}</b>
        </div>
      ))}
    </div>
  )
}
export default function ForecastChart({ data, mode = 'future', raw = false }) {
  const { snapshot, evaluation, rows, store, period, setPeriod } = useWorkspace()
  const future = mode === 'future',
    error = mode === 'error',
    reduced = useReducedMotion(),
    id = useId()
  const series = future
    ? outlook(
        (data || rows).filter((x) => x.decision),
        period,
        snapshot.date,
        raw,
      )
    : holdout(evaluation, store, period, rows.length)
  if (!series.length || (future && !(data || rows).some((x) => x.decision)))
    return <article className="card empty">No forecast data for this selection.</article>
  const label = !future
    ? 'Holdout prediction'
    : raw
      ? 'Raw ARIMA'
      : (data || rows).some((x) => x.daily > x.rate)
        ? 'Scenario'
        : 'ARIMA'
  const color = error ? 'var(--coral)' : 'var(--violet)'
  const line = {
    type: 'monotone',
    strokeWidth: 2.6,
    dot: false,
    activeDot: { r: 5 },
    isAnimationActive: !reduced,
    animationDuration: 950,
    animationEasing: 'ease-out',
  }
  return (
    <article className="card chart">
      <div className="panel">
        <h2>
          {future ? 'Demand forecast' : error ? 'Daily mean absolute error' : 'Actual vs predicted'}
        </h2>
        <select aria-label="Period" value={period} onChange={(e) => setPeriod(+e.target.value)}>
          {[7, 14, 30, 60].map((n) => (
            <option key={n} value={n}>
              Last {n} days
            </option>
          ))}
        </select>
      </div>
      <div className="keys">
        {error ? (
          'Error per item · units'
        ) : (
          <>
            <i />
            Actual sales
            <i />
            {label}
          </>
        )}
        <span>{future ? '7-day outlook' : 'Holdout'}</span>
      </div>
      <div className={styles.plot}>
        <ResponsiveContainer width="100%" height="100%" minWidth={1} minHeight={1}>
          <AreaChart
            data={series}
            margin={{ top: 12, bottom: 0, right: 20, left: 0 }}
            accessibilityLayer
          >
            <defs>
              {[color, 'var(--mint)'].map((c, i) => (
                <linearGradient key={i} id={id + i} x2="0" y2="1">
                  <stop stopColor={c} stopOpacity=".32" />
                  <stop offset="1" stopColor={c} stopOpacity=".02" />
                </linearGradient>
              ))}
            </defs>
            <CartesianGrid vertical={false} stroke="var(--grid)" strokeDasharray="4 5" />
            <XAxis
              dataKey="date"
              minTickGap={30}
              tickMargin={9}
              tick={{ fill: 'var(--muted)', fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              width={51}
              tickFormatter={fmt}
              tick={{ fill: 'var(--muted)', fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              domain={['auto', 'auto']}
            />
            {future && (
              <ReferenceArea
                x1={series[period - 1].date}
                x2={series.at(-1).date}
                fill="var(--mint)"
                fillOpacity={0.05}
              />
            )}
            {future && (
              <ReferenceLine
                x={series[period - 1].date}
                stroke="var(--mint)"
                strokeDasharray="4 4"
              />
            )}
            <Tooltip content={<Tip />} isAnimationActive={!reduced} />
            <Area
              {...line}
              name={error ? 'MAE' : 'Sales'}
              dataKey={error ? 'error' : 'actual'}
              stroke={color}
              fill={'url(#' + id + '0)'}
              fillOpacity={1}
            />
            {!error && (
              <Area
                {...line}
                name={label}
                dataKey="forecast"
                stroke="var(--mint)"
                strokeDasharray="5 4"
                fill={'url(#' + id + '1)'}
                fillOpacity={future ? 1 : 0.25}
              />
            )}
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </article>
  )
}
