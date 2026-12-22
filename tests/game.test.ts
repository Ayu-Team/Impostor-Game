import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  act,
  cardFor,
  canPoll,
  current,
  defaults,
  start,
  project,
  tick,
  validSettings,
  type Book,
  type Room,
  type Settings,
} from '../shared/game.js'

const book: Book = JSON.parse(readFileSync('public/data/mots.json', 'utf8'))
function setup(n = 4, settings: Partial<Settings> = { timed: false }, code = 'ABCDE') {
  const players = Array.from({ length: n }, (_, i) => ({
    id: String(i),
    name: 'Joueur ' + i,
    color: i,
    score: 0,
  }))
  const room: Room = { players, code, settings: { ...defaults(book), ...settings } }
  const g = start(room, book),
    r = g.round
  const ids = players.map((p) => p.id),
    spy = g.secret.spy
  const group = ids.filter((id) => id !== spy)
  const ready = () => ids.forEach((id) => assert.ok(act(room, g, id, { type: 'ready' }, 100)))
  const request = () =>
    r.alive
      .slice(0, Math.floor(r.alive.length / 2) + 1)
      .forEach((id) => assert.ok(act(room, g, id, { type: 'request' }, 500)))
  const votes = (targets: string[]) =>
    r.alive.forEach((id, i) => assert.ok(act(room, g, id, { type: 'vote', value: targets[i] })))
  return { room, g, r, ids, spy, group, ready, request, votes }
}
test('96 paires valides et paramètres bornés', () => {
  const pairs = book.categories.flatMap((c) => c.paires)
  assert.ok(pairs.length >= 96)
  for (const [a, b] of pairs) assert.ok(a && b && a !== b)
  for (const s of [
    { categories: [] },
    { points: [1, 2, 3, 11] },
    { poll: 0 },
    { seconds: Infinity },
    { categories: ['?'] },
  ]) {
    assert.equal(validSettings({ ...defaults(book), ...s }, book), false)
  }
  for (const n of [2, 9]) assert.throws(() => setup(n))
})
test('un seul imposteur, projection privée et choix de catégorie', () => {
  for (const near of [true, false]) {
    const { room, g, spy, group } = setup(8, { near, categories: ['Lieux'] })
    assert.ok(book.categories[0].paires.flat().includes(g.secret.word))
    assert.ok(group.every((id) => cardFor(g, id) === g.secret.word))
    assert.notEqual(cardFor(g, spy), g.secret.word)
    assert.equal(!!cardFor(g, spy), near)
    const v = project(room, g, spy)
    assert.equal(v.reveal, undefined)
    assert.ok(!JSON.stringify(v).includes('"' + g.secret.word + '"'))
    assert.ok(!('ballots' in v))
  }
})
test('premier tour, contrôles des indices, chrono et abstentions automatiques', () => {
  const { room, g, r, ready, request } = setup(3, { timed: true })
  ready()
  assert.equal(canPoll(r, room.settings), false)
  assert.equal(act(room, g, r.alive[1], { type: 'clue', value: 'non' }), false)
  for (const value of ['deux mots', cardFor(g, current(r))])
    assert.equal(act(room, g, current(r), { type: 'clue', value }), false)
  assert.ok(act(room, g, current(r), { type: 'clue', value: 'test' }, 100))
  assert.equal(tick(room, g, 30099), false)
  assert.ok(tick(room, g, 30100))
  assert.ok(tick(room, g, 60100))
  assert.ok(canPoll(r, room.settings))
  request()
  assert.equal(r.deadline, 45500)
  assert.ok(tick(room, g, 45500))
  assert.equal(r.tally?.[''], 3)
  assert.equal(r.phase, 'clues')
})
test('majorité stricte, égalité, abstentions, votes uniques', () => {
  const { room, g, r, ids, ready, request, votes } = setup()
  ready()
  for (const id of ids.slice(0, 2)) act(room, g, id, { type: 'request' })
  assert.equal(r.phase, 'clues')
  act(room, g, ids[2], { type: 'request' })
  assert.ok(act(room, g, '0', { type: 'vote', value: '1' }))
  assert.ok(!act(room, g, '0', { type: 'vote', value: '2' }))
  for (const id of ['1', '2', '3'])
    act(room, g, id, { type: 'vote', value: id === '1' ? '1' : '0' })
  assert.equal(r.alive.length, 4)
  request()
  votes(['', '', '2', '2'])
  assert.equal(r.alive.length, 4)
  request()
  votes(['', '', '', '2'])
  assert.equal(r.alive.length, 4)
})
test('un innocent éliminé ne peut plus voter, victoire à deux survivants', () => {
  const { room, g, r, group, spy, ready, request, votes } = setup()
  ready()
  request()
  votes(Array(4).fill(group[0]))
  assert.ok(!act(room, g, group[0], { type: 'request' }))
  request()
  votes(Array(3).fill(group[1]))
  assert.equal(r.winner, 'spy')
  assert.equal(r.gains?.[spy], 4)
})
test('dernière chance réservée à l’imposteur, accents et bonus du dernier vote', () => {
  for (const success of [true, false]) {
    const { room, g, r, group, spy, ready, request, votes } = setup()
    g.secret.word = 'école'
    ready()
    request()
    votes(r.alive.map((id) => (id === group[0] ? '' : spy)))
    assert.equal(r.phase, 'guess')
    assert.ok(!act(room, g, group[0], { type: 'guess', value: 'ecole' }))
    assert.ok(act(room, g, spy, { type: 'guess', value: success ? 'ECOLE' : 'raté' }))
    assert.equal(r.winner, success ? 'spy' : 'group')
    assert.equal(r.gains?.[spy], success ? 2 : 0)
    assert.equal(r.gains?.[group[0]], success ? 0 : 2)
    assert.equal(r.gains?.[group[1]], success ? 0 : 3)
    assert.ok(!act(room, g, spy, { type: 'guess', value: 'ecole' }))
  }
})
test('pas de bonus en local, scores désactivables', () => {
  for (const scoring of [true, false]) {
    const { room, g, r, spy, group, ready, request, votes } = setup(
      3,
      { timed: false, scoring },
      '',
    )
    ready()
    request()
    votes([spy, spy, spy])
    act(room, g, spy, { type: 'guess', value: 'raté' })
    assert.equal(r.gains?.[group[0]], scoring ? 2 : 0)
  }
})
