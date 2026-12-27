import mongoose from 'mongoose'
import { Pending, Audit } from '../models/index.js'
import { check } from '../middleware/errors.js'
let queue = Promise.resolve()
export function serial(fn) {
  const work = queue.then(async () => {
    const pending = await Pending.findById('pending').lean()
    if (pending) await replay(pending.writes)
    return fn()
  })
  queue = work.catch(() => {})
  return work
}
async function replay(writes) {
  const groups = Map.groupBy(writes, (w) => w.model)
  for (const [model, rows] of groups)
    await mongoose.model(model).bulkWrite(
      rows.map(({ row }) => ({
        replaceOne: { filter: { _id: row._id }, replacement: row, upsert: true },
      })),
    )
  await Pending.deleteOne({ _id: 'pending' })
}
export function put(model, row) {
  return { model: model.modelName, row }
}
export async function commit(writes) {
  for (const w of writes) {
    const doc = new (mongoose.model(w.model))(w.row)
    await doc.validate()
    w.row = doc.toObject()
  }
  check(Buffer.byteLength(JSON.stringify(writes)) < 12000000, 'Batch too large', 413)
  await Pending.create({ _id: 'pending', writes })
  await replay(writes)
}
export function audit(user, action, x, ref, details) {
  return put(Audit, {
    _id: crypto.randomUUID(),
    at: new Date(),
    actor: user._id,
    store: x.store,
    item: x.item,
    action,
    ref,
    details,
  })
}
export const scope = (user) => (user.role === 'admin' ? {} : { store: { $in: user.stores } })
export function access(user, store) {
  check(user.role === 'admin' || user.stores.includes(store), 'Store access denied', 403)
}
export async function get(model, id) {
  const row = await model.findById(id).lean()
  check(row, 'Record not found', 404)
  return row
}
export async function stock(user, id) {
  const x = await get(mongoose.model('inventory'), id)
  access(user, x.store)
  check(x.active, 'Item archived', 409)
  return x
}
