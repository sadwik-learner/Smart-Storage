import { useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { useWorkspace } from '../context/Workspace'
import { duration, fmt, reason } from '../utils/inventory'
import { Gauge, Item, AnimatedCard, AnimatedCounter, StockFacts } from './Shared'
import Pagination from './Pagination'
function Decision({ item: x, index, alert }) {
  const { open } = useWorkspace()
  const priority =
    x.capacityWarning || x.stale ? 1 : x.pending || x.status === 3 ? 3 : x.status === 2 ? 2 : 1
  return (
    <AnimatedCard index={index} className={'decision s' + priority}>
      <div className="panel">
        <Item item={x} />
        <span>
          {x.store} · {x.supplier}
        </span>
        <span className={'badge s' + priority}>
          {alert
            ? ['', 'Warning', 'Critical', 'Information'][priority]
            : x.pending
              ? 'Queued'
              : x.cover < 1
                ? 'Urgent'
                : x.cover < x.lead
                  ? 'At risk'
                  : 'Review'}
        </span>
      </div>
      <h3>{alert || !x.qty ? reason(x) : 'Order ' + fmt(x.qty) + ' units'}</h3>
      <div className="panel">
        <span>{x.stock} on hand</span>
        <span>ROP {x.point}</span>
      </div>
      <Gauge item={x} threshold />
      <p>
        {duration(x)} of cover · {x.lead}-day lead time
      </p>
      <details>
        <summary>Decision details</summary>
        <StockFacts item={x} />
        <p>
          {x.pending
            ? 'Already approved for local warehouse review.'
            : x.stale || x.capacityWarning
              ? reason(x)
              : x.rejected
                ? 'The owner rejected this proposal.'
                : x.status === 3
                  ? 'Hold replenishment while sales trail demand.'
                  : x.qty
                    ? 'Stock is at or below the reorder point. The suggested quantity respects supplier minimums and available space.'
                    : x.required
                      ? 'Space available is below the supplier minimum. Review storage before ordering.'
                      : 'Stock remains above the reorder point.'}
        </p>
      </details>
      <button className="soft" onClick={() => open(x.id)}>
        {x.pending ? 'Manage' : x.qty ? 'Review' : 'Details'}
        <ArrowRight size={15} />
      </button>
    </AnimatedCard>
  )
}
export default function DecisionList({ groups, alert = false }) {
  const [active, setActive] = useState(Object.keys(groups)[0])
  const { store } = useWorkspace()
  return (
    <>
      <div className="tabs">
        {Object.entries(groups).map(([key, items]) => (
          <button
            key={key}
            aria-pressed={active === key}
            className={active === key ? 'soft' : ''}
            onClick={() => setActive(key)}
          >
            {key}
            <b>
              <AnimatedCounter value={items.length} />
            </b>
          </button>
        ))}
      </div>
      <Pagination key={store + active} data={groups[active]} size={6}>
        {(slice) => (
          <div className="decisions">
            {slice.map((x, i) => (
              <Decision key={x.id} index={i} item={x} alert={alert} />
            ))}
          </div>
        )}
      </Pagination>
    </>
  )
}
