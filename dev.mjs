import { spawn } from 'node:child_process'
const services = ['backend/server.js', 'web/node_modules/vite/bin/vite.js'].map((file) =>
  spawn(process.execPath, [file.slice(file.indexOf('/') + 1)], {
    cwd: file.split('/')[0],
    stdio: 'inherit',
  }),
)
for (const child of services)
  child.on('exit', (code) => {
    process.exitCode = code ?? 1
    for (const peer of services) if (peer.exitCode === null) peer.kill()
  })
