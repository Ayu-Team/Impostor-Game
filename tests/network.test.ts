import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { io, type Socket } from 'socket.io-client'
import { attach } from '../server/rooms.js'
import { current, type Ticket, type View, type Action } from '../shared/game.js'
import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'

const book = JSON.parse(readFileSync('public/data/mots.json', 'utf8'))
async function group(t: TestContext, n: number, capacity = 8) {
  const http = createServer()
  const server = attach(http, book, 900)
  await new Promise<void>((resolve) => http.listen(0, '127.0.0.1', resolve))
  const address = http.address()
  assert.ok(address && typeof address !== 'string')
  const all: Socket[] = [],
    views: View[] = [],
    tickets: Ticket[] = []
  const actors = Array.from({ length: n }, (_, i) => connect(i))
  function connect(i: number) {
    const socket = io('http://127.0.0.1:' + port(), {
      forceNew: true,
      transports: ['websocket'],
      auth: { device: 'browser-of-player-' + i },
    })
    all.push(socket)
    socket.on('view', (v) => {
      views[i] = v
    })
    socket.on('ticket', (v) => {
      tickets[i] = v
    })
    return socket
  }
  function port() {
    return (address as { port: number }).port
  }
  t.after(async () => {
    for (const socket of all) socket.disconnect()
    await server.close()
  })
  async function wait(ok: () => boolean) {
    const start = Date.now()
    while (!ok()) {
      if (Date.now() - start > 13000) throw Error('État non reçu ' + ok.toString())
      await delay(12)
    }
  }
  for (let i = 0; i < n; i++) {
    actors[i].emit('enter', {
      mode: i ? 'join' : 'create',
      capacity,
      profile: { name: 'Alice' + i, color: i },
      password: '',
      code: tickets[0]?.code,
    })
    await wait(() => !!views[i])
  }
  await wait(() => views[0].players.length === n)
  const send = (i: number, action: Action) => actors[i].emit('act', action)
  const index = (id: string) => views.findIndex((v) => v.me === id)
  async function start(written = true, timed = true) {
    send(0, { type: 'settings', settings: { ...views[0].settings, written, timed } })
    send(0, { type: 'start' })
    await wait(() => views.every((v) => v.round?.phase === 'deal'))
    for (let i = 0; i < n; i++) send(i, { type: 'ready' })
    await wait(() => views.every((v) => v.round?.phase === 'clues'))
    const spy = views.findIndex((v) => views.filter((x) => x.card === v.card).length === 1)
    assert.ok(spy >= 0)
    return spy
  }
  return { views, tickets, actors, send, start, wait, index, connect }
}
for (const n of [3, 8])
  for (const written of [true, false])
    for (const timed of [true, false]) {
      test(
        'Socket.IO • ' +
          n +
          ' • ' +
          (written ? 'écrit' : 'vocal') +
          ' • ' +
          (timed ? 'chrono' : 'libre'),
        { timeout: 25000 },
        async (t) => {
          const { views, send, start, wait, index } = await group(t, n)
          const spy = await start(written, timed)
          const round = () => views[0].round!
          for (const id of round().order) {
            assert.equal(id, current(round()))
            const i = index(id)
            send(i, written ? { type: 'clue', value: 'canari' } : { type: 'next' })
            await wait(() => current(round()) !== id)
          }
          assert.equal(round().lap, 2)
          for (let i = 0; i < Math.floor(n / 2) + 1; i++) send(i, { type: 'request' })
          await wait(() => round().phase === 'vote')
          for (let i = 0; i < n; i++) send(i, { type: 'vote', value: views[spy].me })
          await wait(() => round().phase === 'summary')
          assert.equal(round().tally?.[views[spy].me], n)
          assert.ok(views.every((v) => !v.reveal))
          await wait(() => round().phase === 'guess')
          send(spy, { type: 'guess', value: 'perdu' })
          await wait(() => views.every((v) => v.round?.winner === 'group'))
        },
      )
    }
