import { app } from './app.js'
import { connect, port } from './config/db.js'
import { recover } from './services/jobs.js'
await connect()
await recover()
app.listen(port, '127.0.0.1', () => console.log('SmartStorage API on http://127.0.0.1:' + port))
