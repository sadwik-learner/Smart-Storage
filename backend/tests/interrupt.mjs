// Test process only. Stop after the first journaled settings write, before inventory replay.
import { Settings } from '../models/index.js'
if (
  !/^mongodb:\/\/127\.0\.0\.1:27017\/smartstorage_test_[a-f0-9]{32}$/.test(
    process.env.MONGO_URI || '',
  )
)
  throw Error('Test database required')
const write = Settings.bulkWrite.bind(Settings)
Settings.bulkWrite = async (...args) => {
  await write(...args)
  process.exit(73)
}
await import('../server.js')
