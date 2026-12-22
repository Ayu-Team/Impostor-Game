import express from 'express'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { attach } from './rooms.js'

const dev = process.argv.includes('--dev')
const app = express()
const server = createServer(app)
attach(server, JSON.parse(readFileSync((dev ? 'public' : 'dist') + '/data/mots.json', 'utf8')))
if (dev) {
  const vite = await import('vite')
  const client = await vite.createServer({
    server: { middlewareMode: true, hmr: { server, path: '/vite-hmr' } },
  })
  app.use(client.middlewares)
} else app.use(express.static('dist'))
const port = Number(process.env.PORT ?? 3000)
server.listen(port, process.env.HOST ?? (dev ? '127.0.0.1' : '0.0.0.0'), () =>
  console.log('L’Imposteur · http://localhost:' + port),
)
