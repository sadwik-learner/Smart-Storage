import { useState } from 'react'
import { useWorkspace } from '../context/Workspace'
const fields = {
  stores: ['id', 'name'],
  suppliers: ['id', 'name'],
  products: ['store', 'sku', 'name'],
  inventory: [
    'item',
    'category',
    'supplier',
    'stock',
    'cap',
    'lead',
    'moq',
    'cost',
    'orderingCost',
    'holdingCost',
  ],
}
const labels = {
  id: 'Code',
  name: 'Display name',
  store: 'Store code',
  sku: 'Product code',
  item: 'Store-product key (S001-P0001)',
  category: 'Category',
  supplier: 'Supplier code',
  stock: 'Opening quantity',
  cap: 'Storage capacity',
  lead: 'Lead time (days)',
  moq: 'Minimum order',
  cost: 'Unit cost',
  orderingCost: 'Cost per order',
  holdingCost: 'Annual holding cost per unit',
}
export default function Catalog() {
  const { all, busy, mutate } = useWorkspace()
  const [resource, setResource] = useState('stores'),
    [key, setKey] = useState(''),
    [error, setError] = useState('')
  const inventory = resource === 'inventory',
    existing = inventory && all.find((x) => x.item === key)
  const names = existing
    ? fields.inventory.filter(
        (n) =>
          !['item', 'stock'].includes(n) &&
          (!existing.sales.length || !['orderingCost', 'holdingCost'].includes(n)),
      )
    : key && !inventory
      ? ['name']
      : fields[resource]
  async function submit(e) {
    e.preventDefault()
    const form = e.currentTarget
    const body = Object.fromEntries(new FormData(form))
    for (const name of names)
      if (fields.inventory.indexOf(name) >= 3) body[name] = Number(body[name])
    if (existing) body.revision = existing.revision
    const archive = e.nativeEvent.submitter?.value === 'archive'
    if (
      archive &&
      !window.confirm('Archive ' + key + '? This removes it from the active inventory.')
    )
      return
    try {
      if (
        await mutate(
          '/' + resource + (key ? '/' + encodeURIComponent(key) : ''),
          body,
          'Catalog updated',
          archive ? 'DELETE' : key ? 'PUT' : 'POST',
        )
      ) {
        setError('')
        form.reset()
        setKey('')
      }
    } catch (err) {
      setError(err.message)
    }
  }
  return (
    <details>
      <summary>Manage stores, suppliers, products and inventory</summary>
      <p>
        Create the store and supplier first. Register the product for a store, then add its
        inventory. New items need historical sales before forecasting.
      </p>
      <label>
        Catalog
        <select
          value={resource}
          onChange={(e) => {
            setResource(e.target.value)
            setKey('')
            setError('')
          }}
        >
          {Object.keys(fields).map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </label>
      {inventory ? (
        <label>
          Record
          <select value={key} onChange={(e) => setKey(e.target.value)}>
            <option value="">New inventory</option>
            {all.map((x) => (
              <option key={x.id}>{x.id}</option>
            ))}
          </select>
        </label>
      ) : (
        <label>
          Existing code to rename (leave blank to create)
          <input value={key} onChange={(e) => setKey(e.target.value.toUpperCase())} />
        </label>
      )}
      <form key={resource + key} onSubmit={submit}>
        {names.map((n) => {
          const numeric = fields.inventory.indexOf(n) >= 3
          return (
            <label key={n}>
              {labels[n]}
              <input
                name={n}
                type={numeric ? 'number' : 'text'}
                min={numeric ? 0 : undefined}
                step={['cost', 'orderingCost', 'holdingCost'].includes(n) ? 'any' : undefined}
                defaultValue={
                  existing?.[n] ??
                  existing?.policy?.[
                    n === 'orderingCost' ? 'ordering_cost' : 'annual_holding_cost_per_unit'
                  ] ??
                  ''
                }
                required
              />
            </label>
          )
        })}
        <button disabled={busy} className="primary">
          {key ? 'Update' : 'Create'}
        </button>
        {existing && (
          <button className="outline" disabled={busy} formNoValidate value="archive">
            Archive item
          </button>
        )}
        {error && <p role="alert">{error}</p>}
      </form>
    </details>
  )
}
