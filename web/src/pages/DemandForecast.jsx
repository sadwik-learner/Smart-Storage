import { useState } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import { Info } from 'lucide-react'
import ForecastChart from '../charts/ForecastChart'
import { useWorkspace } from '../context/Workspace'
import Pagination from '../components/Pagination'
import StockTable from '../components/StockTable'
export default function DemandForecast() {
  const { rows, store } = useWorkspace()
  const [params, setParams] = useSearchParams(),
    navigate = useNavigate()
  const [raw, toggle] = useState(false)
  const product = rows.find((x) => x.id === params.get('product'))
  const data = product ? [product] : rows
  return (
    <>
      <div className="panel">
        <select
          aria-label="Product"
          value={product?.id || ''}
          onChange={(e) =>
            setParams(e.target.value ? { product: e.target.value } : {}, { replace: true })
          }
        >
          <option value="">All products</option>
          {rows.map((x) => (
            <option key={x.id} value={x.id}>
              {x.sku} · {x.store} · {x.category}
            </option>
          ))}
        </select>
        <button className="link" onClick={() => navigate('/model-insights')}>
          Forecast method <Info size={16} />
        </button>
      </div>
      <div className="summaryTools">
        <button className="soft" aria-pressed={raw} onClick={() => toggle(!raw)}>
          {raw ? 'Show planned demand' : 'Show raw ARIMA'}
        </button>
        <span>
          Chart · {raw ? 'Original model output' : 'Planned demand'} · 2–8 Jan 2024. Table shows
          planned units.
        </span>
      </div>
      <ForecastChart data={data} raw={raw} />
      <article className="card">
        <div className="panel">
          <h2>Demand by product</h2>
        </div>
        <Pagination data={data} key={product?.id || store}>
          {(slice) => <StockTable mode="forecast" data={slice} />}
        </Pagination>
      </article>
    </>
  )
}
