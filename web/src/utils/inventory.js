export const sum = (a) => a.reduce((x, y) => x + y, 0),
  mean = (a) => sum(a) / a.length,
  fmt = (x) => Math.round(x).toLocaleString('en-US')
export const health = ['Healthy', 'Low stock', 'Critical', 'Overstock']
export function calculate(item, state, ago = 0) {
  const { id, rate, lead, cap, moq, eoq } = item
  const stock = item.stock.at(-1 - ago) + (ago ? 0 : state.edits[id]?.stock || 0)
  const sales = item.sales.slice(0, item.sales.length - ago)
  if (!ago) sales[sales.length - 1] += state.edits[id]?.sold || 0
  const avg = mean(sales.slice(-14)),
    factor = 1 + state.lift / 100
  const daily = rate * factor,
    cover = stock / daily
  const status = cover < 1 ? 2 : cover < 2 ? 1 : cover >= state.limit && avg < daily ? 3 : 0
  const point = Math.ceil(item.point * factor),
    pending = state.orders[id] || 0
  const required = stock <= point && status !== 3 && !pending
  const qty =
    required && cap - stock >= moq
      ? Math.min(cap - stock, Math.max(moq, Math.ceil(eoq * Math.sqrt(factor))))
      : 0
  const week = Array.from({ length: 7 }, (_, i) =>
    mean(sales.slice(-56).filter((_, j) => j % 7 === i)),
  )
  const base = mean(week)
  const future = week.map((x) => daily * (base ? 0.65 + (0.35 * x) / base : 1))
  return {
    ...item,
    store: id.slice(0, 4),
    sku: id.slice(5),
    sales,
    stock,
    avg,
    daily,
    cover,
    status,
    point,
    pending,
    required,
    qty,
    future,
  }
}

export const duration = (x) =>
  x.cover === null
    ? 'No demand'
    : x.status === 4
      ? 'No forecast'
      : x.cover < 1
        ? Math.floor(x.cover * 24) + ' hr'
        : x.cover.toFixed(1) + ' days'
export const matches = (x, query) =>
  [x.id, x.name, x.category, x.supplier]
    .join(' ')
    .toLowerCase()
    .includes(query.toLowerCase().trim())
export function alertGroups(rows) {
  const groups = { Critical: [], Warning: [], Information: [] }
  for (const x of rows) {
    if (x.stale || x.capacityWarning) groups.Warning.push(x)
    else if (x.pending) groups.Information.push(x)
    else if (x.status === 2) groups.Critical.push(x)
    else if (x.status === 1 || (x.required && !x.qty)) groups.Warning.push(x)
    else if (x.status === 3) groups.Information.push(x)
  }
  return { All: Object.values(groups).flat(), ...groups }
}
export function reason(x) {
  if (x.capacityWarning) return 'Above simulated capacity'
  if (x.stale) return 'Refresh forecast after sale'
  if (x.pending) return `Warehouse queue · ${x.pending} units approved`
  if (x.required && !x.qty) return 'Storage capacity blocked'
  if (x.status === 3) return 'Overstock · Review markdowns'
  return duration(x) + ' of stock remaining'
}
export function metrics(rows) {
  return [
    sum(rows.map((x) => x.stock)),
    sum(rows.map((x) => x.future[0] ?? 0)),
    rows.filter((x) => x.status === 2).length,
    rows.filter((x) => x.status === 3).length,
  ]
}
// Validate the whole batch before committing any stock changes.
export function applyTransactions(state, items, records) {
  if (!records.length) throw Error('No transactions found.')
  const edits = structuredClone(state.edits)
  records.forEach(([store, sku, type, value, ...extra], i) => {
    const id = store + '-' + sku,
      x = items.find((x) => x.id === id)
    if (
      !x ||
      !['sale', 'receipt', 'count'].includes(type) ||
      !/^\d{1,6}$/.test(value) ||
      extra.length
    )
      throw Error('Invalid transaction ' + (i + 1))
    const edit = (edits[id] ??= { stock: 0, sold: 0 })
    const current = x.stock.at(-1) + edit.stock
    const next = type === 'count' ? +value : current + (type === 'sale' ? -value : +value)
    if (next < 0 || (next > current && next + (state.orders[id] || 0) > x.cap))
      throw Error(id + ' · Check available stock and capacity (' + x.cap + ').')
    edit.stock = next - x.stock.at(-1)
    if (type === 'sale') edit.sold += +value
  })
  return { ...state, edits }
}
