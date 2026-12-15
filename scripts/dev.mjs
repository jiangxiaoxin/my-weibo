import { createServer } from 'vite'
import { spawn } from 'node:child_process'
import electron from 'electron'
const server = await createServer({ server: { host: '127.0.0.1', port: 5189, strictPort: true } })
await server.listen()
const child = spawn(electron, ['.', '--weibo-dev'], { stdio: 'inherit' })
child.on('exit', async (code) => {
  await server.close()
  process.exit(code ?? 1)
})
