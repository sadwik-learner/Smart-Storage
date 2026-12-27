import { chromium } from 'playwright-core'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ deviceScaleFactor: 1.5 })
const diagrams = {
  system: [
    'System architecture',
    ['React dashboard', 'Vite · localhost:5173', 'Express API', '127.0.0.1:5000', 'REST /api'],
    ['Express API', 'Auth + validation', 'MongoDB', '127.0.0.1:27017', 'Mongoose'],
    [
      'Job service',
      'Asynchronous child',
      'Python worker',
      'ARIMA + inventory formulas',
      'JSON pipes',
    ],
    [
      'Python results',
      'Revision checked',
      'Decision records',
      'Stock, proposals, inbox',
      'API journal',
    ],
    ['Dashboard', 'Seven-second refresh', 'Store teams', 'Owners and managers', 'Role views'],
  ],
  backend: [
    'Inside the Express backend',
    ['HTTP request', 'Host, origin and JSON', 'Identity', 'Session expiry and scope', 'Middleware'],
    ['API router', 'Role guard', 'Controller', 'Validate fields and transition', 'Dispatch'],
    [
      'Controller',
      'Validate current revision',
      'Decision service',
      'Python policy functions',
      'If needed',
    ],
    [
      'Write queue',
      'One local process',
      'MongoDB journal',
      'Durable replacement values',
      'Validate',
    ],
    [
      'Journal replay',
      'Idempotent bulk writes',
      'JSON response',
      'React refreshes the view',
      'On success',
    ],
  ],
  database: [
    'Database relationships',
    ['Store', 'Store ID', 'Products', 'Store ID + product ID', '1 to many'],
    ['Product', 'Store-specific series', 'Inventory', 'Links supplier and forecast', '1 to 0 or 1'],
    ['Inventory', 'Item key', 'History and sales', 'Dated observations or events', '1 to many'],
    ['Forecast job', 'Run ID', 'Forecasts', 'One per item and run', '1 to many'],
    ['Recommendation', 'Item and revision', 'Purchase order', 'Same ID on approval', '1 to 0 or 1'],
    ['User', 'Role and stores', 'Sessions', 'Hashed session identifiers', '1 to many'],
    ['Order', 'Order ID', 'Movements and audit', 'Receipts and actor history', '1 to many'],
  ],
  data: [
    'Sales and stock movement',
    ['POS simulator', 'Store, SKU, quantity', 'API request', 'POST /api/pos', 'React'],
    [
      'Sales controller',
      'Check available stock',
      'Staged balance',
      'Subtract quantity once',
      'In memory',
    ],
    [
      'Sales revision',
      'Increment on sale',
      'Forecast status',
      'Stale until a fresh run',
      'Invalidate',
    ],
    ['Journal', 'All validated rows', 'MongoDB', 'Movement, sale, inventory', 'Replay'],
    [
      'Dashboard summary',
      'Store-scoped JSON',
      'React state',
      'Charts and warnings update',
      'Refresh',
    ],
  ],
  forecast: [
    'Forecast job workflow',
    ['Owner or admin', 'Select a store', 'Job record', 'Unique active flag', 'Start'],
    ['History', '731 ordered daily totals', 'Worker input', 'Apply simulated sales', 'By series'],
    ['Statsmodels', 'Fit ARIMA(1,0,0)', 'Target values', 'At least seven days', 'Forecast'],
    [
      'Express',
      'Compare item revisions',
      'Decision engine',
      'ROP, EOQ, safety and space',
      'If unchanged',
    ],
    [
      'Publication',
      'Journal forecast and plans',
      'Completed job',
      'Record execution time',
      'Success',
    ],
    [
      'Worker failure',
      'Timeout or stale input',
      'Failed job',
      'Keep previous publication',
      'Retry manually',
    ],
  ],
  auth: [
    'Local authentication',
    [
      'First launch',
      'Empty users collection',
      'Three roles',
      'Choose individual passwords',
      'Setup once',
    ],
    ['Sign in', 'Login and password', 'scrypt', 'Compare salted keys', 'Verify'],
    [
      'Random token',
      'HttpOnly, SameSite strict',
      'Session record',
      'Digest, user and expiry',
      'SHA-256',
    ],
    [
      'Protected request',
      'Load current user',
      'Authorization',
      'Check role and store',
      'Every request',
    ],
    [
      'Sign out',
      'POST /auth/logout',
      'Invalidate session',
      'Clear browser cookie',
      'Delete digest',
    ],
  ],
}
const directory = fileURLToPath(new URL('./artifacts/diagrams/', import.meta.url))
mkdirSync(directory, { recursive: true })
async function save(id, title, height, body) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1120" height="${height}" viewBox="0 0 1120 ${height}"><title>${title}</title>
<style>text{font-family:Arial,sans-serif;fill:#1e2140;font-size:21px;font-weight:bold}.detail{font-size:17px;font-weight:normal;fill:#475373}.tag{font-size:16px;fill:#5942bd}</style>
<rect width="1120" height="100%" fill="#f6f7fd"/><text x="48" y="48" class="tag">SMARTSTORAGE   /   PHASE 2</text><text x="48" y="96" style="font-size:34px">${title}</text>${body}</svg>`
  writeFileSync(join(directory, id + '.svg'), svg)
  await page.setContent('<style>body{margin:0}</style>' + svg)
  await page.locator('svg').screenshot({ path: join(directory, id + '.png') })
}
function arrow(a, b, y) {
  const end = b - Math.sign(b - a) * 11
  return `<path d="M${a} ${y}H${end}" stroke="#7664cd" stroke-width="2"/><path d="M${b} ${y} L${end} ${y - 6}v12Z" fill="#7664cd"/>`
}
for (const [id, [title, ...rows]] of Object.entries(diagrams)) {
  let body = ''
  rows.forEach(([a, b, c, d, tag], i) => {
    const y = 132 + i * 108
    for (const [x, name, detail] of [
      [48, a, b],
      [666, c, d],
    ])
      body += `<rect x="${x}" y="${y}" rx="14" width="406" height="90" fill="white" stroke="#d8dced"/><rect x="${x + 14}" y="${y + 20}" width="5" height="50" rx="2" fill="${x === 48 ? '#7155df' : '#099782'}"/><text x="${x + 36}" y="${y + 36}">${name}</text><text x="${x + 36}" y="${y + 64}" class="detail">${detail}</text>`
    body +=
      arrow(470, 650, y + 53) +
      `<text x="560" y="${y + 38}" text-anchor="middle" class="tag">${tag}</text>`
  })
  await save(id, title, 160 + 108 * rows.length, body)
}
let sequence = ''
const actors = ['Owner', 'Express', 'MongoDB', 'Warehouse']
actors.forEach((name, i) => {
  const x = 110 + 300 * i
  sequence += `<path d="M${x} 170V800" stroke="#b8bddc" stroke-dasharray="6 4"/><text x="${x}" y="151" text-anchor="middle">${name}</text>`
})
;[
  [1, 2, 'Publish recommendation'],
  [1, 0, 'Notify owner'],
  [0, 1, 'Approve revision'],
  [1, 2, 'Create PO · stock unchanged'],
  [1, 3, 'Notify manager'],
  [3, 1, 'Acknowledge'],
  [1, 2, 'Log acknowledgement'],
  [3, 1, 'Receive quantity'],
  [1, 2, 'Update stock and audit'],
  [1, 0, 'Report receipt'],
].forEach(([a, b, label], i) => {
  const y = 217 + i * 62
  sequence +=
    arrow(110 + 300 * a, 110 + 300 * b, y) +
    `<text class="detail" text-anchor="middle" x="${110 + 150 * (a + b)}" y="${y - 12}">${label}</text>`
})
await save('replenishment', 'Replenishment sequence', 835, sequence)
await browser.close()
