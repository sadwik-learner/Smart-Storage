import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { fixture } from './fixture.js'
test('SmartStorage on standalone MongoDB', async (t) => {
  const { login, finish, req } = await fixture()
  t.after(finish)
  const admin = await login('admin'),
    owner = await login('owner'),
    manager = await login('manager')
  await t.test('session, scope, roles and logout', async () => {
    await req('/auth/login', { login: 'owner', password: 'incorrect' }, 401)
    const password = randomUUID()
    await admin('/users', { login: 'single', role: 'owner', stores: ['S001'], password })
    const single = await login('single', password)
    assert.equal((await single('/inventory')).length, 20)
    await single('/inventory/S002-P0001', undefined, 403)
    await manager('/pos', {}, 403)
    await owner('/users', {}, 403)
    await single('/auth/logout', {})
    await single('/inventory', undefined, 401)
  })
  await t.test('jobs, approval, receipt and duplicate protection', async () => {
    const job = await owner('/jobs', { store: 'S001' })
    await admin('/jobs', {}, 409)
    let result
    do {
      await new Promise((r) => setTimeout(r, 450))
      result = (await owner('/jobs')).find((x) => x._id === job._id)
    } while (result.active)
    assert.equal(result.status, 'completed')
    const [x, y] = (await owner('/inventory')).filter((x) => x.qty)
    assert.equal(x.future.length, 7)
    await owner('/recommendations/' + y.rec + '/reject', {})
    const path = '/recommendations/' + x.rec + '/approve'
    await manager(path, {}, 403)
    const approvals = await Promise.allSettled([owner(path, {}), owner(path, {})])
    assert.equal(approvals.filter((x) => x.status === 'fulfilled').length, 1)
    await owner(path, {}, 409)
    const read = () => owner('/inventory/' + x.id)
    assert.equal((await read()).stock, x.stock)
    const [n] = await manager('/notifications')
    assert.equal(n.ref, x.rec)
    await manager('/notifications/' + n._id + '/read', {})
    const po = '/orders/' + x.rec
    await owner(po + '/acknowledge', {}, 403)
    await manager(po + '/receive', { remaining: x.qty, units: x.qty }, 409)
    await manager(po + '/acknowledge', {})
    await manager(po + '/receive', { remaining: x.qty, units: 1 })
    await manager(po + '/receive', { remaining: x.qty, units: 1 }, 409)
    await manager(po + '/receive', { remaining: x.qty - 1, units: x.qty - 1 })
    assert.equal((await read()).stock, x.stock + x.qty)
    assert.equal((await read()).pending, 0)
    assert.equal((await manager('/orders')).length, 1)
    assert.equal((await owner('/movements?item=' + x.id)).length, 2)
    assert.equal((await owner('/audit?item=' + x.id)).length, 4)
  })
  await t.test('catalog, inventory, imports, POS concurrency and archive', async () => {
    await admin('/stores', { id: 'S006', name: 'Local' })
    await admin('/suppliers', { id: 'SUP9', name: 'Supplier' })
    await admin('/products', { store: 'S006', sku: 'P0001', name: 'Rice' })
    await admin('/products/S006-P0001', { name: 'Rice bag' }, 200, 'PUT')
    const body = {
      item: 'S006-P0001',
      category: 'Groceries',
      supplier: 'SUP9',
      stock: 9,
      moq: 1,
      lead: 3,
      cap: 12,
      cost: 1,
      orderingCost: 2,
      holdingCost: 1,
    }
    const x = await admin('/inventory', body)
    const path = '/inventory/' + body.item
    await admin(path, { ...body, revision: x.revision, lead: 4 }, 200, 'PUT')
    assert.equal((await admin(path)).lead, 4)
    const csv = 'store,product,type,units\nS006,P0001,sale,2'
    await admin('/imports', { csv: csv + '\nS006,P0001,sale,10' }, 409)
    assert.equal((await admin(path)).stock, 9)
    await admin('/imports', { csv })
    const sale = { store: 'S006', sku: 'P0001', units: 6 }
    await owner('/pos', sale, 403)
    await Promise.allSettled([admin('/pos', sale), admin('/pos', sale)])
    const row = await admin(path)
    assert.equal(row.stock, 1)
    assert.equal((await admin('/sales?item=' + body.item)).length, 2)
    await admin(path, { revision: row.revision }, 200, 'DELETE')
    await admin(path, undefined, 409)
  })
  await t.test('interrupted write recovery and failed worker', async () => {
    const { Pending, Store } = await import('../models/index.js')
    await Pending.create({
      _id: 'pending',
      writes: [{ model: 'stores', row: { _id: 'S006', name: 'Recovered' } }],
    })
    assert.equal((await admin('/stores')).find((s) => s._id === 'S006').name, 'Recovered')
    assert.equal(await Pending.countDocuments(), 0)
    const old = process.env.ML_PYTHON
    process.env.ML_PYTHON = 'missing-smartstorage-executable'
    try {
      const job = await admin('/jobs', { store: 'S001' })
      let result
      do {
        await new Promise((r) => setTimeout(r, 200))
        result = (await admin('/jobs')).find((x) => x._id === job._id)
      } while (result.active)
      assert.equal(result.status, 'failed')
      assert.ok((await admin('/inventory/S001-P0001')).forecast)
    } finally {
      if (old) process.env.ML_PYTHON = old
      else delete process.env.ML_PYTHON
    }
  })
})
