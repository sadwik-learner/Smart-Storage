export function parseCSV(text) {
  const rows = text
    .trim()
    .split(/\r?\n/)
    .map((line) => line.split(',').map((cell) => cell.trim().replace(/^"|"$/g, '')))
  if (rows.shift().join(',').toLowerCase() !== 'store,product,type,units')
    throw Error('Expected CSV header: store,product,type,units')
  return rows
}
