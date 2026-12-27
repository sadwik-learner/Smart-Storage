import { chromium } from 'playwright-core'
import { preview } from 'vite'
import assert from 'node:assert/strict'
import { fixture } from '../backend/tests/fixture.js'
const { url: target, login, passwords, finish } = await fixture()
const admin = await login('admin')
await admin('/jobs', {})
let job
do {
  await new Promise((r) => setTimeout(r, 500))
  job = (await admin('/jobs'))[0]
} while (job.active)
assert.equal(job.status, 'completed')
process.env.VITE_API_TARGET = target
const server = await preview({
  preview: { host: 'localhost', port: 4173, strictPort: true, open: false },
})
const url = server.resolvedUrls.local[0]
console.log('Testing', url)
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 960 } })
  p.setDefaultTimeout(12000)
  const errors = []
  p.on('pageerror', (e) => {
    console.error(e)
    errors.push(e.message)
  })
  p.on('console', (m) => {
    if (['error', 'warning'].includes(m.type())) {
      console.log(m.type(), m.text().slice(0, 300))
      if (
        m.type() === 'error' &&
        !(m.location().url.endsWith('/api/imports') && m.text().includes('409 (Conflict)'))
      )
        errors.push(m.text())
    }
  })
  const btn = (name) => p.getByRole('button', { name, exact: typeof name === 'string' }).first()
  const click = (name) => btn(name).click()
  const nav = async (path) => {
    if (p.viewportSize().width <= 1050) await click('Open navigation')
    await p.locator('nav a[href="' + path + '"]').click()
    await p.waitForURL((u) => u.pathname === path)
  }
  const width = async (w) => {
    await p.setViewportSize({ width: w, height: 850 })
    await p.waitForTimeout(500)
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), w)
  }
  const settle = () => p.waitForTimeout(420)
  await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 })
  const signIn = async (role) => {
    await p.fill('[name=login]', role)
    await p.fill('[name=password]', passwords[role])
    await click('Sign in')
    await p.waitForSelector('nav')
  }
  await signIn('owner')
  await p.waitForSelector('.ring .recharts-sector', { timeout: 20000 })
  await p.waitForTimeout(1750)
  await p.screenshot({ path: 'desktop.png' })
  assert.equal(await p.locator('.metric strong').first().innerText(), '26,476')
  assert.equal(await p.locator('.ring .recharts-sector').count(), 4)
  assert.ok(await p.evaluate(() => document.getAnimations().length > 0))
  await p.locator('.chart .recharts-wrapper').hover()
  await p.locator('.chart [role=status]').waitFor()
  await click('Review')
  await click(/^Approve \d+ units/)
  await p.locator('dialog').waitFor({ state: 'hidden' })
  await nav('/replenishment')
  await click(/Warehouse queue/)
  assert.equal(await p.locator('.decision').count(), 1)
  await click('Manage')
  await click('Close')
  await click('Profile')
  await click('Sign out')
  await signIn('manager')
  await click(/Warehouse queue/)
  await click('Manage')
  await click('Acknowledge')
  await p.locator('dialog').waitFor({ state: 'hidden' })
  await click('Manage')
  await click('Record receipt')
  await p.locator('dialog').waitFor({ state: 'hidden' })
  await click('Profile')
  await click('Sign out')
  await signIn('admin')
  await click(/Blocked/)
  await p.locator('summary').first().click()
  await nav('/forecast')
  await p.getByLabel('Product', { exact: true }).selectOption('S002-P0007')
  await p.getByLabel('Period').selectOption('14')
  await click('Details')
  await click('See forecast')
  await click('Add data')
  await p.locator('[name=target]').selectOption('S002-P0007')
  await p.fill('[name=units]', '2')
  await click('Save entry')
  await p.locator('dialog').waitFor({ state: 'hidden' })
  await nav('/')
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await width(390)
  await p.waitForTimeout(4400)
  await p.screenshot({ path: 'mobile.png' })
  await nav('/alerts')
  await click(/^Warning/)
  await p.locator('summary').first().click()
  await nav('/inventory')
  await click('Select store')
  await click('All stores')
  await p.getByLabel('Sort', { exact: true }).selectOption('stock')
  await click('Reverse sort')
  await p.getByLabel('Health', { exact: true }).selectOption('2')
  const critical = (await admin('/inventory')).filter((x) => x.status === 2)
  assert.ok(critical.length > 0)
  await p.fill('#find', critical[0].sku)
  assert.equal(
    await p.locator('tbody tr').count(),
    critical.filter((x) => x.sku === critical[0].sku).length,
  )
  await p.getByLabel('Health', { exact: true }).selectOption('')
  await p.fill('#find', '')
  await click('Select store')
  await click('All stores')
  await click('Next page')
  await p.keyboard.press('Control+k')
  await p.locator('dialog input').waitFor()
  await p.keyboard.type('Model insights')
  await p.keyboard.press('Enter')
  await p.waitForURL('**/model-insights')
  await click('Forecast error')
  await p.locator('.chart .recharts-wrapper').hover()
  await p.locator('.chart [role=status]').waitFor()
  await click('Switch theme')
  await click('Profile')
  await click('Edit profile')
  await p.fill('[name=profile]', 'Sam')
  await click('Save profile')
  await p.getByText('Profile saved', { exact: true }).waitFor()
  await p.getByLabel('Planning scope').selectOption('')
  await p.fill('[name=lift]', '40')
  await click('Save settings')
  await p
    .getByText(/40% festival simulation/)
    .first()
    .waitFor()
  await click(/^Notifications/)
  await click('Close')
  for (const w of [820, 1100, 1366]) {
    await width(w)
    await nav('/')
    await click('Select store')
    await click('S001')
    assert.equal(await p.locator('.ring strong').innerText(), '20')
    if (w === 1366) {
      await click('Toggle sidebar')
      await settle()
      const box = await p.locator('nav .active svg').boundingBox()
      assert.ok(Math.abs(box.x + box.width / 2 - 38) < 2)
      await p.screenshot({ path: 'light.png' })
      await click('Toggle sidebar')
    }
  }
  await click('Add data')
  const upload = (body) =>
    p.locator('input[type=file]').setInputFiles({
      name: 'import.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('store,product,type,units\n' + body),
    })
  const rejected = p.waitForResponse((r) => r.url().endsWith('/api/imports') && r.status() === 409)
  await upload('S001,P0001,sale,999999')
  await rejected
  await p.locator('#error').waitFor()
  await upload('S001,P0001,sale,1')
  await p.locator('dialog').waitFor({ state: 'hidden' })
  assert.ok((await admin('/sales?item=S001-P0001')).some((s) => s.source === '/imports'))
  await p.reload()
  await p.waitForSelector('h1')
  assert.match(await p.locator('h1').innerText(), /Sam/)
  assert.equal((await admin('/dashboard/summary')).state.lift, 40)
  await p.locator('.legend button').first().click()
  await p.waitForURL('**/inventory?health=0')
  await p.reload()
  await p.waitForSelector('table')
  assert.deepEqual(errors, [])
  console.log('Chrome passed all seven routes, interactions, persistence and viewport checks')
} finally {
  await browser.close()
  await server?.close()
  await finish()
}
