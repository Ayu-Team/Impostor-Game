import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { io, type Socket } from 'socket.io-client'
import { attach } from '../server/rooms.js'
import { current, type Ticket, type View, type Listing } from '../shared/game.js'

function event<T>(s: Socket, name: string, accept: (value: T) => boolean = () => true) {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Délai dépassé : ' + name)), 8500)
    s.on(name, function receive(data: T) {
      if (accept(data)) {
        s.off(name, receive)
        clearTimeout(timer)
        resolve(data)
      }
    })
  })
}
test('salon privé sans MJ, dictionnaire seul, vocal, reconnexion et transfert du salon', async (t) => {
  const http = createServer()
  const book = JSON.parse(readFileSync('public/data/mots.json', 'utf8'))
  const server = attach(http, book, 700)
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
  const settings = { ...v.settings, written: false, categories: [book.categories[0].nom] }
  guest.emit('act', { type: 'settings', settings })
  assert.match(await event<string>(guest, 'notice'), /impossible/)
  // Trois personnes connectées dans un salon de huit places ne suffisent pas pour un MJ.
  for (const invalid of [{ master: v.me }, { customPairs: [['Lune', 'Soleil']] }]) {
    host.emit('act', { type: 'settings', settings: { ...settings, ...invalid } })
    assert.ok(await event<string>(host, 'notice'))
  }
  const guestLobby = event<View>(guest, 'view', (v) => !v.settings.written)
  host.emit('act', { type: 'settings', settings })
  const hostLobby = await event<View>(host, 'view', (v) => !v.settings.written)
  for (const lobby of [hostLobby, await guestLobby]) {
    assert.equal(lobby.settings.master, '')
    assert.deepEqual(lobby.settings.customPairs, [])
    assert.doesNotMatch(JSON.stringify(lobby), /Lune|Soleil/)
  }

  host.emit('act', { type: 'start' })
  const start = await event<View>(third, 'view', (v) => v.round?.phase === 'deal')
  assert.equal(start.reveal, undefined)
  assert.ok(start.card)
  assert.ok(book.categories[0].paires.flat().includes(start.card))
  assert.doesNotMatch(JSON.stringify(start), /Lune|Soleil/)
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
  const paused = await event<View>(third, 'view', (v) => v.players.some((p) => !!p.away))
  assert.ok(paused.players[1].away)
  const back = client()
  back.emit('resume', ticket)
  const restored = await event<View>(back, 'view')
  assert.deepEqual(restored.settings.customPairs, [])
  assert.equal(restored.me, v.players[1].id)
  assert.equal(restored.players[1].away, undefined)
  assert.equal(restored.round?.phase, 'clues')
  const turn = current(restored.round!)
  const actor = [host, back, third][v.players.findIndex((p) => p.id === turn)]
  actor.emit('act', { type: 'next' })
  const next = await event<View>(actor, 'view', (v) => v.round?.turn === restored.round!.turn + 1)
  assert.notEqual(current(next.round!), turn)
  host.disconnect()
  const freeze = await event<View>(back, 'view', (v) => v.players.some((p) => !!p.away))
  assert.ok(freeze.players[0].away)
  const stopped = await event<View>(back, 'view', (v) => v.round?.phase === 'end')
  assert.ok(stopped.round?.reason)
  back.emit('act', { type: 'lobby' })
  const lobby = await event<View>(back, 'view', (v) => !v.round)
  assert.equal(lobby.players[0].id, restored.me)
  assert.deepEqual(lobby.settings.customPairs, [])
  assert.ok(lobby.settings.categories.length)
  assert.equal(lobby.round, undefined)
  assert.equal(lobby.players[0].away, undefined)
})
test('annuaire, capacité, bannissement, reprise tardive et intégration à la revanche', async (t) => {
  const http = createServer()
  const server = attach(http, JSON.parse(readFileSync('public/data/mots.json', 'utf8')), 500)
  await new Promise<void>((resolve) => http.listen(0, '127.0.0.1', resolve))
  const addr = http.address()
  assert.ok(addr && typeof addr !== 'string')
  const clients: Socket[] = []
  t.after(async () => {
    for (const socket of clients) socket.disconnect()
    await server.close()
  })
  function client(device = String(clients.length).padStart(16, '0')) {
    const c = io('http://127.0.0.1:' + port, {
      auth: { device },
      forceNew: true,
      transports: ['websocket'],
    })
    clients.push(c)
    return c
  }
  const port = addr.port
  const enter = (s: Socket, name: string, code = '', capacity = 5) =>
    s.emit('enter', {
      mode: code ? 'join' : 'create',
      profile: { name, color: 1 },
      password: '',
      code,
      capacity,
    })
  const host = client(),
    stranger = client('ban-this-browser-01')
  enter(host, 'A', '', 9)
  assert.match(await event<string>(host, 'notice'), /places/)
  enter(host, 'A')
  const { code } = await event<Ticket>(host, 'ticket')
  stranger.emit('list')
  assert.deepEqual(await event<Listing[]>(stranger, 'rooms'), [
    { code, host: 'A', count: 1, capacity: 5, locked: false, playing: false },
  ])
  enter(stranger, 'Z', code)
  const unwanted = await event<View>(stranger, 'view')
  stranger.emit('act', { type: 'ban', value: unwanted.players[0].id })
  assert.match(await event<string>(stranger, 'notice'), /impossible/)
  host.emit('act', { type: 'ban', value: unwanted.me })
  await event(stranger, 'banned')
  const banned = client('ban-this-browser-01')
  enter(banned, 'Autre', code)
  assert.match(await event<string>(banned, 'notice'), /banni/)
  const active = [host]
  const tickets: Ticket[] = []
  for (const name of ['B', 'C', 'D', 'E']) {
    const c = client()
    active.push(c)
    enter(c, name, code)
    tickets.push(await event<Ticket>(c, 'ticket'))
  }
  const overflow = client()
  enter(overflow, 'F', code)
  assert.match(await event<string>(overflow, 'notice'), /complet/)
  const cards = active.map((c) => event<View>(c, 'view', (v) => v.round?.phase === 'deal'))
  host.emit('act', { type: 'start' })
  const hands = await Promise.all(cards)
  const common = hands.find((h) => hands.filter((a) => a.card === h.card).length > 1)!.card!
  const spy = hands.find((h) => h.card !== common)!
  const index = hands.findIndex((h, i) => i > 0 && h.card === common)
  const gone = active[index]
  gone.disconnect()
  const remaining = active.filter((c) => c !== gone)
  for (const c of remaining) c.emit('act', { type: 'ready' })
  // La distribution attend le retour du joueur ou la fin de son délai.
  const reduced = await event<View>(host, 'view', (v) => v.players.length === 4)
  assert.equal(reduced.round?.alive.length, 4)
  const late = client()
  late.emit('resume', tickets[index - 1])
  const waiting = await event<View>(late, 'view')
  assert.equal(waiting.waiting, true)
  assert.equal(waiting.round, undefined)
  assert.equal(waiting.card, undefined)
  late.emit('act', { type: 'request' })
  assert.match(await event<string>(late, 'notice'), /prochaine/)
  let state = reduced
  for (let i = 0; i < 4; i++) {
    const turn = current(state.round!)
    const c = active[hands.findIndex((h) => h.me === turn)]
    c.emit('act', { type: 'clue', value: 'exemple' })
    state = await event<View>(host, 'view', (v) => v.round?.clues.length === i + 1)
  }
  for (const c of remaining.slice(0, 3)) c.emit('act', { type: 'request' })
  await event<View>(host, 'view', (v) => v.round?.phase === 'vote')
  for (const c of remaining) c.emit('act', { type: 'vote', value: spy.me })
  await event<View>(host, 'view', (v) => v.round?.phase === 'guess')
  active[hands.indexOf(spy)].emit('act', { type: 'guess', value: 'perdu' })
  const result = await event<View>(late, 'view', (v) => v.round?.phase === 'end')
  assert.equal(result.waiting, false)
  assert.equal(result.players.find((p) => p.id === result.me)?.score, 0)
  host.emit('act', { type: 'start' })
  const replay = await event<View>(late, 'view', (v) => v.round?.phase === 'deal')
  assert.ok(replay.round!.alive.includes(replay.me))
  assert.ok(replay.card)
})

