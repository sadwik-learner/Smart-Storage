import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { fixture } from '../backend/tests/fixture.js'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
const { url: target, login, passwords, finish } = await fixture()
const figures = fileURLToPath(new URL('./artifacts/screenshots/', import.meta.url))
if (process.env.REFRESH_FIGURES) mkdirSync(figures, { recursive: true })
let browser, server
try {
  const admin = await login('admin')
  await admin('/jobs', {})
  let job
  do {
    await new Promise((r) => setTimeout(r, 500))
    job = (await admin('/jobs'))[0]
  } while (job.active)
  if (job.status !== 'completed') throw Error(job.error)
  process.env.VITE_API_TARGET = target
  server = await preview({
    preview: { host: 'localhost', port: 4173, strictPort: true, open: false },
  })
  const url = server.resolvedUrls.local[0]
  browser = await chromium.launch({ channel: 'chrome' })
  const p = await browser.newPage({
    viewport: { width: 1366, height: 960 },
    deviceScaleFactor: 1.5,
    reducedMotion: 'reduce',
  })
  p.setDefaultTimeout(9000)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (e) => {
    if (e.type() === 'error') errors.push(e.text())
  })
  p.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url())
  })
  const click = (name) =>
    p
      .getByRole('button', { name, exact: typeof name === 'string' })
      .first()
      .click()
  const nav = async (path) => {
    await p.locator('nav a[href="' + path + '"]').click()
    await p.waitForURL((u) => u.pathname === path)
  }
  const shot = async (name, locator = p) => {
    await p.waitForTimeout(950)
    if (process.env.REFRESH_FIGURES)
      await locator.screenshot({ path: join(figures, name + '.png') })
    console.log(name)
  }
  const sign = async (role) => {
    await p.fill('[name=login]', role)
    await p.fill('[name=password]', passwords[role])
    await click('Sign in')
    await p.waitForSelector('nav')
  }
  const out = async () => {
    await click('Profile')
    await click('Sign out')
  }
  await p.goto(url)
  await p.waitForSelector('[name=login]')
  await shot('login')
  await sign('owner')
  await p.waitForSelector('.ring .recharts-sector')
  await shot('owner-dark')
  await click('Switch theme')
  await shot('light')
  await p.setViewportSize({ width: 390, height: 844 })
  await shot('mobile')
  await p.setViewportSize({ width: 1366, height: 960 })
  await click('Add data')
  await p.locator('[name=target]').selectOption('S004-P0005')
  await p.fill('[name=units]', '2')
  await shot('pos', p.locator('dialog'))
  await click('Close')
  for (const path of ['inventory', 'alerts', 'model-insights', 'replenishment', 'forecast']) {
    await nav('/' + path)
    await shot(path)
  }
  await p.getByLabel('Product', { exact: true }).selectOption('S004-P0005')
  await click('Details')
  await shot('detail', p.locator('dialog'))
  await click('Approve 514 units')
  await p.locator('dialog').waitFor({ state: 'hidden' })
  await nav('/replenishment')
  await click(/Warehouse queue/)
  await shot('approved')
  await out()
  await sign('manager')
  await click(/^Notifications/)
  await shot('notifications', p.locator('dialog'))
  await click('Close')
  await click(/Warehouse queue/)
  await click('Manage')
  await shot('manager')
  await click('Acknowledge')
  await p.locator('dialog').waitFor({ state: 'hidden' })
  await click('Manage')
  await shot('receipt', p.locator('dialog'))
  await click('Record receipt')
  await p.locator('dialog').waitFor({ state: 'hidden' })
  console.log((await admin('/inventory/S004-P0005')).stock)
  await nav('/inventory')
  await p.fill('#find', 'S004-P0005')
  await shot('received')
  await out()
  await sign('admin')
  await nav('/settings')
  await shot('settings', p.locator('.planning'))
  await p.locator('summary').last().click()
  await p.locator('summary').last().scrollIntoViewIfNeeded()
  await p.mouse.wheel(0, 550)
  await shot('admin')
  const catalog = p.locator('details').last()
  const submit = async (name, endpoint) => {
    const r = p.waitForResponse(
      (r) => r.url().includes('/api/' + endpoint) && r.request().method() !== 'GET',
    )
    await click(name)
    assert.equal((await r).status(), 200)
    await p.waitForFunction(() => !document.querySelector('button.primary:disabled'))
    await p.waitForTimeout(350)
  }
  const create = async (resource, data) => {
    await catalog.locator('select').first().selectOption(resource)
    for (const [name, value] of Object.entries(data))
      await catalog.locator('[name="' + name + '"]').fill(String(value))
    await submit('Create', resource)
  }
  await create('stores', { id: 'S006', name: 'Test store' })
  await create('suppliers', { id: 'QA', name: 'Test supplier' })
  await create('products', { store: 'S006', sku: 'P5', name: 'Rice bag' })
  await create('inventory', {
    item: 'S006-P5',
    category: 'Groceries',
    supplier: 'QA',
    stock: 20,
    cap: 100,
    lead: 4,
    moq: 12,
    cost: 15,
    orderingCost: 30,
    holdingCost: 2,
  })
  await catalog.locator('select').last().selectOption('S006-P5')
  await catalog.locator('[name=lead]').fill('6')
  await submit('Update', 'inventory/')
  assert.equal((await admin('/inventory/S006-P5')).lead, 6)
  await nav('/inventory')
  await p.fill('#find', 'Rice bag')
  await click('Details')
  await p.getByText(/No aligned forecast/).waitFor()
  await p.keyboard.press('Escape')
  await nav('/settings')
  await p.getByText('Manage stores, suppliers, products and inventory', { exact: true }).click()
  await catalog.locator('select').first().selectOption('inventory')
  await catalog.locator('select').last().selectOption('S006-P5')
  p.once('dialog', (d) => d.dismiss())
  await click('Archive item')
  assert.equal((await admin('/inventory/S006-P5')).stock, 20)
  p.once('dialog', (d) => d.accept())
  await submit('Archive item', 'inventory/')
  await click('Select store')
  await click('S006')
  await click('Add data')
  await p.getByText(/No inventory in this selection/).waitFor()
  await click('Close')
  await click('Select store')
  await click('All stores')
  await p.getByText('Add a store account', { exact: true }).click()
  const form = p.locator('details').first()
  await form.locator('[name=login]').fill('qaperson')
  await form.locator('[name=password]').fill(randomUUID())
  await form.locator('[name=stores]').selectOption('S001')
  await submit('Add account', 'users')
  await p.getByText('Manage account permissions', { exact: true }).click()
  const edit = p.locator('details').nth(1)
  await edit.locator('select').first().selectOption({ label: 'qaperson' })
  await edit.locator('[name=role]').selectOption('manager')
  p.once('dialog', (d) => d.accept())
  await submit('Update permissions', 'users/')
  assert.equal((await admin('/users')).find((u) => u.login === 'qaperson').role, 'manager')
  await nav('/')
  await click('Profile')
  await click('Data source')
  await click('Model insights')
  await p.locator('.metric').first().click()
  await click('Close')
  await nav('/replenishment')
  await click('Review')
  await click('Reject')
  await p.locator('dialog').waitFor({ state: 'hidden' })
  await nav('/inventory')
  await click('Next page')
  await click('Previous page')
  await p.keyboard.press('Control+k')
  await p.keyboard.press('ArrowDown')
  await p.keyboard.press('Escape')
  await click('Profile')
  await p.locator('.drop').getByText('Help & guide').click()
  await click('Close')
  await nav('/settings')
  const run = p.waitForResponse((r) => r.url().endsWith('/api/settings/recalculate'))
  await click('Recalculate all stores')
  assert.equal((await run).status(), 200)
  await p.getByText('Recommendations recalculated', { exact: true }).waitFor()
  await click('Select store')
  await click('S001')
  await click(/Run forecast/)
  await p.getByText('Forecast started', { exact: true }).waitFor()
  await buttonReady()
  async function buttonReady() {
    await p.getByRole('button', { name: /Run forecast/ }).waitFor({ timeout: 60000 })
  }
  assert.equal((await admin('/jobs'))[0].status, 'completed')
  assert.deepEqual(errors, [])
  console.log('Catalog, permissions, empty inventory, keyboard, rejection and recalculation passed')
} finally {
  await browser?.close()
  await server?.close()
  await finish()
}
