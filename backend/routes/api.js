import { Router } from 'express'
import { health } from '../controllers/health.js'
export const api = Router()
api.get('/health', health)
import { auth, addUser } from '../middleware/auth.js'
api.use(auth)
import { serial, stock } from '../services/writer.js'
import { Movement, Sale, Audit, Session } from '../models/index.js'
import { catalogs, catalog, edit, list, transact, summary, view } from '../controllers/inventory.js'
import { check } from '../middleware/errors.js'
function route(method, path, fn, roles = []) {
  api[method](path, async (req, res) => {
    check(req.user, 'Sign in required', 401)
    res.json(
      await serial(async () => {
        check(
          await Session.exists({ _id: req.sid, user: req.user._id, expires: { $gt: new Date() } }),
          'Sign in required',
          401,
        )
        req.user = await User.findById(req.user._id).lean()
        check(req.user, 'Sign in required', 401)
        check(
          !roles.length || roles.includes(req.user.role) || req.user.role === 'admin',
          'Role denied',
          403,
        )
        return fn(req)
      }),
    )
  })
}
const admin = ['admin'],
  owner = ['owner']
for (const [key, model] of Object.entries(catalogs)) {
  route('get', '/' + key, list(model))
  route('post', '/' + key, catalog(model), admin)
  route('put', '/' + key + '/:id', catalog(model), admin)
}
import { dashboard, evaluation } from '../controllers/dashboard.js'
import { User } from '../models/index.js'
route('get', '/dashboard/summary', dashboard)
route('get', '/evaluation', evaluation)
route('put', '/profile', async ({ user, body }) => {
  await User.updateOne(
    { _id: user._id },
    { $set: { name: z.string().trim().min(1).max(32).parse(body.name) } },
  )
  return { ok: true }
})
route('get', '/inventory', async (req) => (await summary(req)).snapshot.items)
route('get', '/inventory/:id', async (req) => view(await stock(req.user, req.params.id)))
route('post', '/inventory', edit, admin)
route('put', '/inventory/:id', edit, admin)
route('delete', '/inventory/:id', edit, admin)
route('get', '/sales', list(Sale))
route('get', '/movements', list(Movement))
route('get', '/audit', list(Audit))
for (const path of ['/sales', '/pos', '/transactions', '/imports'])
  route('post', path, transact, owner)
import { Job, Forecast } from '../models/index.js'
import { start } from '../services/jobs.js'
import { scope } from '../services/writer.js'
route('post', '/jobs', start, owner)
route('get', '/jobs', ({ user }) =>
  Job.find(user.role === 'admin' ? {} : { store: { $in: ['', ...user.stores] } })
    .sort({ at: -1 })
    .limit(30)
    .lean(),
)
route('get', '/forecasts', ({ user, query }) =>
  Forecast.find({ ...scope(user), ...(query.item ? { item: String(query.item) } : {}) })
    .sort({ generated: -1 })
    .limit(500)
    .lean(),
)
import { readSettings, changePlanning } from '../controllers/planning.js'
import { z } from 'zod'
route('get', '/settings', readSettings)
route('put', '/settings', changePlanning, owner)
route('post', '/settings/recalculate', changePlanning, owner)
route('post', '/users', addUser, admin)

import { review, fulfill, inbox, read } from '../controllers/orders.js'
import { Recommendation, Order, Alert, Notice } from '../models/index.js'
route('get', '/recommendations', ({ user }) =>
  Recommendation.find(scope(user)).sort({ at: -1 }).limit(500).lean(),
)
route('post', '/recommendations/:id/:action', review, owner)
route('get', '/orders', list(Order))
route('post', '/orders/:id/:action', fulfill, ['manager'])
route('get', '/alerts', ({ user }) => Alert.find({ ...scope(user), active: true }).lean())
route('get', '/notifications', async ({ user, query }) => {
  const where = inbox(user)
  if (query.store) {
    const s = z.string().parse(query.store)
    if (user.role !== 'admin') check(user.stores.includes(s), 'Store access denied', 403)
    where.store = s
  }
  if (query.unread === 'true') where.read = { $ne: user._id }
  return (await Notice.find(where).sort({ at: -1 }).limit(500).lean()).map(({ read, ...n }) => ({
    ...n,
    seen: read.includes(user._id),
  }))
})
route('post', '/notifications/:id/read', read)
import { manageUser } from '../middleware/auth.js'
route('get', '/users', () => User.find({}, 'login role stores name').lean(), admin)
route('put', '/users/:id', manageUser, admin)
