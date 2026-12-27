import Movements from './Movements'
import { useNavigate } from 'react-router-dom'
import { useWorkspace } from '../context/Workspace'
import { duration, fmt, mean, sum } from '../utils/inventory'
import { Facts, StockFacts, Item, StatusBadge } from './Shared'
export default function ProductDetail({ item: x }) {
  const { open, setStore, user, orders, action, busy } = useWorkspace(),
    navigate = useNavigate()
  const promo = x.sales.slice(-28).filter((_, i) => x.promo.at(i - 28))
  const order = orders.find((o) => o._id === x.order)
  const owner = user.role !== 'manager',
    manager = user.role !== 'owner'
  if (!x.decision)
    return (
      <>
        <Item item={x} />
        <Movements item={x} />
        <p>
          {x.stock} on hand · No aligned forecast. A historical series and a completed job are
          required.
        </p>
      </>
    )
  return (
    <>
      <div className="panel">
        <Item item={x} />
        {x.store}
        <StatusBadge item={x} />
      </div>
      <div className="summary">
        <h3>
          {x.pending
            ? 'Warehouse queue · ' + x.pending + ' units'
            : x.qty
              ? 'Order ' + x.qty + ' units now'
              : x.required
                ? 'Storage capacity blocked'
                : x.status === 3
                  ? 'Pause orders · Review markdowns'
                  : x.rejected
                    ? 'Proposal rejected'
                    : x.stale
                      ? 'Stale forecast'
                      : 'No order needed'}
        </h3>
        <p>
          {x.stock} units on hand at {x.daily.toFixed(1)} units/day gives {duration(x)} of cover.
          Supplier {x.supplier} takes {x.lead} days.{' '}
          {x.cover != null && x.cover < x.lead ? 'Consider expedited delivery or a transfer.' : ''}
        </p>
        {x.required && !x.qty && <p>Clear space or negotiate a smaller minimum order.</p>}
      </div>
      {x.capacityWarning && (
        <p className="capacity">Above simulated capacity. Further intake blocked.</p>
      )}
      <StockFacts item={x} />
      <p>
        ARIMA trained {x.start} – {x.cutoff}. Generated {new Date(x.generated).toLocaleString()}.
      </p>
      <details>
        <summary>Compare the seven-day outlook</summary>
        <p>Planned · {x.future.map(fmt).join(' / ')}</p>
        <p>ARIMA · {x.rawForecast.slice(0, 7).map(fmt).join(' / ')}</p>
        <p>Weekday heuristic including any uplift · {x.heuristic.map(fmt).join(' / ')}</p>
      </details>
      {manager && order?.status === 'acknowledged' && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            action(
              '/orders/' + x.order + '/receive',
              { remaining: x.pending, units: +new FormData(e.currentTarget).get('units') },
              'Receipt recorded',
            )
          }}
        >
          <label>
            Units received
            <input
              name="units"
              type="number"
              min="1"
              max={x.pending}
              required
              key={x.pending}
              defaultValue={x.pending}
            />
          </label>
          <button className="primary" disabled={busy}>
            Record receipt
          </button>
        </form>
      )}
      <Facts
        values={{
          '14-day sales / day': x.avg.toFixed(1),
          'Next 7 days': fmt(sum(x.future)) + ' units',
          'Promotion / holiday sales¹': promo.length ? fmt(mean(promo)) + ' / day' : 'No events',
          'Latest season': x.season.at(-1),
        }}
      />
      <Movements item={x} />
      <p>¹ Last 28 days. Approvals notify the local warehouse queue only.</p>
      <div className="actions">
        <button
          className="outline"
          onClick={() => {
            open(null)
            setStore(x.store)
            navigate('/forecast?product=' + x.id)
          }}
        >
          See forecast
        </button>
        {owner && !!x.qty && (
          <>
            <button
              disabled={busy}
              className="outline"
              onClick={() =>
                action('/recommendations/' + x.rec + '/reject', {}, 'Proposal rejected')
              }
            >
              Reject
            </button>
            <button
              disabled={busy}
              className="primary"
              onClick={() =>
                action('/recommendations/' + x.rec + '/approve', {}, 'Order sent to warehouse')
              }
            >
              Approve {x.qty} units
            </button>
          </>
        )}
        {manager && order?.status === 'approved' && (
          <button
            className="primary"
            disabled={busy}
            onClick={() => action('/orders/' + x.order + '/acknowledge', {}, 'Order acknowledged')}
          >
            Acknowledge
          </button>
        )}
      </div>
    </>
  )
}
