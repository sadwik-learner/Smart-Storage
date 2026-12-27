import { createHash } from 'node:crypto'
import { z } from 'zod'
import { parse } from 'csv-parse/sync'
import { Store, Product, Supplier, Inventory, Movement, Sale, Audit } from '../models/index.js'
import { commit, put, scope, get, stock, access, audit } from '../services/writer.js'
import { update } from '../services/decisions.js'
import { check } from '../middleware/errors.js'
export const code = z.string().regex(/^[A-Z0-9]{1,24}$/)
const name = z.string().trim().min(1).max(80)
const amount = z.number().int().min(0).max(999999)
const positive = amount.min(1)
export const catalogs = { stores: Store, products: Product, suppliers: Supplier }
export function list(model) {
  return async ({ user, query }) => {
    const filter =
      model === Supplier
        ? {}
        : model === Store && user.role !== 'admin'
          ? { _id: { $in: user.stores } }
          : model === Store
            ? {}
            : scope(user)
    if (query.item && model !== Supplier && model !== Store)
      filter.item = z.string().parse(query.item)
    const q = model.find(filter)
    if ([Sale, Movement, Audit].includes(model)) q.sort({ at: -1 }).limit(500)
    return q.lean()
  }
}
export function catalog(model) {
  return async ({ user, params, body }) => {
    let row
    if (params.id) row = { ...(await get(model, params.id)), name: name.parse(body.name) }
    else {
      const product = model === Product
      const id = product ? code.parse(body.store) + '-' + code.parse(body.sku) : code.parse(body.id)
      if (product) await get(Store, body.store)
      check(!(await model.exists({ _id: id })), 'Already exists', 409)
      row = {
        _id: id,
        name: name.parse(body.name),
        ...(product ? { store: body.store, sku: body.sku, item: id } : {}),
      }
    }
    await commit([put(model, row), audit(user, 'save ' + model.modelName, row, row._id)])
    return row
  }
}
const fields = z.object({
  category: name,
  supplier: code,
  cap: positive,
  lead: positive.max(30),
  moq: positive,
  cost: z.number().positive().max(1e8),
})
export async function edit({ params, user, body, method }) {
  const writes = []
  let x
  if (!params.id) {
    const p = await get(Product, z.string().parse(body.item))
    check(!(await Inventory.exists({ _id: p.item })), 'Inventory exists', 409)
    x = {
      _id: p.item,
      item: p.item,
      store: p.store,
      sku: p.sku,
      stock: amount.parse(body.stock),
      revision: 0,
      pending: 0,
      salesRevision: 0,
      active: true,
      date: '2024-01-01',
      sales: [],
      levels: [],
      policy: {},
    }
    writes.push(movement(user, x, 'opening', 0, 'manual'))
  } else {
    x = await stock(user, params.id)
    check(!x.pending && x.revision === body?.revision, 'Open order or obsolete revision', 409)
  }
  if (method === 'DELETE') x.active = false
  else {
    Object.assign(x, fields.parse(body))
    await get(Supplier, x.supplier)
    check(x.cap >= x.stock && x.cap >= x.moq, 'Check capacity')
    if (x.sales.length === 0)
      x.policy = {
        safety_stock_policy: 'fixed_days',
        safety_days: 1,
        ordering_cost: z.number().min(0.0001).max(1e8).parse(body.orderingCost),
        annual_holding_cost_per_unit: z.number().min(0.0001).max(1e8).parse(body.holdingCost),
      }
  }
  await update([x], writes)
  await commit([...writes, audit(user, method, x, x.item)])
  return x
}
export function movement(user, x, type, before, source, order) {
  return put(Movement, {
    _id: crypto.randomUUID(),
    at: new Date(),
    actor: user._id,
    store: x.store,
    item: x.item,
    sku: x.sku,
    type,
    before,
    after: x.stock,
    source,
    order,
  })
}
const transaction = z.object({
  store: code,
  sku: code,
  type: z.enum(['sale', 'receipt', 'count']),
  units: amount,
})
export async function transact({ user, body, path }) {
  let records = body.records
  if (path === '/sales' || path === '/pos') records = [{ ...body, type: 'sale' }]
  if (path === '/imports') {
    const csv = z.string().max(100000).parse(body.csv)
    try {
      const [head, ...rows] = parse(csv, { trim: true, skip_empty_lines: true, bom: true })
      check(head.join(',').toLowerCase() === 'store,product,type,units')
      records = rows.map(([store, sku, type, n]) => ({
        store,
        sku,
        type,
        units: /^\d{1,6}$/.test(n) ? Number(n) : null,
      }))
    } catch {
      check(false, 'Expected store,product,type,units CSV')
    }
  }
  const batch = z.array(transaction).min(1).max(500).parse(records)
  const items = new Map(),
    writes = []
  if (body.requestId !== undefined) {
    const id = 'transaction:' + user._id + ':' + z.string().uuid().parse(body.requestId)
    for (const r of batch) access(user, r.store)
    const fingerprint = createHash('sha256')
      .update(JSON.stringify([path, batch]))
      .digest('hex')
    const previous = await Audit.findById(id).lean()
    if (previous) {
      check(previous.ref === fingerprint, 'Request ID already used', 409)
      return { processed: batch.length, replayed: true }
    }
    writes.push(
      put(Audit, {
        _id: id,
        actor: user._id,
        at: new Date(),
        action: 'transaction',
        ref: fingerprint,
      }),
    )
  }
  for (const { store, sku, type, units } of batch) {
    const id = store + '-' + sku
    const x = items.get(id) || (await stock(user, id))
    const before = x.stock
    check(type === 'count' || units > 0, 'Units must be positive')
    if (type === 'sale') {
      check(units <= before, 'Insufficient stock', 409)
      x.stock -= units
      x.salesRevision++
      if (x.sales.length) x.sales[x.sales.length - 1] += units
      writes.push(
        put(Sale, {
          _id: crypto.randomUUID(),
          store,
          sku,
          item: id,
          date: x.date,
          at: new Date(),
          units,
          source: path,
          actor: user._id,
        }),
      )
    } else {
      check(!x.pending, 'Receive outstanding orders through warehouse', 409)
      x.stock = type === 'count' ? units : before + units
      check(x.stock <= before || x.stock <= x.cap, 'Insufficient capacity', 409)
    }
    writes.push(movement(user, x, type, before, path))
    items.set(id, x)
  }
  await update([...items.values()], writes)
  await commit(writes)
  return { processed: batch.length }
}
export function view(x) {
  return { ...x, id: x.item, capacityWarning: x.stock > x.cap, ...x.decision }
}
export async function summary({ user }) {
  const products = new Map(
    (await Product.find(scope(user), 'name').lean()).map((x) => [x._id, x.name]),
  )
  const items = (await Inventory.find({ ...scope(user), active: true }).lean()).map((x) => ({
    ...view(x),
    name: products.get(x.item),
  }))
  return {
    snapshot: { date: '2024-01-01', items },
    stores: (await list(Store)({ user, query: {} })).map((x) => x._id).sort(),
    stock: items.reduce((n, x) => n + x.stock, 0),
  }
}
