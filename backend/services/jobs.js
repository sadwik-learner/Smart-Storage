import { Job, History, Inventory, Forecast } from '../models/index.js'
import { python } from './python.js'
import { serial, commit, access, put, get } from './writer.js'
import { check } from '../middleware/errors.js'
import { update } from './decisions.js'
export async function recover() {
  await serial(() =>
    Job.updateMany(
      { active: true },
      { $set: { active: false, status: 'failed', end: new Date(), error: 'Interrupted. Retry.' } },
    ),
  )
}
export async function start({ body, user }) {
  const store = body?.store ?? ''
  check(typeof store === 'string' && /^[A-Z0-9]{0,24}$/.test(store), 'Invalid store code')
  if (store) access(user, store)
  else check(user.role === 'admin', 'Select a store', 403)
  check(!(await Job.exists({ active: true })), 'Forecast job already running', 409)
  const rows = await Inventory.find({
    active: true,
    ...(store ? { store } : {}),
    'sales.55': { $exists: true },
  }).lean()
  check(rows.length, 'No eligible series')
  const job = await Job.create({
    _id: crypto.randomUUID(),
    active: true,
    store,
    status: 'running',
    phase: 'Loading history',
    actor: user._id,
    at: new Date(),
    model: 'ARIMA(1,0,0)',
    count: rows.length,
  })
  setImmediate(() => execute(job.toObject(), rows).catch(console.error))
  return job.toObject()
}
async function execute(job, rows) {
  try {
    const history = await History.find(
      { item: { $in: rows.map((x) => x.item) } },
      'item units date',
    )
      .sort({ item: 1, date: 1 })
      .lean()
    const groups = Map.groupBy(history, (r) => r.item)
    const input = rows.map((x) => {
      const obs = groups.get(x.item)
      check(
        obs?.at(-1)?.date === x.date &&
          obs.every(
            (o, i) =>
              Number.isFinite(o.units) &&
              o.units >= 0 &&
              Date.parse(o.date) === Date.parse(obs[0].date) + 86400000 * i,
          ),
        'Incomplete or misaligned history',
      )
      const units = obs.map((o) => o.units)
      units[units.length - 1] = x.sales.at(-1)
      return { item: x.item, units, lead: x.lead, start: obs[0].date, cutoff: x.date }
    })
    await Job.updateOne({ _id: job._id }, { $set: { phase: 'Fitting ARIMA' } })
    const results = await python('forecast', input)
    await Job.updateOne({ _id: job._id }, { $set: { phase: 'Publishing' } })
    await serial(async () => {
      const writes = [],
        forecasts = []
      for (const [i, x] of rows.entries()) {
        const result = results[i]
        check(
          result?.values?.length === Math.max(7, x.lead) &&
            result.targets?.length === result.values.length &&
            result.values.every(
              (n, j) =>
                Number.isFinite(n) &&
                n >= 0 &&
                Date.parse(result.targets[j]) === Date.parse(x.date) + 86400000 * (j + 1),
            ),
          'Invalid forecast output',
        )
        const actual = await get(Inventory, x.item)
        check(actual.revision === x.revision, 'Inventory changed during forecasting', 409)
        x.forecast = job._id + '-' + x.item
        const f = {
          _id: x.forecast,
          store: x.store,
          sku: x.sku,
          item: x.item,
          job: job._id,
          model: job.model,
          generated: new Date(),
          snapshot: x.date,
          start: input[i].start,
          cutoff: x.date,
          revision: x.salesRevision,
          ...results[i],
        }
        forecasts.push(f)
        writes.push(put(Forecast, f))
      }
      await update(rows, writes, forecasts)
      writes.push(put(Job, { ...job, active: false, status: 'completed', end: new Date() }))
      await commit(writes)
    })
  } catch (e) {
    console.error(e.message)
    await serial(() =>
      Job.updateOne(
        { _id: job._id, active: true },
        {
          $set: {
            active: false,
            status: 'failed',
            end: new Date(),
            error: e.status ? e.message : 'Python or publication failed. See local API log.',
          },
        },
      ),
    )
  }
}
