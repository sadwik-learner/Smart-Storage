import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { fixture } from '../backend/tests/fixture.js'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  Metric,
  Settings,
  Inventory,
  Order,
  Movement,
  Pending,
  Notice,
  Recommendation,
} from '../backend/models/index.js'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { setTimeout as wait } from 'node:timers/promises'
import assert from 'node:assert/strict'
const { login, passwords, finish } = await fixture()
const admin = await login('admin')
const output = fileURLToPath(new URL('./artifacts/qa/', import.meta.url))
mkdirSync(output, { recursive: true })
const errors = []
let browser, api, server, owner, manager, administrator
const target = 'http://127.0.0.1:5018'
process.env.VITE_API_TARGET = target
const url = 'http://localhost:4173'
async function stop() {
  if (server) {
    await server.close()
    server = null
  }
  if (api && api.exitCode === null && api.signalCode === null) {
    const closed = once(api, 'close')
    api.kill()
    await closed
  }
}
async function start(mode = '') {
  if (browser)
    await Promise.all(
      browser.contexts().flatMap((c) => c.pages().map((p) => p.goto('about:blank'))),
    )
  await stop()
  assert.match(process.env.MONGO_URI, /smartstorage_test_[a-f0-9]{32}$/)
  api = spawn(
    process.execPath,
    [mode === 'interrupt' ? '../backend/tests/interrupt.mjs' : '../backend/server.js'],
    {
      env: {
        ...process.env,
        PORT: '5018',
        ...(mode === 'failed' ? { ML_PYTHON: 'qa-missing-worker' } : {}),
      },
      stdio: 'inherit',
    },
  )
  let up = false
  for (let i = 0; i < 120; i++) {
    await wait(150)
    if (api.exitCode !== null) throw Error('Server stopped')
    try {
      if (
        (await (await fetch(target + '/api/health')).json()).database ===
        process.env.MONGO_URI.split('/').at(-1)
      ) {
        up = true
        break
      }
    } catch {}
  }
  assert.ok(up)
  server = await preview({
    preview: { host: 'localhost', port: 4173, strictPort: true, open: false },
  })
}
const button = (p, name) => p.getByRole('button', { name, exact: typeof name === 'string' }).first()
const click = (p, n) => button(p, n).click()
const field = (p, n) => p.locator('[name="' + n + '"]').first()
const shot = async (p, id) => {
  await wait(550)
  await p.screenshot({ path: join(output, id + '.png'), fullPage: true })
}
const nav = async (p, path) => {
  await p.locator('nav a[href="' + path + '"]').click()
  await p.waitForURL((u) => u.pathname === path)
}
const read = () => Inventory.findById('S004-P0005').lean()
const closed = (p) => p.locator('dialog').waitFor({ state: 'hidden' })
const scope = async (p, s) => {
  await p.getByLabel('Planning scope').selectOption(s)
}
let expectFailure = false
async function sign(role, p) {
  if (!p) {
    p = await browser.newPage({ viewport: { width: 1366, height: 950 }, reducedMotion: 'reduce' })
    p.setDefaultTimeout(15000)
    p.on('pageerror', (err) => errors.push(err.message))
    p.on('console', (m) => {
      if (m.type() === 'error' && !expectFailure) errors.push(m.text())
    })
    p.on('response', (r) => {
      if (r.status() >= 400 && !expectFailure) errors.push(r.status() + ' ' + r.url())
    })
    await p.goto(url + '/settings')
  }
  await field(p, 'login').fill(role)
  await field(p, 'password').fill(passwords[role])
  await click(p, 'Sign in')
  await p.waitForSelector('[name=lift]')
  return p
}
const saved = async (p, lift, limit) => {
  await scope(p, 'S004')
  assert.equal(await field(p, 'lift').inputValue(), String(lift))
  assert.equal(await field(p, 'limit').inputValue(), String(limit))
}
async function write(p, lift, limit) {
  await field(p, 'lift').fill(String(lift))
  await field(p, 'limit').fill(String(limit))
  const response = p.waitForResponse(
    (r) => r.url().endsWith('/api/settings') && r.request().method() === 'PUT',
  )
  await click(p, 'Save settings')
  const r = await response
  assert.equal(r.status(), 200)
  await p.getByText('Planning settings saved', { exact: true }).first().waitFor()
  await button(p, 'Save settings').waitFor()
  return r.json()
}
try {
  await admin('/jobs', {})
  for (let i = 0; i < 500; i++) {
    const j = (await admin('/jobs'))[0]
    if (!j.active) {
      assert.equal(j.status, 'completed')
      break
    }
    await wait(400)
  }
  const initial = await read()
  assert.equal(initial.decision.qty, 514)
  await start()
  browser = await chromium.launch({ channel: 'chrome' })
  owner = await sign('owner')
  manager = await sign('manager')
  administrator = await sign('admin')
  await saved(owner, 0, 3)
  await shot(owner, 'settings-after')
  await field(owner, 'profile').fill('Store lead')
  await click(owner, 'Save profile')
  await owner.getByText('Profile saved', { exact: true }).waitFor()
  for (const v of ['-1', '201', '']) {
    await field(owner, 'lift').fill(v)
    await click(owner, 'Save settings')
    await owner.getByText(/Enter an uplift/).waitFor()
  }
  await click(owner, 'Reload saved values')
  const before = (await admin('/dashboard/summary')).snapshot.items
  const baseline = before.filter((x) => x.store === 'S004').reduce((a, x) => a + x.future[0], 0)
  const reply = await write(owner, 40, 5)
  assert.equal(reply.affected, 20)
  const policy = await Settings.findById('store:S004').lean()
  assert.deepEqual([policy.lift, policy.limit], [40, 5])
  const scenario = await read()
  assert.ok(Math.abs(scenario.decision.daily / initial.decision.daily - 1.4) < 1e-9)
  assert.ok(scenario.decision.qty > 514)
  assert.equal((await Recommendation.findById(initial.decision.rec)).status, 'superseded')
  await owner.reload()
  await owner.waitForSelector('[name=lift]')
  assert.equal(await owner.getByLabel('Planning scope').inputValue(), 'S004')
  await saved(owner, 40, 5)
  assert.equal(await field(owner, 'profile').inputValue(), 'Store lead')
  await shot(owner, 'settings-saved')
  await click(owner, 'Profile')
  await click(owner, 'Sign out')
  await sign('owner', owner)
  await saved(owner, 40, 5)
  await nav(owner, '/')
  await click(owner, 'Select store')
  await click(owner, 'S004')
  await owner
    .getByText(/40% festival simulation/)
    .first()
    .waitFor()
  await wait(900)
  assert.equal(
    await owner.locator('.metric strong').nth(1).innerText(),
    Math.round(baseline * 1.4).toLocaleString('en-US'),
  )
  await shot(owner, 'scenario')
  await nav(owner, '/forecast')
  await click(owner, 'Show raw ARIMA')
  await click(owner, 'Show planned demand')
  await nav(owner, '/settings')
  await manager.reload()
  await saved(manager, 40, 5)
  assert.ok(await field(manager, 'lift').isDisabled())
  assert.ok(await field(manager, 'limit').isDisabled())
  assert.ok(await field(manager, 'profile').isEnabled())
  await shot(manager, 'manager-settings')
  await scope(administrator, '')
  await write(administrator, 10, 4)
  assert.equal((await read()).decision.uplift, 40)
  await write(administrator, 0, 3)
  await shot(administrator, 'global-defaults')
  console.log('Roles, profile, validation, override, dashboard and model toggle passed')
  await start()
  await manager.goto(url + '/settings')
  await owner.goto(url + '/settings')
  await saved(owner, 40, 5)
  await click(owner, 'Use global defaults')
  await owner.getByText('Planning settings saved', { exact: true }).first().waitFor()
  await saved(owner, 0, 3)
  await nav(owner, '/inventory')
  await owner.getByLabel('Category', { exact: true }).selectOption('Toys')
  await owner.fill('#find', 'S004-P0005')
  await click(owner, 'Details')
  await click(owner, 'Approve 514 units')
  await closed(owner)
  const x = await read()
  assert.deepEqual([x.stock, x.pending], [217, 514])
  await nav(owner, '/settings')
  await scope(owner, 'S004')
  assert.equal((await write(owner, 40, 5))._id, 'store:S004')
  assert.equal((await read()).decision.uplift, 40)
  assert.deepEqual([(await read()).pending, (await Order.findById(x.order)).qty], [514, 514])
  await manager.bringToFront()
  await button(manager, /Notifications, 1 unread/).waitFor()
  await click(manager, /^Notifications/)
  await click(manager, 'Unread only')
  await manager.locator('.inbox button').first().click()
  await click(manager, 'Acknowledge')
  await closed(manager)
  assert.equal((await Notice.findOne({ ref: x.order, role: 'manager' })).read.length, 1)
  await nav(manager, '/replenishment')
  await click(manager, /Warehouse queue/)
  await click(manager, 'Manage')
  await click(manager, 'Record receipt')
  await closed(manager)
  const end = await read()
  assert.deepEqual([end.stock, end.pending], [731, 0])
  assert.equal((await Order.findById(x.order)).status, 'received')
  assert.equal(await Movement.countDocuments({ order: x.order }), 1)
  await nav(manager, '/inventory')
  await manager.fill('#find', 'S004-P0005')
  await click(manager, 'Details')
  await manager.getByText('Inventory movement history').click()
  await manager.getByText(/217 → 731/).waitFor()
  await shot(manager, 'movement')
  console.log('Separate browser contexts, polling, order, receipt and movement passed')
  await owner.bringToFront()
  await start('failed')
  await owner.goto(url + '/settings')
  await saved(owner, 40, 5)
  expectFailure = true
  await field(owner, 'lift').fill('30')
  await click(owner, 'Save settings')
  await owner.locator('form [role=alert]').waitFor()
  assert.equal((await Settings.findById('store:S004')).lift, 40)
  await shot(owner, 'failure')
  await start('interrupt')
  await owner.goto(url + '/settings')
  await saved(owner, 40, 5)
  await field(owner, 'lift').fill('25')
  const crash = once(api, 'exit')
  await click(owner, 'Save settings')
  assert.equal((await crash)[0], 73)
  assert.equal(await Pending.countDocuments(), 1)
  await start()
  await owner.goto(url + '/settings')
  await saved(owner, 25, 5)
  assert.equal(await Pending.countDocuments(), 0)
  assert.equal((await read()).decision.uplift, 25)
  expectFailure = false
  await owner.reload()
  await saved(owner, 25, 5)
  await owner.setViewportSize({ width: 390, height: 850 })
  await wait(500)
  assert.ok(await owner.evaluate(() => document.documentElement.scrollWidth <= 390))
  await shot(owner, 'mobile-settings')
  // Simulate a lost dashboard read after a real committed profile change.
  await owner.setViewportSize({ width: 1366, height: 950 })
  expectFailure = true
  await owner.route('**/api/dashboard/summary', (route) => route.abort())
  await field(owner, 'profile').fill('Updated store lead')
  await click(owner, 'Save profile')
  await owner.getByText(/Saved. Dashboard refresh failed/).waitFor()
  await owner.unroute('**/api/dashboard/summary')
  expectFailure = false
  await owner.reload()
  await saved(owner, 25, 5)
  assert.equal(await field(owner, 'profile').inputValue(), 'Updated store lead')
  // Exclude the disposable fixture's metrics from the test split, then restart to clear the cache.
  assert.match(process.env.MONGO_URI, /smartstorage_test_[a-f0-9]{32}$/)
  await Metric.updateMany({}, { $set: { 'raw.Dataset Split': 'Unavailable' } })
  await start()
  await owner.goto(url + '/model-insights')
  await owner.getByText(/Historical evaluation unavailable/).waitFor()
  console.log('Failed post-save refresh and missing model evaluation passed')
  assert.deepEqual(errors, [])
  console.log(
    'Application restart, failed worker, interrupted journal recovery and mobile layout passed',
  )
} catch (e) {
  console.log(errors)
  if (owner) await owner.screenshot({ path: 'qa-debug.png' })
  throw e
} finally {
  await browser?.close()
  await stop()
  await finish()
}
