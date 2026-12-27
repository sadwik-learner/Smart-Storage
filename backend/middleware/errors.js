export function check(ok, message = 'Invalid input', status = 400) {
  if (!ok) throw Object.assign(Error(message), { status })
}
export function errors(err, req, res, next) {
  const invalid = err.name === 'ZodError' || err.name === 'ValidationError'
  const status = invalid ? 400 : err.code === 11000 ? 409 : err.status || 500
  if (status >= 500) console.error(err.message)
  res.status(status).json({
    error: invalid
      ? err.issues?.[0]?.message || 'Invalid record'
      : status === 409
        ? 'Conflict: ' + (err.code === 11000 ? 'duplicate record' : err.message)
        : status >= 500
          ? 'Service unavailable. Check the backend log.'
          : err.type
            ? 'Invalid request body'
            : err.message,
  })
}
