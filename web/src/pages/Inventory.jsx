import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ArrowDown, ArrowUp } from 'lucide-react'
import { useWorkspace } from '../context/Workspace'
import { health, matches } from '../utils/inventory'
import StockTable from '../components/StockTable'
import Category from '../components/Category'
import Pagination from '../components/Pagination'
import { Tool } from '../components/Shared'
export default function Inventory() {
  const { rows, store, category } = useWorkspace()
  const [params, setParams] = useSearchParams()
  const filter = params.get('health') || ''
  const [term, setTerm] = useState('')
  const [sort, setSort] = useState('cover'),
    [dir, setDir] = useState(1)
  const onSort = (s) => {
    setDir(s === sort ? -dir : 1)
    setSort(s)
  }
  const data = rows
    .filter((x) => (!filter || x.status === +filter) && matches(x, term))
    .sort(
      (a, b) =>
        dir *
        (typeof a[sort] === 'string'
          ? a[sort].localeCompare(b[sort])
          : (a[sort] ?? Number.MAX_SAFE_INTEGER) - (b[sort] ?? Number.MAX_SAFE_INTEGER)),
    )
  return (
    <article className="card">
      <div className="panel">
        <h2>Stock levels</h2>
        <Category />
        <div className="mobileSort">
          <select aria-label="Sort" value={sort} onChange={(e) => onSort(e.target.value)}>
            {Object.entries({
              cover: 'Stockout',
              stock: 'Stock',
              daily: 'Demand',
              sku: 'Product',
              store: 'Store',
              status: 'Health',
            }).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <Tool
            icon={dir === 1 ? ArrowUp : ArrowDown}
            label="Reverse sort"
            onClick={() => onSort(sort)}
          />
        </div>
        <div className="actions">
          <input
            id="find"
            type="search"
            aria-label="Find inventory"
            placeholder="Search inventory…"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
          />
          <select
            aria-label="Health"
            value={filter}
            onChange={(e) =>
              setParams(e.target.value ? { health: e.target.value } : {}, { replace: true })
            }
          >
            <option value="">All statuses</option>
            {[...health, 'No forecast'].map((h, i) => (
              <option key={h} value={i}>
                {h}
              </option>
            ))}
          </select>
        </div>
      </div>
      <Pagination key={[store, category, filter, term, sort, dir].join(':')} data={data}>
        {(slice) => (
          <StockTable mode="inventory" data={slice} sort={sort} direction={dir} onSort={onSort} />
        )}
      </Pagination>
    </article>
  )
}
