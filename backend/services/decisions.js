import { Inventory, Forecast, Settings, Recommendation, Alert, Notice } from '../models/index.js'
import { put, get } from './writer.js'
import { python } from './python.js'
export function notice(x, role, message, ref) {
  return put(Notice, {
    _id: crypto.randomUUID(),
    item: x.item,
    store: x.store,
    role,
    message,
    ref,
    at: new Date(),
    read: [],
  })
}
export async function update(items, writes, forecasts, settings) {
  const plans =
    forecasts ||
    (await Forecast.find({ _id: { $in: items.map((x) => x.forecast).filter(Boolean) } }).lean())
  const overrides = settings
    ? []
    : await Settings.find({
        inherit: { $ne: true },
        _id: { $in: items.map((x) => 'store:' + x.store) },
      }).lean()
  const defaults = settings || (await get(Settings, 'demo'))
  const prior = new Map(
    (
      await Recommendation.find({
        _id: { $in: items.filter((x) => x.decision?.qty).map((x) => x.decision.rec) },
      }).lean()
    ).map((r) => [r._id, r]),
  )
  const eligible = items
    .map((x) => {
      const { lift, limit } = overrides.find((o) => o._id === 'store:' + x.store) || defaults
      return { ...x, lift, limit, prediction: plans.find((f) => f._id === x.forecast) }
    })
    .filter(
      (x) => x.active && x.prediction?.snapshot === x.date && x.prediction.values.length >= x.lead,
    )
  const decisions = eligible.length ? await python('decision', eligible) : []
  for (const x of items) {
    const previous = x.decision
    if (previous?.qty) {
      const rec = prior.get(previous.rec) || (await get(Recommendation, previous.rec))
      if (
        rec.status === 'open' &&
        !writes.some((w) => w.model === Recommendation.modelName && w.row._id === rec._id)
      )
        writes.push(put(Recommendation, { ...rec, status: 'superseded' }))
    }
    x.revision++
    const d = decisions[eligible.findIndex((y) => y.item === x.item)]
    x.decision = d || null
    const base = { item: x.item, store: x.store, sku: x.sku, at: new Date() }
    if (d?.qty) {
      d.rec = x.item + '-' + x.revision
      writes.push(
        put(Recommendation, {
          ...base,
          _id: d.rec,
          status: 'open',
          forecast: x.forecast,
          revision: x.revision,
          qty: d.qty,
          decision: d,
        }),
      )
      if (previous?.qty !== d.qty || previous?.status !== d.status)
        writes.push(notice(x, 'owner', 'Review order for ' + d.qty + ' units', d.rec))
    }
    const message =
      x.stock > x.cap
        ? 'Above simulated capacity'
        : d?.stale
          ? 'Forecast needs refresh'
          : d?.required && !d.qty
            ? 'Capacity blocked'
            : d?.status === 2
              ? 'Critical stock'
              : d?.status === 1
                ? 'Low stock'
                : d?.status === 3
                  ? 'Overstock'
                  : ''
    writes.push(
      put(Alert, {
        ...base,
        _id: x.item,
        message,
        severity: d?.status === 2 ? 'critical' : d?.status === 3 ? 'info' : 'warning',
        active: Boolean(x.active && message),
      }),
    )
    if (
      x.active &&
      message &&
      !d?.qty &&
      !x.pending &&
      (!previous ||
        previous.stale !== d?.stale ||
        previous.status !== d?.status ||
        previous.required !== d?.required ||
        previous.qty)
    )
      writes.push(notice(x, 'owner', message, x.item))
    writes.push(put(Inventory, x))
  }
}
