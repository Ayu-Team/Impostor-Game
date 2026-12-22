import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { io, type Socket } from 'socket.io-client'
import { attach } from '../server/rooms.js'
import { current, type Ticket, type View } from '../shared/game.js'

function event<T>(s: Socket, name: string, accept: (value: T) => boolean = () => true) {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Délai dépassé : ' + name)), 3000)
    s.on(name, function receive(data: T) {
      if (accept(data)) {
        s.off(name, receive)
        clearTimeout(timer)
        resolve(data)
      }
    })
  })
}
test('salon privé, hôte, vocal, reconnexion, expiration et transfert du salon', async (t) => {
  const http = createServer()
  const server = attach(http, JSON.parse(readFileSync('public/data/mots.json', 'utf8')), 700)
  await new Promise<void>((resolve) => http.listen(0, '127.0.0.1', resolve))
  const addr = http.address()
  assert.ok(addr && typeof addr !== 'string')
  const clients: Socket[] = []
  t.after(async () => {
    for (const socket of clients) socket.disconnect()
    await server.close()
  })
  function client() {
    const c = io('http://127.0.0.1:' + port, { forceNew: true, transports: ['websocket'] })
    clients.push(c)
    return c
  }
  const port = addr.port
  const host = client(),
    guest = client(),
    third = client()
  const enter = (s: Socket, name: string, code = '', password = 'test') =>
    s.emit('enter', { mode: code ? 'join' : 'create', profile: { name, color: 1 }, password, code })
  enter(host, 'A')
  const { code } = await event<Ticket>(host, 'ticket')
  enter(guest, 'B', code, 'no')
  assert.match(await event<string>(guest, 'notice'), /passe/)
  enter(guest, 'B', code)
  const ticket = await event<Ticket>(guest, 'ticket')
  enter(third, 'C', code)
  const v = await event<View>(third, 'view')
  assert.equal(v.players.length, 3)
  guest.emit('act', { type: 'start' })
  assert.match(await event<string>(guest, 'notice'), /impossible/)
  host.emit('act', { type: 'settings', settings: { ...v.settings, written: false } })
  await event<View>(host, 'view', (v) => !v.settings.written)
  host.emit('act', { type: 'start' })
  const start = await event<View>(third, 'view', (v) => v.round?.phase === 'deal')
  assert.equal(start.reveal, undefined)
  assert.ok(start.card)
  for (const s of clients) {
    s.emit('act', { type: 'ready' })
    const ready = await event<View>(
      host,
      'view',
      (v) => v.round?.ready.length === clients.indexOf(s) + 1,
    )
    if (s === third) assert.equal(ready.round?.phase, 'clues')
  }
  guest.disconnect()
  const paused = await event<View>(third, 'view', (v) => !!v.paused)
  assert.ok(paused.paused)
  const back = client()
  back.emit('resume', ticket)
  const restored = await event<View>(back, 'view')
  assert.equal(restored.me, v.players[1].id)
  assert.equal(restored.paused, undefined)
  assert.equal(restored.round?.phase, 'clues')
  const turn = current(restored.round!)
  const actor = [host, back, third][v.players.findIndex((p) => p.id === turn)]
  actor.emit('act', { type: 'next' })
  const next = await event<View>(actor, 'view', (v) => v.round?.turn === 1)
  assert.notEqual(current(next.round!), turn)
  host.disconnect()
  const freeze = await event<View>(back, 'view', (v) => !!v.paused)
  assert.ok(freeze.paused)
  const lobby = await event<View>(back, 'view')
  assert.equal(lobby.players[0].id, restored.me)
  assert.equal(lobby.round, undefined)
  assert.equal(lobby.paused, undefined)
})
