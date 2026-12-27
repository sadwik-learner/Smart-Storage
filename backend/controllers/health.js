import mongoose from 'mongoose'
export async function health(req, res) {
  await mongoose.connection.db.admin().ping()
  res.json({ status: 'ok', database: mongoose.connection.name })
}
