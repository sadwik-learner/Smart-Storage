import { useState } from 'react'
import { Cpu, Info } from 'lucide-react'
import { useWorkspace } from '../context/Workspace'
import ForecastChart from '../charts/ForecastChart'
import { Engine, AnimatedCard } from '../components/Shared'
import { fmt } from '../utils/inventory'
export default function ModelInsights() {
  const { evaluation, open, jobs } = useWorkspace()
  const [mode, setMode] = useState('comparison')
  const metrics = evaluation.metrics,
    arima = metrics.find((x) => x.Model.startsWith('ARIMA'))
  if (!arima)
    return (
      <article className="card empty">
        Historical evaluation unavailable. Check the imported metrics.
      </article>
    )
  return (
    <>
      <article className="card model">
        <div>
          <h2>
            <Cpu size={18} />
            {arima.Model}
          </h2>
          <p>Final holdout · {fmt(arima['Total Obs'])} observations across all stores</p>
        </div>
        <Engine />
      </article>
      <div className="metrics">
        {['MAE', 'RMSE', 'WAPE (%)', 'MAPE (%)'].map((key, i) => (
          <AnimatedCard key={key} className="metric" index={i} onClick={() => open(key)}>
            <div className="label">
              {key}
              <Info size={15} />
            </div>
            <strong>{Number(arima[key]).toFixed(2)}</strong> {i < 2 ? 'units' : '%'}
          </AnimatedCard>
        ))}
      </div>
      <div className="tabs">
        {Object.entries({ comparison: 'Actual vs predicted', error: 'Forecast error' }).map(
          ([key, label]) => (
            <button key={key} className={mode === key ? 'soft' : ''} onClick={() => setMode(key)}>
              {label}
            </button>
          ),
        )}
      </div>
      <ForecastChart mode={mode} />
      <article className="card prose">
        <h2>Weighted absolute percentage error · All stores</h2>
        {metrics.map((x) => (
          <div key={x.Model}>
            <p>
              {x.Model} · {x['WAPE (%)']}%
            </p>
            <div className="gauge s3">
              <i style={{ width: x['WAPE (%)'] + '%' }} />
            </div>
          </div>
        ))}
      </article>
      <article className="card prose">
        <h2>Forecast runs</h2>
        {jobs.slice(0, 4).map((j) => (
          <p key={j._id}>
            {j.model} · {j.store || 'All stores'} · {j.status} ·{' '}
            {new Date(j.end || j.at).toLocaleString()} {j.error}
          </p>
        ))}
        <h2>Demand forecasting</h2>
        <p>
          73,100 daily records cover five stores and 20 product IDs from January 2022 through
          January 1, 2024. Categories reflect the latest record. The model excludes the dataset’s
          demand forecast field to avoid leaking sales information. The holdout compares one-day
          forecasts. Large errors make human review important.
        </p>
        <h3>Seven-day outlook</h3>
        <p>
          The operational demo fits ARIMA(1,0,0) through January 1 and forecasts at least seven
          steps. Product details show a separate 35% weekday heuristic. Festival uplift is a
          scenario applied after prediction. Historical KPI risk uses the current planning rate
          against earlier balances.
        </p>
        <h3>Order decisions</h3>
        <p>
          Stock cover equals on-hand units divided by daily demand. The reorder point includes
          supplier lead-time demand and safety stock. Economic order quantity balances ordering and
          holding costs. We apply minimums and available space, hold excess inventory and skip
          queued orders. The Python engine recalculates thresholds with simulated supplier terms.
          Sales mark the forecast stale until the next run. Orders persist in MongoDB.
        </p>
      </article>
    </>
  )
}
