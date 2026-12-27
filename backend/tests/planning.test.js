import { python } from '../services/python.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { fixture } from './fixture.js'
import {
  Settings,
  Inventory,
  User,
  Session,
  Notice,
  Recommendation,
  Job,
  Order,
  Movement,
} from '../models/index.js'
import { randomUUID } from 'node:crypto'
import { setTimeout as wait } from 'node:timers/promises'
test('Planning and role isolation', { timeout: 150000 }, async (t) => {
  await t.test('worker timeout', async () => {
    await assert.rejects(python('forecast', [], 2), /timed out/)
  })
  const { finish, login, req, url } = await fixture()
  t.after(finish)
  const admin = await login('admin'),
    owner = await login('owner'),
    manager = await login('manager')
  const set = (call, body, status = 200) => call('/settings', body, status, 'PUT')
  const product = '/inventory/S004-P0005',
    item = () => owner(product)
  const settings = { store: 'S004', lift: 40, limit: 5 }
  const password = randomUUID()
  const user = await admin('/users', {
    login: 'limited',
    password,
    role: 'owner',
    stores: ['S001'],
  })
  const limited = await login('limited', password)
  await t.test('auth, session, HTTP and access boundaries', async () => {
    assert.ok((await User.findById(user._id).select('+hash')).hash !== password)
    await req('/settings', undefined, 401)
    await req('/missing', undefined, 404)
    await set(owner, { lift: 1, limit: 2 }, 403)
    await set(limited, settings, 403)
    await set(manager, settings, 403)
    await manager('/settings/recalculate', { store: 'S004' }, 403)
    await manager('/jobs', { store: 'S001' }, 403)
    await owner('/users', undefined, 403)
    assert.equal(Object.keys((await limited('/settings')).byStore).length, 1)
    await limited('/notifications?store=S004', undefined, 403)
    await limited('/pos', { store: 'S004', sku: 'P0005', units: 1 }, 403)
    await admin('/inventory/UNKNOWN', undefined, 404)
    await admin('/profile', { name: '   ' }, 400, 'PUT')
    for (const body of [
      { limit: 1 },
      { limit: 91 },
      { limit: null },
      { lift: -1 },
      { lift: 201 },
      { lift: 'Infinity' },
      { store: '' },
    ])
      await set(owner, { ...settings, ...body }, 400)
    assert.equal(
      (await fetch(url + '/api/health', { headers: { Origin: 'https://example.invalid' } })).status,
      403,
    )
    assert.equal(
      (await fetch(url + '/api/auth/login', { method: 'POST', body: 'plain' })).status,
      415,
    )
    assert.equal(
      (
        await fetch(url + '/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ x: 'x'.repeat(1050000) }),
        })
      ).status,
      413,
    )
    assert.equal((await admin('/health')).status, 'ok')
    assert.ok((await admin('/users')).every((x) => !x.hash))
    await admin('/users/' + user._id, { role: 'manager', stores: ['S001'] }, 200, 'PUT')
    await limited('/inventory', undefined, 401)
    const newRole = await login('limited', password)
    await newRole('/settings', { store: 'S001', lift: 1, limit: 3 }, 403, 'PUT')
    await Session.updateMany({ user: user._id }, { $set: { expires: new Date(0) } })
    await newRole('/inventory', undefined, 401)
  })
  async function forecast() {
    const job = await owner('/jobs', { store: 'S004' })
    await owner('/jobs', { store: 'S004' }, 409)
    await owner('/dashboard/summary')
    for (let i = 0; i < 200; i++) {
      const j = await Job.findById(job._id)
      if (!j.active) {
        assert.equal(j.status, 'completed')
        return
      }
      await wait(300)
    }
    assert.fail('Job timeout')
  }
  await t.test('resource contracts, cookies, invalid payloads and methods', async () => {
    const routes = [
      'stores',
      'suppliers',
      'products',
      'inventory',
      'inventory/S004-P0005',
      'dashboard/summary',
      'sales',
      'movements',
      'audit',
      'jobs',
      'forecasts',
      'recommendations',
      'orders',
      'alerts',
      'notifications',
      'evaluation',
      'settings',
      'users',
    ]
    for (const name of routes) {
      await req('/' + name, undefined, 401)
      assert.ok(await admin('/' + name))
    }
    for (const [path, body] of [
      ['/stores/S001', { name: 'Branch one' }],
      ['/suppliers/SUP001', { name: 'Supplier one' }],
      ['/products/S001-P0001', { name: 'Red tea' }],
    ]) {
      await admin(path, body, 200, 'PUT')
      await admin(path, { name: '' }, 400, 'PUT')
      await owner(path, body, 403, 'PUT')
    }
    const renamed = (await admin('/dashboard/summary')).snapshot.items.find(
      (x) => x.id === 'S001-P0001',
    )
    assert.equal(renamed.name, 'Red tea')
    assert.equal(renamed.decision, false)
    for (const [p, b] of [
      ['/products', {}],
      ['/stores', { id: 'bad' }],
      ['/suppliers', {}],
      ['/sales', {}],
      ['/jobs', { store: '!' }],
      ['/imports', { csv: 'bad' }],
      ['/users', { stores: [] }],
      ['/inventory', { item: 5 }],
      ['/settings/recalculate', { limit: 3 }],
    ])
      await admin(p, b, 400)
    const changed = await admin('/profile', { name: 'Reader' }, 200, 'PUT')
    assert.ok(changed.ok)
    assert.equal((await admin('/auth/me')).user.name, 'Reader')
    await admin('/settings', {}, 404, 'PATCH')
    await admin('/orders/nonexistent/receive', {}, 404)
    await admin('/recommendations/nonexistent/approve', {}, 404)
    await owner('/inventory/S004-P0005', {}, 403, 'DELETE')
    const extra = await admin('/products', { store: 'S004', sku: 'QA01', name: 'Test' })
    const body = {
      item: extra.item,
      stock: 5,
      moq: 3,
      lead: 3,
      category: 'Food',
      supplier: 'SUP001',
      cap: 50,
      cost: 10,
      orderingCost: 30,
      holdingCost: 4,
    }
    for (const fields of [
      { lead: 0 },
      { moq: 51 },
      { stock: -1 },
      { cap: 3 },
      { holdingCost: 0 },
      { orderingCost: 1e30 },
    ])
      await admin('/inventory', { ...body, ...fields }, 400)
    const authResponse = await fetch(url + '/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ login: 'limited', password }),
    })
    const cookie = authResponse.headers.get('set-cookie')
    assert.ok(cookie.includes('HttpOnly') && cookie.includes('SameSite=Strict'))
  })
  await forecast()
  const base = await item(),
    metrics = await owner('/evaluation')
  assert.deepEqual(
    [base.stock, base.safety, base.point, base.qty, base.eoq],
    [217, 169, 854, 514, 514],
  )
  const initial = await Inventory.find({ store: 'S004' }).lean()
  const other = await Inventory.findOne({ store: 'S001' }).lean()
  await t.test('overstock threshold, scenario and duplicate protection', async () => {
    await set(owner, { ...settings, lift: 0, limit: 2 })
    const low = await Inventory.find({ store: 'S004' }).lean()
    await set(owner, { ...settings, lift: 0, limit: 5 })
    const high = await Inventory.find({ store: 'S004' }).lean()
    assert.ok(
      low.some(
        (x) => x.decision.status === 3 && high.find((y) => y.item === x.item).decision.status !== 3,
      ),
    )
    const v = (await owner('/settings')).byStore.S004.version
    const results = await Promise.all([
      set(owner, { ...settings, version: v }),
      set(owner, { ...settings, version: v }),
    ])
    assert.equal(results.filter((r) => r.changed).length, 1)
    await set(owner, { ...settings, lift: 30, version: v }, 409)
    const a = await item()
    assert.ok(Math.abs(a.daily / base.daily - 1.4) < 1e-9)
    assert.ok(
      a.point > base.point &&
        a.eoq > base.eoq &&
        a.safety > base.safety &&
        a.cover < base.cover &&
        a.qty > base.qty,
    )
    assert.equal(a.threshold, 5)
    assert.deepEqual(a.rawForecast, base.rawForecast)
    assert.deepEqual(await owner('/evaluation'), metrics)
    assert.equal((await Recommendation.findById(base.rec)).status, 'superseded')
    assert.deepEqual(await Inventory.findById(other.item).lean(), other)
    const before = await Notice.countDocuments()
    await owner('/settings/recalculate', { store: 'S004' })
    assert.equal(await Notice.countDocuments(), before)
    assert.equal((await Settings.findById('store:S004')).lift, 40)
  })
  await t.test('global inheritance, reset, recomputation failure and order isolation', async () => {
    await set(admin, { lift: 10, limit: 4 })
    assert.equal((await item()).uplift, 40)
    assert.equal((await manager('/settings')).byStore.S001.lift, 10)
    await set(owner, { store: 'S004', inherit: true })
    assert.equal((await item()).uplift, 10)
    await set(admin, { lift: 0, limit: 3 })
    const x = await item()
    await owner('/recommendations/' + x.rec + '/approve', {})
    const path = '/orders/' + x.rec
    const restricted = await login('limited', password)
    await restricted(path + '/acknowledge', {}, 403)
    await manager(path + '/acknowledge', {})
    await manager(path + '/acknowledge', {}, 409)
    await manager(path + '/receive', { units: 515, remaining: 514 }, 409)
    await manager(path + '/receive', { units: 100, remaining: 514 })
    const partial = await Order.findById(x.rec).lean()
    await set(owner, settings)
    await admin('/settings/recalculate', {})
    assert.deepEqual(await Order.findById(x.rec).lean(), partial)
    const now = await item()
    assert.deepEqual([now.qty, now.stock, now.pending, now.position], [0, 317, 414, 731])
    const saved = await owner('/settings')
    const old = process.env.ML_PYTHON
    try {
      process.env.ML_PYTHON = 'missing-worker'
      const fail = await set(owner, { ...settings, lift: 60 }, 500)
      assert.ok(!fail.error.includes('spawn'))
    } finally {
      if (old) process.env.ML_PYTHON = old
      else delete process.env.ML_PYTHON
    }
    assert.deepEqual(saved, await owner('/settings'))
    assert.deepEqual(now, await item())
    await manager(path + '/receive', { units: 414, remaining: 414 })
    await manager(path + '/receive', { units: 414, remaining: 414 }, 409)
    assert.equal((await item()).stock, 731)
    assert.equal((await manager('/orders'))[0].status, 'received')
  })
  await t.test('POS replay, stale risk and updated training data', async () => {
    const s = { store: 'S004', sku: 'P0005', units: 2, requestId: randomUUID() }
    for (const units of [0, -1, 1.1, '2']) await owner('/pos', { ...s, units }, 400)
    const replies = await Promise.all([owner('/pos', s), owner('/pos', s)])
    assert.ok(replies.some((x) => x.replayed))
    await owner('/pos', { ...s, units: 3 }, 409)
    const row = await item()
    assert.equal(row.stock, 729)
    assert.equal(row.sales.at(-1), 114)
    assert.equal(row.stale, true)
    assert.equal(row.qty, 0)
    assert.equal((await owner('/sales?item=S004-P0005')).length, 1)
    assert.equal((await owner('/movements?item=S004-P0005')).length, 3)
    assert.ok((await owner('/alerts')).some((a) => a.item === row.id))
    await forecast()
    const after = await item()
    assert.equal(after.stale, false)
    assert.notDeepEqual(after.rawForecast, base.rawForecast)
    assert.equal(after.uplift, 40)
    assert.equal((await owner('/forecasts?item=S004-P0005'))[0].revision, row.salesRevision)
    assert.ok((await admin('/recommendations')).length)
    await admin('/sales', { ...s, requestId: randomUUID() })
    await owner('/transactions', {
      records: [
        { ...s, type: 'sale' },
        { ...s, type: 'sale' },
      ],
    })
    await admin('/transactions', { records: [] }, 400)
    await owner('/notifications/unknown/read', {}, 404)
  })
})
