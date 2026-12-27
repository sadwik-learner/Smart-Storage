import { randomBytes, createHash, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { Router } from 'express'
import { z } from 'zod'
import { User, Store, Session } from '../models/index.js'
import { check } from './errors.js'
import { serial, commit, put, audit } from '../services/writer.js'
const random = () => randomBytes(32).toString('hex')
const derive = (password, salt) =>
  promisify(scrypt)(password, salt, 64, { N: 32768, maxmem: 64 * 1024 ** 2 })
const digest = (value) => createHash('sha256').update(value).digest('hex')
const password = z.string().min(10).max(128)
const login = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9._-]{3,48}$/)
const cookie = { httpOnly: true, sameSite: 'strict', path: '/api' }
const lifetime = 8 * 3600 * 1000
const publicUser = ({ _id, login, role, stores }) => ({ _id, login, role, stores })
async function account(data) {
  const salt = random()
  const key = await derive(password.parse(data.password), salt)
  return {
    _id: crypto.randomUUID(),
    login: login.parse(data.login),
    role: data.role,
    stores: data.stores,
    hash: salt + '.' + key.toString('hex'),
  }
}
export const auth = Router()
auth.use(async (req, res, next) => {
  if (req.method !== 'GET') {
    check(req.is('application/json'), 'JSON required', 415)
    check(
      req.body && typeof req.body === 'object' && !Array.isArray(req.body),
      'JSON object required',
    )
  }
  const token = req.headers.cookie?.match(/(?:^|; *)smart=([a-f0-9]{64})(?:;|$)/)?.[1]
  if (token) {
    req.sid = digest(token)
    const s = await Session.findOne({ _id: req.sid, expires: { $gt: new Date() } }).lean()
    if (s) req.user = await User.findById(s.user).lean()
  }
  next()
})
auth.get('/auth/me', async (req, res) =>
  res.json({ user: req.user || null, setup: !(await User.exists({})) }),
)
auth.post('/auth/setup', async (req, res) => {
  await serial(async () => {
    check(!(await User.exists({})), 'Already configured', 409)
    const stores = await Store.distinct('_id')
    check(stores.length, 'Run the seed first', 409)
    const roles = ['admin', 'owner', 'manager']
    const writes = []
    for (const role of roles)
      writes.push(put(User, await account({ login: role, role, password: req.body[role], stores })))
    await commit(writes)
  })
  res.json({ configured: true })
})
let attempts = []
auth.post('/auth/login', async (req, res) => {
  attempts = attempts.filter((time) => Date.now() - time < 60000)
  check(attempts.length < 20, 'Too many login attempts. Retry in one minute.', 429)
  attempts.push(Date.now())
  const row = await User.findOne({ login: login.parse(req.body.login) })
    .select('+hash')
    .lean()
  const [salt, expected] = row?.hash.split('.') || [random(), null]
  const key = await derive(z.string().max(128).parse(req.body.password), salt)
  check(expected && timingSafeEqual(key, Buffer.from(expected, 'hex')), 'Invalid credentials', 401)
  if (req.sid) await Session.deleteOne({ _id: req.sid })
  const token = random()
  await Session.create({
    _id: digest(token),
    user: row._id,
    expires: new Date(Date.now() + lifetime),
  })
  res.cookie('smart', token, { ...cookie, maxAge: lifetime }).json(publicUser(row))
})
auth.post('/auth/logout', async (req, res) => {
  if (req.sid) await Session.deleteOne({ _id: req.sid })
  res.clearCookie('smart', cookie).json({ ok: true })
})
export async function addUser({ body, user }) {
  const stores = z.array(z.string()).min(1).parse(body.stores)
  check(
    (await Store.countDocuments({ _id: { $in: stores } })) === stores.length,
    'Check selected stores',
  )
  const role = z.enum(['owner', 'manager', 'admin']).parse(body.role)
  const row = await account({ ...body, stores, role })
  check(!(await User.exists({ login: row.login })), 'Login already used', 409)
  await commit([put(User, row), audit(user, 'create user', {}, row._id)])
  return publicUser(row)
}
export async function manageUser({ body, params, user }) {
  const { role, stores } = z
    .object({ role: z.enum(['owner', 'manager', 'admin']), stores: z.array(z.string()).min(1) })
    .strict()
    .parse(body)
  check(params.id !== user._id, 'Another administrator must review your access', 403)
  check(
    (await Store.countDocuments({ _id: { $in: stores } })) === stores.length,
    'Select valid stores',
  )
  const account = await User.findById(params.id).select('+hash').lean()
  check(account, 'Account not found', 404)
  const row = { ...account, role, stores }
  await commit([put(User, row), audit(user, 'permissions', {}, params.id, { role, stores })])
  await Session.deleteMany({ user: params.id })
  return publicUser(row)
}
