import { Order, Recommendation, Notice, Inventory } from '../models/index.js'
import { get, scope, access, stock, commit, audit, put } from '../services/writer.js'
import { notice, update } from '../services/decisions.js'
import { movement } from './inventory.js'
import { check } from '../middleware/errors.js'
import { z } from 'zod'
export async function review({ params, user }) {
  const rec = await get(Recommendation, params.id)
  const x = await stock(user, rec.item)
  check(
    rec.status === 'open' &&
      x.decision?.rec === rec._id &&
      x.revision === rec.revision &&
      !x.pending &&
      !x.decision.stale,
    'Recommendation is no longer actionable',
    409,
  )
  const approve = params.action === 'approve'
  check(approve || params.action === 'reject')
  rec.status = approve ? 'approved' : 'rejected'
  const writes = [put(Recommendation, rec), audit(user, rec.status, x, rec._id, { qty: rec.qty })]
  if (approve) {
    check(rec.qty > 0 && rec.qty + x.stock <= x.cap, 'Check storage capacity', 409)
    const order = {
      _id: rec._id,
      item: x.item,
      store: x.store,
      sku: x.sku,
      actor: user._id,
      supplier: x.supplier,
      at: new Date(),
      status: 'approved',
      qty: rec.qty,
      received: 0,
    }
    writes.push(
      put(Order, order),
      notice(x, 'manager', 'Acknowledge order for ' + rec.qty + ' units', rec._id),
    )
    x.pending = rec.qty
    x.order = order._id
    await update([x], writes)
  } else {
    x.revision++
    Object.assign(x.decision, { qty: 0, required: false, rejected: true })
    writes.push(put(Inventory, x))
  }
  await commit(writes)
  return rec
}
export async function fulfill({ params, user, body }) {
  const order = await get(Order, params.id)
  const x = await stock(user, order.item)
  check(x.order === order._id && x.pending > 0, 'Order closed', 409)
  const writes = []
  if (params.action === 'acknowledge') {
    check(order.status === 'approved', 'Already acknowledged', 409)
    order.status = 'acknowledged'
  } else {
    check(params.action === 'receive')
    check(
      order.status === 'acknowledged' && body.remaining === x.pending,
      'Acknowledge first or refresh remaining units',
      409,
    )
    const units = z.number().int().positive().parse(body.units)
    check(
      units <= x.pending && x.stock + units <= x.cap,
      'Check remaining quantity and capacity',
      409,
    )
    const before = x.stock
    order.received += units
    x.stock += units
    x.pending -= units
    if (!x.pending) {
      order.status = 'received'
      x.order = null
    }
    writes.push(movement(user, x, 'receipt', before, 'warehouse', order._id))
    await update([x], writes)
  }
  order.updated = new Date()
  await commit([
    ...writes,
    put(Order, order),
    audit(user, params.action, x, order._id, { received: order.received }),
    notice(
      x,
      'owner',
      'Order ' + order.status + ' · ' + order.received + '/' + order.qty + ' received',
      order._id,
    ),
  ])
  return order
}
export const inbox = (user) => ({
  ...scope(user),
  ...(user.role === 'admin' ? {} : { role: user.role }),
})
export async function read({ params, user }) {
  const n = await Notice.findOne({ ...inbox(user), _id: params.id })
  check(n, 'Unknown notification', 404)
  await Notice.updateOne({ _id: n._id }, { $addToSet: { read: user._id } })
  return { ok: true }
}
