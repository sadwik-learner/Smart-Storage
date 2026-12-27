import { z } from 'zod'
import { Settings, Store, Inventory } from '../models/index.js'
import { access, get, commit, put, audit } from '../services/writer.js'
import { check } from '../middleware/errors.js'
import { update } from '../services/decisions.js'

const storeCode = z.string().regex(/^[A-Z0-9]{1,24}$/)
const values = z
  .object({ lift: z.number().min(0).max(200), limit: z.number().min(2).max(90) })
  .strict()
const key = (store) => (store ? 'store:' + store : 'demo')
export async function policies(stores) {
  const docs = await Settings.find({ _id: { $in: ['demo', ...stores.map(key)] } }).lean()
  const global = docs.find((x) => x._id === 'demo')
  check(global, 'Missing global settings', 500)
  const defaults = {
    ...values.parse({ lift: global.lift, limit: global.limit }),
    version: global.version || 0,
  }
  return {
    defaults,
    byStore: Object.fromEntries(
      stores.map((store) => {
        const row = docs.find((x) => x._id === key(store))
        const override = !!row && !row.inherit
        return [
          store,
          {
            lift: override ? row.lift : defaults.lift,
            limit: override ? row.limit : defaults.limit,
            override,
            version: row?.version || 0,
            baseVersion: defaults.version,
          },
        ]
      }),
    ),
  }
}
export async function readSettings({ user }) {
  const stores = user.role === 'admin' ? await Store.distinct('_id') : user.stores
  return policies(stores)
}
const schema = z
  .object({
    store: storeCode.optional(),
    version: z.number().int().nonnegative().optional(),
    baseVersion: z.number().int().nonnegative().optional(),
    inherit: z.boolean().optional(),
    lift: z.number().optional(),
    limit: z.number().optional(),
  })
  .strict()
export async function changePlanning({ user, body, path }) {
  const recalc = path === '/settings/recalculate'
  const { store, version, baseVersion, inherit = false, lift, limit } = schema.parse(body)
  if (store) {
    access(user, store)
    await get(Store, store)
  } else check(user.role === 'admin', 'Select an assigned store', 403)
  const { defaults, byStore } = await policies(store ? [store] : await Store.distinct('_id'))
  const before = store ? byStore[store] : defaults
  const next = recalc ? before : inherit ? defaults : values.parse({ lift, limit })
  check(
    !inherit || (store && !recalc && lift === undefined && limit === undefined),
    'Choose a store to inherit defaults',
  )
  if (recalc) check(lift === undefined && limit === undefined, 'Recalculate uses saved values')
  const same =
    before.lift === next.lift &&
    before.limit === next.limit &&
    (!store || before.override === !inherit)
  if (!recalc && same) return { ...before, changed: false, affected: 0 }
  check(
    (version === undefined || version === before.version) &&
      (baseVersion === undefined || baseVersion === defaults.version),
    'Policy changed. Reload saved values.',
    409,
  )
  const row = {
    _id: key(store),
    lift: next.lift,
    limit: next.limit,
    version: before.version + 1,
    inherit,
  }
  const writes = [
    audit(user, recalc ? 'recalculate' : 'settings', { store }, row._id, {
      lift: row.lift,
      limit: row.limit,
      inherit,
    }),
  ]
  if (!recalc) writes.push(put(Settings, row))
  const filter = store
    ? { store }
    : recalc
      ? {}
      : { store: { $nin: Object.keys(byStore).filter((s) => byStore[s].override) } }
  const items = await Inventory.find({ active: true, ...filter }).lean()
  await update(items, writes, null, recalc ? null : row)
  await commit(writes)
  return { ...(recalc ? before : row), affected: items.length, changed: !recalc }
}