test('une reprise rapide remplace l’ancienne connexion sans perdre la carte ni le tour', async (t) => {
  const http = createServer()
  const server = attach(http, JSON.parse(readFileSync('public/data/mots.json', 'utf8')))
  await new Promise<void>((resolve) => http.listen(0, '127.0.0.1', resolve))
  const addr = http.address()
  assert.ok(addr && typeof addr !== 'string')
  const clients: Socket[] = []
  t.after(async () => {
    for (const socket of clients) socket.disconnect()
    await server.close()
  })
  const connect = (device: string) => {
    const socket = io('http://127.0.0.1:' + addr.port, {
      auth: { device },
      forceNew: true,
      transports: ['websocket'],
    })
    clients.push(socket)
    return socket
  }
  const device = 'navigateur-hote-0001'
  const host = connect(device)
  host.emit('enter', { mode: 'create', profile: { name: 'Alice', color: 1 }, password: '' })
  const ticket = await event<Ticket>(host, 'ticket')
  for (const name of ['Benoît', 'Clara']) {
    const guest = connect('navigateur-invite-' + clients.length)
    guest.emit('enter', {
      mode: 'join',
      code: ticket.code,
      profile: { name, color: 2 },
      password: '',
    })
    await event(guest, 'ticket')
  }
  host.emit('act', { type: 'start' })
  const firstView = await event<View>(host, 'view', (v) => v.round?.phase === 'deal')
  const other = connect('autre-navigateur-123')
  other.emit('resume', ticket)
  await event(other, 'expired')
  const reload = connect(device)
  const replaced = event(host, 'expired')
  const newTicket = event<Ticket>(reload, 'ticket')
  const nextView = event<View>(reload, 'view')
  reload.emit('resume', ticket)
  await replaced
  assert.notEqual((await newTicket).token, ticket.token)
  const next = await nextView
  assert.equal(next.me, firstView.me)
  assert.equal(next.card, firstView.card)
  assert.deepEqual(next.round, firstView.round)
  assert.equal(next.players.length, 3)
  assert.ok(next.players.every((p) => !p.away))
  const stale = connect(device)
  stale.emit('resume', ticket)
  await event(stale, 'expired')
  reload.emit('act', { type: 'ready' })
  await event<View>(reload, 'view', (v) => !!v.round?.ready.includes(v.me))
})
