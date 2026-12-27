import express from 'express'
import cors from 'cors'
import { api } from './routes/api.js'
import { errors, check } from './middleware/errors.js'
import { port } from './config/db.js'
export const app = express()
app.disable('x-powered-by')
const origins = ['localhost', '127.0.0.1', '[::1]'].flatMap((h) =>
  [5173, 4173, port].map((p) => 'http://' + h + ':' + p),
)
app.use(
  (req, res, next) => {
    check(
      ['127.0.0.1', 'localhost', '[::1]'].includes(req.hostname) &&
        (!req.headers.origin || origins.includes(req.headers.origin)),
      'Local access only',
      403,
    )
    res.set('Cache-Control', 'no-store')
    next()
  },
  cors({ origin: origins, credentials: true }),
  express.json({ limit: '1mb' }),
)
app.use('/api', api)
app.use((req, res) => res.status(404).json({ error: 'Route not found' }))
app.use(errors)
