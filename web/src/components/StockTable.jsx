import { ArrowUp, ArrowDown, ArrowUpDown } from 'lucide-react'
import { duration, fmt, sum } from '../utils/inventory'
import { useWorkspace } from '../context/Workspace'
import { Item, Empty, Gauge, StatusBadge } from './Shared'
export default function StockTable({ data, mode = 'order', sort, direction, onSort }) {
  const { open } = useWorkspace()
  if (!data.length) return <Empty />
  const inv = mode === 'inventory',
    pred = mode === 'forecast'
  const cols = [
    ['sku', 'Product'],
    ['store', 'Store'],
    ['stock', 'On hand'],
    ['daily', pred ? 'Next 7 days' : 'Daily demand'],
    ['cover', 'Stockout in'],
    inv ? ['status', 'Health'] : pred ? ['lead', 'Lead time'] : ['qty', 'Order qty'],
    ['', ''],
  ]
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            {cols.map(([key, title]) => {
              const Icon = sort === key ? (direction === 1 ? ArrowUp : ArrowDown) : ArrowUpDown
              return (
                <th
                  key={key}
                  aria-sort={
                    sort === key ? (direction === 1 ? 'ascending' : 'descending') : undefined
                  }
                >
                  {key && inv ? (
                    <button onClick={() => onSort(key)}>
                      {title}
                      <Icon size={13} />
                    </button>
                  ) : (
                    title
                  )}
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>
          {data.map((x, i) => {
            const cells = [
              <Item item={x} />,
              x.store,
              <>
                {fmt(x.stock)} units{inv && <Gauge item={x} />}
              </>,
              x.status === 4 ? '—' : fmt(pred ? sum(x.future) : x.daily) + ' units',
              <span className={'badge s' + Math.min(x.status, 2)}>{duration(x)}</span>,
              inv ? <StatusBadge item={x} /> : pred ? x.lead + ' days' : <b>{x.qty} units</b>,
              <button className="soft">{inv || pred ? 'Details' : 'Review'}</button>,
            ]
            return (
              <tr key={x.id} style={{ '--i': i }} onClick={() => open(x.id)}>
                {cells.map((cell, j) => (
                  <td key={j} data-label={cols[j][1]}>
                    {cell}
                  </td>
                ))}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
