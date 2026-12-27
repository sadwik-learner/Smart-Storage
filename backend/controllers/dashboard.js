import { Metric, Archive, Settings, Order, Job, Notice } from '../models/index.js'
import { summary } from './inventory.js'
import { inbox } from './orders.js'
import { scope, get } from '../services/writer.js'
import { policies } from './planning.js'
let cached
export async function evaluation({ user }) {
  if (!cached) {
    const stores = {}
    for (const x of await Archive.find({ split: 'test' }).lean()) {
      const dates = (stores[x.store] ??= {})
      const totals = (dates[x.date] ??= [0, 0, 0, 0])
      const sold = +x.raw['Units Sold'],
        pred = +x.raw.arima_1_0_0_forecast
      totals[0] += sold
      totals[1] += pred
      totals[2] += Math.abs(sold - pred)
      totals[3]++
    }
    cached = {
      stores,
      metrics: (await Metric.find().lean())
        .map((x) => x.raw)
        .filter((x) => x['Dataset Split'].startsWith('Test')),
    }
  }
  return {
    metrics: cached.metrics,
    stores: Object.fromEntries(
      Object.entries(cached.stores).filter(
        ([id]) => user.role === 'admin' || user.stores.includes(id),
      ),
    ),
  }
}
export async function dashboard(req) {
  const { user } = req
  const data = await summary(req)
  const jobs = await Job.find(user.role === 'admin' ? {} : { store: { $in: ['', ...user.stores] } })
    .sort({ at: -1 })
    .limit(10)
    .lean()
  const orders = await Order.find({ ...scope(user), status: { $ne: 'received' } }).lean()
  for (const x of data.snapshot.items) {
    delete x.levels
    if (x.sales.length) delete x.policy
    x.decision = !!x.decision
  }
  const notes = await Notice.find(inbox(user)).sort({ at: -1 }).limit(250).lean()
  const unread = await Notice.aggregate([
    { $match: { ...inbox(user), read: { $ne: user._id } } },
    { $group: { _id: '$store', count: { $sum: 1 } } },
  ])

  const planning = await policies(data.stores)
  return {
    planning,
    unread: unread.map(({ _id, count }) => ({ store: _id, count })),
    ...data,
    jobs,
    orders,
    notes: notes.map(({ read, ...n }) => ({ ...n, seen: read.includes(user._id) })),
    state: { ...planning.defaults, name: user.name || user.login },
    user,
  }
}
