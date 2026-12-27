import { createServer } from 'node:net'
import { once } from 'node:events'
import mongoose from 'mongoose'
import { fileURLToPath } from 'node:url'
export const root = fileURLToPath(new URL('../../', import.meta.url))
process.loadEnvFile(root + 'backend/.env')
export const port = Number(process.env.PORT)
let lock
export async function connect() {
  const uri = process.env.MONGO_URI
  if (!/^mongodb:\/\/127\.0\.0\.1:27017\/smartstorage(?:_test_[a-z0-9]+)?$/.test(uri))
    throw Error('Expected a local SmartStorage URI')
  if (uri.endsWith('/smartstorage')) {
    // One writer per workstation. The OS releases this loopback lock on exit.
    lock = createServer((socket) => socket.end())
    lock.listen(5019, '127.0.0.1')
    await once(lock, 'listening')
    lock.unref()
  }
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 4000 })
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()))
}
export async function close() {
  await mongoose.disconnect()
  lock?.close()
}