test(
  'Socket.IO • seul le MJ nommé par l’hôte fournit les mots et voit la distribution',
  { timeout: 15000 },
  async (t) => {
    const { views, actors, send, wait } = await group(t, 4, 4)
    const master = views[2].me
    const settings = { ...views[0].settings, master }
    const pairs: [string, string][] = [
      ['Aube secrète', 'Crépuscule secret'],
      ['Île cachée', 'Archipel caché'],
    ]
    async function refuse(i: number, action: Action) {
      const notice = new Promise<string>((resolve) => actors[i].once('notice', resolve))
      send(i, action)
      assert.ok(await notice)
    }
    await refuse(2, { type: 'settings', settings })
    await refuse(0, { type: 'settings', settings: { ...settings, white: true } })
    await refuse(0, { type: 'settings', settings: { ...settings, customPairs: pairs } })
    send(0, { type: 'settings', settings })
    await wait(() => views.every((v) => v.settings.master === master))
    send(0, { type: 'start' })
    await wait(() => views.every((v) => v.round?.phase === 'choose'))
    await refuse(0, { type: 'choose', pairs })
    await refuse(1, { type: 'choose', pairs })
    await refuse(2, { type: 'choose', pairs: [] })
    for (const v of views) {
      assert.equal(v.round?.phase, 'choose')
      assert.equal(v.card, undefined)
      assert.equal(v.reveal, undefined)
    }
    send(2, { type: 'choose', pairs })
    await wait(() => views.every((v) => v.round?.phase === 'deal'))
    const secret = views[2].reveal!
    assert.ok(pairs.some(([word, other]) => word === secret.word && other === secret.other))
    assert.notEqual(secret.spy, master)
    for (const v of views) {
      assert.deepEqual(v.settings.customPairs, [])
      assert.ok(!v.round!.order.includes(master))
      const expected =
        v.me === master ? undefined : v.me === secret.spy ? secret.other : secret.word
      assert.equal(v.card, expected)
      if (v.me !== master) assert.equal(v.reveal, undefined)
      for (const word of pairs.flat()) {
        if (word !== expected && !(v.me === master && [secret.word, secret.other].includes(word)))
          assert.ok(!JSON.stringify(v).includes(word))
      }
    }
    await refuse(2, { type: 'choose', pairs })
    await refuse(2, { type: 'ready' })
    for (const i of [0, 1, 3]) send(i, { type: 'ready' })
    await wait(() => views.every((v) => v.round?.phase === 'clues'))
    assert.deepEqual(views[2].reveal, secret)
    send(0, { type: 'lobby' })
    await wait(() => views.every((v) => !v.round))
    for (const v of views) {
      assert.equal(v.reveal, undefined)
      for (const word of pairs.flat()) assert.ok(!JSON.stringify(v).includes(word))
    }
    send(1, { type: 'leave' })
    await wait(() => views[0].players.length === 3)
    assert.equal(views[0].settings.master, '')
  },
)
test('Hôte au salon, arrêt sans points, retour en jeu et transfert à la sortie', async (t) => {
  const { views, send, start, wait, actors } = await group(t, 5)
  // Pour éviter tout tirage dépendant du hasard, le premier essai utilise le MJ.
  send(0, { type: 'settings', settings: { ...views[0].settings, master: views[0].me } })
  send(0, { type: 'start' })
  await wait(() => views[0].round?.phase === 'choose')
  send(0, { type: 'choose', pairs: [['Erable', 'Chêne']] })
  await wait(() => views[1].round?.phase === 'deal')
  send(0, { type: 'back' })
  await wait(() => !!views[0].waiting)
  assert.equal(views[0].round, undefined)
  assert.equal(views[0].reveal, undefined)
  assert.equal(views[0].players[0].id, views[0].me)
  send(0, { type: 'return' })
  await wait(() => !!views[0].reveal)
  send(0, { type: 'back' })
  send(0, { type: 'lobby' })
  await wait(() => views.every((v) => !v.waiting && !v.round))
  assert.ok(views[0].players.every((p) => !p.score))
  send(0, { type: 'settings', settings: { ...views[0].settings, master: '' } })
  await wait(() => !views[0].settings.master)
  const spy = await start()
  const guest = spy === 1 ? 2 : 1,
    card = views[guest].card
  send(guest, { type: 'back' })
  await wait(() => !!views[guest].waiting)
  assert.equal(views[guest].card, undefined)
  send(guest, { type: 'return' })
  await wait(() => !!views[0].round?.back)
  send(0, { type: 'approve', value: true })
  await wait(() => views[guest].card === card)
  actors[0].emit('act', { type: 'leave' })
  await wait(() => views[1].players[0].id === views[1].me)
})
test('Trois coupures brèves puis départ immédiat, récupération du siège et de la main', async (t) => {
  const { views, tickets, actors, wait, start, connect } = await group(t, 5)
  const spy = await start(),
    guest = spy === 1 ? 2 : 1
  const me = views[guest].me,
    card = views[guest].card
  for (let i = 0; i < 4; i++) {
    actors[guest].disconnect()
    if (i < 3) await wait(() => !!views[0].players.find((p) => p.id === me)?.away)
    else await wait(() => views[0].players.length === 4)
    actors[guest] = connect(guest)
    actors[guest].emit('resume', tickets[guest])
    await wait(() => views[0].players.length === 5 && views[0].players.every((p) => !p.away))
    if (i < 3) assert.equal(views[guest].card, card)
  }
  await wait(() => views[guest].returnState === 'eligible')
  assert.equal(views[guest].me, me)
})
