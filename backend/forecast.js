import { connect, close } from './config/db.js'
import { Job } from './models/index.js'
import { start } from './services/jobs.js'
import { serial } from './services/writer.js'
import { setTimeout as wait } from 'node:timers/promises'
await connect()
try {
  const job = await serial(() => start({ user: { role: 'admin', _id: 'local-cli' } }))
  let result
  do {
    await wait(500)
    result = await Job.findById(job._id).lean()
  } while (result.active)
  console.log(result)
  if (result.status !== 'completed') process.exitCode = 1
} finally {
  await close()
}
