export async function api(path, body, method = body ? 'POST' : 'GET', signal) {
  const response = await fetch('/api' + path, {
    method,
    signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = await response.json().catch(() => null)
  if (!response.ok || !data)
    throw Object.assign(Error(data?.error || 'Check that Express is running on port 5000.'), {
      status: response.status,
    })
  return data
}
