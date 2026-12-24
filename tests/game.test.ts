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
  pool,
  tick,
  validSettings,
  withdraw,
  skipAbsent,
  type Book,
  type Room,
  type Settings,
} from '../shared/game.js'

import { validPairs, pairKey, matchesWord, type Pair } from '../shared/words.js'

const book: Book = JSON.parse(readFileSync('public/data/mots.json', 'utf8'))
function setup(n = 4, settings: Partial<Settings> = { timed: false }, code = 'ABCDE') {
  const players = Array.from({ length: n }, (_, i) => ({
    id: String(i),
    name: 'Joueur ' + i,
    color: i,
    score: 0,
  }))
  const room: Room = { players, code, capacity: 8, settings: { ...defaults(book), ...settings } }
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
test('196 paires valides et paramètres bornés', () => {
  const pairs = book.categories.flatMap((c) => c.paires)
  assert.ok(pairs.length >= 196)
  assert.equal(new Set(pairs.map(pairKey)).size, pairs.length)
  assert.ok(validPairs([], book))
  for (const pair of pairs) assert.ok(validPairs([pair], { categories: [] }))
  const anime = book.categories.find((c) => c.nom === 'Animé')!
  assert.ok(anime.paires.some(([a, b]) => a === 'Kirua' && b === 'Sasuke'))
  assert.ok(book.categories.find((c) => c.nom === 'Jeux vidéo')!.paires.length >= 40)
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

test('les paires ajoutées rejoignent les catégories choisies sans croiser les mots', () => {
  const customPairs: Pair[] = [
    ['Lune', 'Soleil'],
    ['Mars', 'Vénus'],
  ]
  const settings = { ...defaults(book), categories: ['Lieux'], customPairs }
  assert.deepEqual(pool(settings, book), [...book.categories[0].paires, ...customPairs])
  const { room } = setup(3, { categories: [], customPairs })
  for (const previous of ['Mars', 'Vénus']) {
    const { secret } = start(room, book, previous)
    assert.deepEqual(new Set([secret.word, secret.other]), new Set(customPairs[0]))
  }
  room.settings.near = false
  const { secret } = start(room, book, 'Lune')
  assert.ok(customPairs[1].includes(secret.word))
  assert.equal(secret.other, '')
})

test('le serveur refuse les paires incomplètes, identiques, inversées ou hors limites', () => {
  const s = defaults(book)
  for (const item of [
    null,
    'mot',
    [],
    ['a'],
    ['a', 'b', 'c'],
    [1, 'B'],
    ['a', '  '],
    ['A', 'a'],
    ['été', 'ETE'],
    ['A', 'a'.repeat(41)],
    ['piscine', 'PLAGE'],
    ['Sasuke', 'Killua'],
  ]) {
    assert.equal(validPairs([item], book), false)
  }
  assert.equal(
    validSettings(
      {
        ...s,
        customPairs: [
          ['Thé vert', 'Café noir'],
          ['Cafe Noir', 'the vert'],
        ],
      },
      book,
    ),
    false,
  )
  const full: Pair[] = Array.from({ length: 50 }, (_, i) => ['A' + i, 'B' + i])
  assert.ok(validPairs(full, book))
  assert.ok(!validPairs([...full, ['C', 'D']], book))
})
test('les réponses acceptent les variantes usuelles et les titres composés', () => {
  assert.ok(matchesWord('Killua', 'Kirua'))
  assert.ok(matchesWord('Hunter × Hunter', 'Hunter x Hunter'))
  assert.ok(matchesWord('  l attaque  des titans ', 'L’Attaque des Titans'))
  assert.ok(!matchesWord('Hunter', 'Hunter x Hunter'))
  assert.ok(!matchesWord('Sasuke', 'Kirua'))
})
test('Mister White joue sans mot et peut gagner seul parmi deux intrus', () => {
  assert.throws(() => setup(3, { white: true }))
  const { room, g, spy, ready, r, request, votes } = setup(5, { white: true, timed: false })
  const white = g.secret.white!
  assert.ok(white && white !== spy)
  assert.equal(cardFor(g, white), '')
  assert.notEqual(cardFor(g, spy), '')
  ready()
  request()
  votes(Array(5).fill(white))
  assert.equal(r.exposed, white)
  assert.ok(!act(room, g, spy, { type: 'guess', value: g.secret.word }))
  act(room, g, white, { type: 'guess', value: g.secret.word })
  assert.equal(r.winner, 'white')
  assert.equal(r.gains![white], 2)
  assert.equal(r.gains![spy], 0)
})
test('un échec de Mister White laisse la partie continuer contre le second intrus', () => {
  const { room, g, spy, ready, r, request, votes } = setup(4, { white: true, timed: false })
  const white = g.secret.white!
  ready()
  request()
  votes(Array(4).fill(white))
  act(room, g, white, { type: 'guess', value: 'non' })
  assert.equal(r.phase, 'clues')
  assert.equal(r.alive.length, 3)
  request()
  votes(Array(3).fill(spy))
  act(room, g, spy, { type: 'guess', value: 'non' })
  assert.equal(r.winner, 'group')
  assert.equal(r.gains![white], 0)
  assert.equal(r.gains![spy], 0)
})
test('un départ ne bloque ni le tour ni le vote, les voix visant un joueur parti sont retirées', () => {
  const { room, g, r, ready, group, request } = setup(5, { timed: true })
  ready()
  const first = room.players.find((p) => p.id === current(r))!
  first.away = Date.now() + 10000
  skipAbsent(room, g)
  assert.notEqual(current(r), first.id)
  delete first.away
  r.turn = 5
  request()
  act(room, g, group[0], { type: 'vote', value: group[1] })
  const quitter = room.players.find((p) => p.id === group[1])!
  room.players = room.players.filter((p) => p !== quitter)
  assert.ok(withdraw(room, g, quitter))
  assert.equal(r.cast.length, 0)
  assert.ok(!r.alive.includes(quitter.id))
  assert.equal(r.phase, 'vote')
})

test('un vote peut éliminer le dernier joueur connecté sans bloquer la reprise', () => {
  const { room, g, r, group, ready, request } = setup(5, { timed: true })
  ready()
  r.turn = r.alive.length
  request()
  const target = group[0]
  const others = room.players.filter((p) => p.id !== target)
  for (const p of others.slice(0, 3)) {
    assert.ok(act(room, g, p.id, { type: 'vote', value: target }))
  }
  for (const p of others) {
    p.away = 10500
    skipAbsent(room, g, 650)
  }
  assert.ok(act(room, g, target, { type: 'vote', value: '' }))
  skipAbsent(room, g, 750)
  assert.equal(r.phase, 'clues')
  assert.equal(r.out, target)
  assert.equal(r.alive.length, 4)
  const back = room.players.find((p) => p.id !== target && p.id !== current(r))!
  delete back.away
  skipAbsent(room, g, 800)
  assert.equal(current(r), back.id)
})
