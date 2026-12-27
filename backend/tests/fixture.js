import { randomUUID } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import mongoose from 'mongoose'
import { once } from 'node:events'
import { root, connect, close } from '../config/db.js'
import { app } from '../app.js'
import assert from 'node:assert/strict'
export async function fixture() {
  const db = 'smartstorage_test_' + randomUUID().replaceAll('-', '')
  process.env.MONGO_URI = 'mongodb://127.0.0.1:27017/' + db
  const seed = spawnSync(process.execPath, [root + 'backend/seed.js'], { encoding: 'utf8' })
  assert.equal(seed.status, 0, seed.stderr)
  await connect()
  assert.equal(mongoose.connection.name, db)
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const url = 'http://127.0.0.1:' + server.address().port
  function client() {
    let cookie = ''
    return async (path, body, status = 200, method = body ? 'POST' : 'GET') => {
      const r = await fetch(url + '/api' + path, {
        method,
        body: JSON.stringify(body),
        headers: { cookie, 'Content-Type': 'application/json' },
      })
      if (r.headers.has('set-cookie')) cookie = r.headers.get('set-cookie').split(';')[0]
      const data = await r.json()
      assert.equal(r.status, status, path + ' ' + data.error)
      return data
    }
  }
  const passwords = { admin: randomUUID(), owner: randomUUID(), manager: randomUUID() }
  const req = client()
  await req('/inventory', undefined, 401)
  await req('/auth/setup', passwords)
  await req('/auth/setup', passwords, 409)
  async function login(role, password = passwords[role]) {
    const call = client()
    const u = await call('/auth/login', { login: role, password })
    assert.ok(!u.hash)
    return call
  }
  async function finish() {
    server.close()
    assert.equal(mongoose.connection.name, db)
    await mongoose.connection.dropDatabase()
    await close()
  }
  return { url, login, req, passwords, finish }
}
