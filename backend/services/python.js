import { spawn } from 'node:child_process'
import { root } from '../config/db.js'
export function python(action, data, timeoutMs = action === 'forecast' ? 300000 : 30000) {
  return new Promise((resolve, reject) => {
    const executable =
      process.env.ML_PYTHON ||
      root + (process.platform === 'win32' ? '.venv-ml/Scripts/python.exe' : '.venv-ml/bin/python')
    const child = spawn(executable, [root + 'ml-service/worker.py', action], {
      cwd: root,
      windowsHide: true,
    })
    let output = '',
      errors = ''
    let timedOut = false
    const timer = setTimeout(() => {
      timedOut = true
      child.kill()
    }, timeoutMs)
    timer.unref()
    child.once('error', (err) => {
      clearTimeout(timer)
      reject(err)
    })
    child.stdout.on('data', (b) => (output += b))
    child.stderr.on('data', (b) => (errors += b))
    child.stdin.on('error', reject)
    child.on('close', (code) => {
      clearTimeout(timer)
      if (timedOut) return reject(Error('Python worker timed out'))
      if (code !== 0) return reject(Error(errors.slice(-500) || 'Python process stopped'))
      try {
        resolve(JSON.parse(output))
      } catch (e) {
        reject(e)
      }
    })
    child.stdin.end(JSON.stringify(data))
  })
}
