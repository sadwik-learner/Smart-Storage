import { parse } from 'csv-parse/sync'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { connect, close, root } from './config/db.js'
import {
  Store,
  Supplier,
  History,
  Inventory,
  Archive,
  Legacy,
  Metric,
  Product,
  Settings,
} from './models/index.js'
const csv = (p) =>
  parse(readFileSync(root + p + '.csv'), { columns: true, bom: true, skip_empty_lines: true })
function pair(r) {
  const store = r['Store ID'] || r.store_id,
    sku = r['Product ID'] || r.product_id
  return { store, sku, item: store + '-' + sku }
}
async function insert(model, rows) {
  const existing = new Set((await model.find({}, '_id').lean()).map((x) => x._id))
  const fresh = rows.filter((r) => !existing.has(r._id))
  for (let i = 0; i < fresh.length; i += 2000) await model.insertMany(fresh.slice(i, i + 2000))
  console.log(model.modelName, fresh.length, 'added, total', await model.countDocuments())
}
async function seed() {
  const data = csv('dataset/retail_inventory_with_operations')
  const original = csv('dataset/retail_store_inventory')
  assert.equal(data.length, original.length)
  const snapshot = JSON.parse(readFileSync(root + 'web/snapshot.json'))
  const latest = new Map(),
    suppliers = new Set()
  const observations = data.map((raw, i) => {
    for (const key in original[i])
      assert.equal(
        +raw[key] === +original[i][key] || raw[key] === original[i][key],
        true,
        key + ' row ' + i,
      )
    const p = pair(raw)
    suppliers.add(raw.supplier_id)
    if (raw.Date === snapshot.date) latest.set(p.item, raw)
    return { ...p, _id: p.item + '@' + raw.Date, date: raw.Date, units: +raw['Units Sold'], raw }
  })
  const rows = snapshot.items.map((x) => {
    const r = latest.get(x.id)
    assert.equal(+r['Inventory Level'], x.stock.at(-1))
    return {
      ...pair(r),
      _id: x.id,
      date: snapshot.date,
      category: r.Category,
      supplier: r.supplier_id,
      stock: +r['Inventory Level'],
      cap: +r.storage_capacity_units,
      lead: +r.lead_time_days,
      moq: +r.minimum_order_quantity,
      cost: +r.unit_cost,
      policy: r,
      active: true,
      revision: 0,
      salesRevision: 0,
      pending: 0,
      sales: x.sales,
      levels: x.stock,
      promo: x.promo,
      season: x.season,
    }
  })
  console.log(
    'Original rows verified',
    data.length,
    'above cap',
    rows.filter((x) => x.stock > x.cap).length,
  )
  await insert(History, observations)
  await insert(
    Store,
    [...new Set(rows.map((x) => x.store))].map((_id) => ({ _id, name: _id })),
  )
  await insert(
    Supplier,
    [...suppliers].map((_id) => ({ _id, name: _id })),
  )
  await insert(
    Product,
    rows.map(({ store, sku, item }) => ({ _id: item, item, store, sku, name: sku })),
  )
  await insert(Inventory, rows)
  await insert(Settings, [{ _id: 'demo', lift: 0, limit: 3 }])
  for (const split of ['val', 'test']) {
    const base = new Map(
      csv('data/processed/baseline_predictions_' + split).map((r) => [pair(r).item + r.Date, r]),
    )
    await insert(
      Archive,
      csv('data/processed/arima_predictions_' + split).map((r) => {
        const p = pair(r),
          b = base.get(p.item + r.Date)
        assert.equal(+b['Units Sold'], +r['Units Sold'])
        return { ...p, _id: split + p.item + r.Date, split, date: r.Date, raw: { ...b, ...r } }
      }),
    )
  }
  await insert(
    Metric,
    csv('data/processed/baseline_model_comparison').map((raw) => ({
      _id: raw.Model + raw['Dataset Split'],
      raw,
    })),
  )
  for (const source of ['arima', 'demo'])
    await insert(
      Legacy,
      csv('outputs/' + source + '_replenishment_recommendations').map((raw) => ({
        ...pair(raw),
        _id: source + pair(raw).item,
        source,
        raw,
      })),
    )
}
await connect()
try {
  await seed()
} finally {
  await close()
}
