import mongoose from 'mongoose'
const N = Number,
  S = String,
  M = mongoose.Schema.Types.Mixed
function model(name, fields, indexes = []) {
  const schema = new mongoose.Schema(
    { _id: { type: S, required: true }, ...fields },
    { versionKey: false, strict: 'throw' },
  )
  for (const index of indexes) schema.index(...index)
  return mongoose.model(name, schema, name)
}
const pair = { store: S, sku: S, item: S },
  event = { ...pair, actor: S, at: Date },
  timeline = [[{ store: 1, at: -1 }], [{ item: 1, at: -1 }]]
export const Store = model('stores', { name: S })
export const Supplier = model('suppliers', { name: S })
export const Product = model('products', { ...pair, name: S })
export const Inventory = model(
  'inventory',
  {
    ...pair,
    category: S,
    supplier: S,
    date: S,
    stock: { type: N, min: 0 },
    cap: N,
    lead: N,
    moq: N,
    cost: N,
    policy: M,
    active: Boolean,
    revision: N,
    salesRevision: N,
    pending: N,
    order: S,
    forecast: S,
    decision: M,
    sales: [N],
    levels: [N],
    promo: [N],
    season: [S],
  },
  [[{ store: 1, sku: 1 }, { unique: true }], [{ supplier: 1 }]],
)
export const History = model('observations', { ...pair, date: S, units: N, raw: M }, [
  [{ item: 1, date: 1 }, { unique: true }],
])
export const Sale = model('sales', { ...event, units: N, date: S, source: S }, timeline)
export const Movement = model(
  'movements',
  { ...event, type: S, before: N, after: N, order: S, source: S },
  timeline,
)
export const Archive = model('historicalPredictions', { ...pair, date: S, split: S, raw: M }, [
  [{ store: 1, date: 1 }],
])
export const Legacy = model('historicalRecommendations', { ...pair, source: S, raw: M })
export const Metric = model('modelEvaluations', { raw: M })
export const Job = model(
  'forecastJobs',
  { phase: S, ...event, status: S, model: S, end: Date, error: S, count: N, active: Boolean },
  [[{ active: 1 }, { unique: true, partialFilterExpression: { active: true } }], [{ at: -1 }]],
)
export const Forecast = model(
  'forecasts',
  {
    ...pair,
    job: S,
    generated: Date,
    start: S,
    cutoff: S,
    snapshot: S,
    targets: [S],
    values: [N],
    revision: N,
    model: S,
  },
  [[{ item: 1, job: 1 }, { unique: true }]],
)
export const Recommendation = model(
  'recommendations',
  { ...event, revision: N, forecast: S, qty: N, status: S, decision: M },
  timeline,
)
export const Order = model(
  'purchaseOrders',
  { ...event, status: S, qty: N, received: N, supplier: S, updated: Date },
  timeline,
)
export const Audit = model('audit', { ...event, action: S, ref: S, details: M }, timeline)
export const Alert = model(
  'alerts',
  { ...event, message: S, severity: S, active: Boolean },
  timeline,
)
export const Notice = model(
  'notifications',
  { ...event, message: S, role: S, read: [S], ref: S },
  timeline,
)
export const User = model(
  'users',
  { login: S, name: S, role: S, stores: [S], hash: { type: S, select: false } },
  [[{ login: 1 }, { unique: true }]],
)
export const Session = model('sessions', { user: S, expires: Date }, [
  [{ expires: 1 }, { expireAfterSeconds: 0 }],
])
export const Settings = model('settings', {
  lift: { type: N, min: 0, max: 200, required: true },
  limit: { type: N, min: 2, max: 90, required: true },
  version: { type: N, default: 0, min: 0 },
  inherit: Boolean,
})
export const Pending = model('journal', { writes: [M] })
