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
  sync,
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
  const votes = (targets: string[]) => {
    r.alive.forEach((id, i) => assert.ok(act(room, g, id, { type: 'vote', value: targets[i] })))
    assert.equal(r.phase, 'summary')
    tick(room, g, r.deadline)
  }
  return { room, g, r, ids, spy, group, ready, request, votes }
}
test('25 thèmes de 25 paires minimum, sans doublons inversés et paramètres bornés', () => {
  const pairs = book.categories.flatMap((c) => c.paires)
  assert.ok(new Set(book.categories.map((c) => c.nom)).size >= 25)
  assert.ok(book.categories.every((c) => c.paires.length >= 25))
  assert.ok(pairs.length >= 679)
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
  assert.equal(r.submitted, 0)
  assert.ok(tick(room, g, r.deadline))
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
  assert.ok(tick(room, g, r.deadline))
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

test('en local les paires ajoutées rejoignent les catégories choisies sans croiser les mots', () => {
  const customPairs: Pair[] = [
    ['Lune', 'Soleil'],
    ['Mars', 'Vénus'],
  ]
  const settings = { ...defaults(book), categories: ['Lieux'], customPairs }
  assert.deepEqual(pool(settings, book), [...book.categories[0].paires, ...customPairs])
  const { room } = setup(3, { categories: [], customPairs }, '')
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
test('une coupure suspend le tour et conserve le vote du joueur', () => {
  const { room, g, r, ready, request } = setup(5, { timed: true })
  ready()
  const first = room.players.find((p) => p.id === current(r))!
  first.away = 10150
  sync(room, g, 150)
  assert.equal(current(r), first.id)
  assert.equal(r.paused, 150)
  delete first.away
  sync(room, g, 450)
  assert.equal(r.deadline, 30400)
  r.lap = 2
  request()
  act(room, g, first.id, { type: 'vote', value: '' })
  first.away = 12500
  sync(room, g, 2500)
  assert.ok(r.cast.includes(first.id))
  assert.equal(r.phase, 'vote')
  assert.equal(r.deadline, 45500)
})
test('un départ de cible ne retire pas les coches de ses votants', () => {
  const { room, g, r, ready, request, group } = setup(5)
  ready()
  request()
  const quitter = room.players.find((p) => p.id === group[1])!
  act(room, g, group[0], { type: 'vote', value: quitter.id })
  assert.ok(withdraw(room, g, quitter))
  assert.deepEqual(r.cast, [group[0]])
  assert.equal(g.ballots[group[0]], '')
  assert.ok(!act(room, g, group[2], { type: 'vote', value: quitter.id }))
})
test('un vote sans survivant connecté reste borné', () => {
  const { room, g, r, ready, request, group, ids } = setup(5)
  ready()
  request()
  for (const id of ids) act(room, g, id, { type: 'vote', value: group[0] })
  for (const p of room.players) if (p.id !== group[0]) p.away = r.deadline + 10000
  tick(room, g, r.deadline)
  assert.equal(r.phase, 'clues')
  assert.ok(r.paused)
})

for (const n of [3, 8])
  for (const written of [true, false])
    for (const timed of [true, false]) {
      test(
        n + ' joueurs, ' + (written ? 'écrit' : 'vocal') + ' ' + (timed ? 'chrono' : 'libre'),
        () => {
          const { room, g, r, ready, request, votes, spy } = setup(n, { written, timed })
          ready()
          const order = [...r.order]
          for (const id of order) {
            assert.equal(current(r), id)
            const a = written
              ? { type: 'clue' as const, value: 'indice' }
              : { type: 'next' as const }
            assert.ok(!act(room, g, r.alive[(r.turn + 1) % n], a))
            assert.ok(act(room, g, id, a))
          }
          assert.equal(r.lap, 2)
          assert.equal(current(r), order[0])
          request()
          votes(Array(n).fill(spy))
          assert.equal(r.phase, 'guess')
          act(room, g, spy, { type: 'guess', value: 'perdu' })
          assert.equal(r.winner, 'group')
          assert.deepEqual(r.order, order)
        },
      )
    }
test('inactivité de l’hôte et des invités, majorité stricte, annulation et refus des demandes anticipées', () => {
  for (const id of ['0', '1']) {
    const { room, g, r, ready } = setup(5, { timed: false })
    r.alive.sort((a, b) => (a === id ? -1 : b === id ? 1 : 0))
    r.order = [...r.alive]
    ready()
    const [a, b, c, d] = r.order
    const skip = { type: 'skip' } as const
    assert.ok(!act(room, g, b, skip, 60099))
    for (const who of [b, c]) assert.ok(act(room, g, who, skip, 60100))
    assert.equal(current(r), a)
    assert.ok(act(room, g, a, { type: 'clue', value: 'test' }, 60101))
    assert.deepEqual(r.skips, [])
    for (const who of [a, c, d]) assert.ok(act(room, g, who, skip, 120105))
    assert.equal(current(r), c)
  }
})
test('dernière chance désactivée en ligne et en local, bilan visible cinq secondes', () => {
  for (const code of ['ABCDE', '']) {
    const { room, g, r, ready, request, spy, ids } = setup(
      3,
      { timed: false, lastChance: false },
      code,
    )
    ready()
    request()
    ids.forEach((id) => act(room, g, id, { type: 'vote', value: spy }, 2000))
    assert.equal(r.phase, 'summary')
    assert.equal(tick(room, g, 6999), false)
    assert.ok(tick(room, g, 7500))
    assert.equal(r.winner, 'group')
    assert.equal(r.exposed, undefined)
  }
})
test('le serveur tire uniquement dans la liste du MJ, en préservant les deux colonnes', (t) => {
  let draw = 0
  t.mock.method(Math, 'random', () => draw)
  for (const near of [true, false]) {
    const { room } = setup(4, { master: '1', near })
    const pairs: Pair[] = [
      ['Aube secrète', near ? 'Crépuscule secret' : ''],
      ['Île cachée', near ? 'Archipel caché' : ''],
    ]
    for (const index of [0, 1]) {
      draw = index === 0 ? 0 : 0.999
      const g = start(room, book)
      assert.equal(g.round.phase, 'choose')
      assert.ok(act(room, g, '1', { type: 'choose', pairs }))
      assert.deepEqual([g.secret.word, g.secret.other], pairs[index])
      assert.equal(g.round.alive.length, 3)
      assert.ok(g.round.alive.includes(g.secret.spy))
      for (const id of g.round.alive) {
        assert.equal(project(room, g, id).card, pairs[index][Number(id === g.secret.spy)])
      }
      const next = start(room, book, g.secret.word)
      assert.ok(act(room, next, '1', { type: 'choose', pairs }))
      assert.deepEqual([next.secret.word, next.secret.other], pairs[1 - index])
    }
  }
})
test('une liste MJ vide, incorrecte, trop longue ou contenant un doublon ne distribue rien', () => {
  for (const near of [true, false]) {
    const { room, g, r } = setup(4, { master: '2', near })
    const other = near ? 'Saturne' : ''
    const pairs: Pair[] = Array.from({ length: 50 }, (_, i) => ['A' + i, near ? 'B' + i : ''])
    const invalid: unknown[] = [
      null,
      undefined,
      'Jupiter',
      [],
      [null],
      [['Jupiter']],
      [[2, other]],
      [['X', other]],
      [['J'.repeat(31), other]],
      [['  Jupiter', other]],
      [['Jup\niter', other]],
      [
        ['Jupiter', other],
        ['JUPITER', other],
      ],
      [
        ['Jupiter', other],
        ['', other],
      ],
      [...pairs, ['Dernier', other]],
    ]
    if (near)
      invalid.push(
        [['Jupiter', '']],
        [['Jupiter', 'X']],
        [['Jupiter', 'S'.repeat(31)]],
        [['Jupiter', 'jupiter']],
        [
          ['Jupiter', 'Saturne'],
          ['SATURNE', 'JUPITER'],
        ],
      )
    else invalid.push([['Jupiter', 'Saturne']])
    for (const list of invalid) {
      assert.equal(act(room, g, '2', { type: 'choose', pairs: list as Pair[] }), false)
      assert.equal(r.phase, 'choose')
      for (const p of room.players) {
        const view = project(room, g, p.id)
        assert.equal(view.card, undefined)
        assert.equal(view.reveal, undefined)
      }
    }
    pairs[0] = ['J'.repeat(30), near ? 'S'.repeat(30) : '']
    assert.equal(act(room, g, '2', { type: 'choose', pairs }), true)
  }
})
test('MJ seul habilité, vue privée, aucun rôle actif ni point, départ après le choix', () => {
  for (const near of [true, false]) {
    const { room, g, r } = setup(4, { master: '0', near, timed: false })
    const pairs: Pair[] = [['Jupiter', near ? 'Saturne' : '']]
    assert.ok(!act(room, g, '1', { type: 'choose', pairs }))
    assert.ok(act(room, g, '0', { type: 'choose', pairs }))
    assert.equal(g.secret.word, 'Jupiter')
    const spy = g.secret.spy
    assert.ok(r.order.includes(spy))
    assert.equal(project(room, g, '0').card, undefined)
    assert.equal(project(room, g, '0').reveal?.spy, spy)
    assert.equal(project(room, g, '1').reveal, undefined)
    assert.equal(g.secret.other, near ? 'Saturne' : '')
    assert.ok(!r.order.includes('0'))
    assert.ok(!act(room, g, '0', { type: 'ready' }))
    for (const id of r.order) act(room, g, id, { type: 'ready' })
    assert.ok(!act(room, g, '0', { type: 'request' }))
    assert.ok(!act(room, g, '0', { type: 'clue', value: 'cosmos' }))
    assert.ok(withdraw(room, g, room.players[0]))
    assert.equal(r.phase, 'clues')
    assert.ok(act(room, g, '0', { type: 'return' }))
    assert.ok(!r.back)
    for (const id of r.order.slice(0, 2)) act(room, g, id, { type: 'request' })
    assert.equal(r.phase, 'vote')
    assert.ok(!act(room, g, '0', { type: 'vote', value: spy }))
    for (const id of r.order) act(room, g, id, { type: 'vote', value: spy })
    tick(room, g, r.deadline)
    act(room, g, spy, { type: 'guess', value: 'raté' })
    assert.equal(r.winner, 'group')
    assert.equal(r.gains?.['0'], undefined)
  }
  assert.throws(() => setup(3, { master: '0' }))
  assert.throws(() => setup(4, { master: '0', white: true }))
  assert.throws(() => setup(4, { master: '0' }, ''))
})
test('vote de retour anonyme, refus définitif, égalité et silence, reprise du chrono', () => {
  for (const responses of [[false], [false, true], [], [true]]) {
    const { room, g, r, ready, group } = setup(5, { timed: true })
    ready()
    const p = room.players.find((x) => group.includes(x.id) && x.id !== current(r))!
    const card = cardFor(g, p.id)
    const order = [...r.order]
    assert.ok(withdraw(room, g, p, 1000, 'quit'))
    assert.equal(project(room, g, p.id).round, undefined)
    assert.ok(act(room, g, p.id, { type: 'return' }, 2000))
    assert.ok(!act(room, g, current(r), { type: 'clue', value: 'test' }, 2500))
    responses.forEach((value, i) =>
      assert.ok(act(room, g, r.alive[i], { type: 'approve', value }, 3000)),
    )
    assert.ok(!('decisions' in project(room, g, current(r))))
    assert.ok(!tick(room, g, 11999))
    assert.ok(tick(room, g, 12000))
    assert.equal(r.deadline, 40100)
    assert.deepEqual(r.order, order)
    if (responses.length === 1 && !responses[0]) {
      assert.ok(!act(room, g, p.id, { type: 'return' }))
      assert.equal(project(room, g, p.id).returnState, 'refused')
    } else {
      assert.equal(project(room, g, p.id).card, card)
      assert.ok(r.alive.includes(p.id))
    }
  }
})
test('la coupure du demandeur ne révèle ni ne réinitialise le vote de retour', () => {
  for (const decision of [true, false]) {
    const { room, g, r, ready, group } = setup(5, { timed: true })
    ready()
    const p = room.players.find((x) => group.includes(x.id) && x.id !== current(r))!
    const originalCard = cardFor(g, p.id)
    withdraw(room, g, p, 1000, 'quit')
    assert.ok(act(room, g, p.id, { type: 'return' }, 1200))
    for (const id of r.alive) {
      assert.ok(act(room, g, id, { type: 'approve', value: decision }, 1300))
    }
    p.away = 20000
    sync(room, g, 10000)
    assert.equal(r.back?.until, 11200)
    delete p.away
    sync(room, g, 10100)
    assert.equal(project(room, g, p.id).answered, undefined)
    assert.equal(project(room, g, p.id).round, undefined)
    assert.equal(project(room, g, current(r)).answered, true)
    assert.ok(!act(room, g, p.id, { type: 'return' }, 10200))
    assert.ok(tick(room, g, 11200))
    assert.equal(r.deadline, 40100)
    assert.equal(r.alive.includes(p.id), decision)
    if (decision) assert.equal(project(room, g, p.id).card, originalCard)
    else {
      assert.equal(project(room, g, p.id).returnState, 'refused')
      assert.ok(!act(room, g, p.id, { type: 'return' }, 12000))
    }
  }
})
test('un refus reste acquis si le demandeur sort du salon pendant le scrutin', () => {
  const { room, g, r, ready, group } = setup(5)
  ready()
  const p = room.players.find((x) => x.id === group[0])!
  withdraw(room, g, p, 1000, 'quit')
  act(room, g, p.id, { type: 'return' }, 1200)
  act(room, g, current(r), { type: 'approve', value: false }, 1300)
  room.players = room.players.filter((x) => x !== p)
  withdraw(room, g, p, 1700, 'quit')
  assert.ok(tick(room, g, 11200))
  assert.ok(g.denied.includes(p.id))
  assert.ok(!r.alive.includes(p.id))
})
test('demandes en série pendant le vote et le bilan', () => {
  const { room, g, r, ready, group, request } = setup(6)
  ready()
  request()
  const [a, b] = group.slice(0, 2)
  for (const id of [a, b])
    withdraw(
      room,
      g,
      room.players.find((p) => p.id === id)!,
      1000,
      'quit',
    )
  act(room, g, a, { type: 'return' }, 1050)
  r.alive.forEach((id) => act(room, g, id, { type: 'vote', value: '' }, 1100))
  act(room, g, b, { type: 'return' }, 1200)
  assert.equal(r.phase, 'summary')
  tick(room, g, r.deadline)
  assert.equal(r.back?.id, a)
  tick(room, g, r.back!.until)
  assert.equal(r.back?.id, b)
  tick(room, g, r.back!.until)
  assert.equal(r.alive.length, 6)
})
test('abandon, perte de connexion, effectif insuffisant et départ pendant la dernière chance', () => {
  for (const reason of ['quit', 'expired'] as const) {
    const { room, g, r, ready, spy } = setup(4)
    ready()
    withdraw(
      room,
      g,
      room.players.find((p) => p.id === spy)!,
      2000,
      reason,
    )
    assert.equal(r.phase, 'end')
    assert.ok(r.reason)
    assert.equal(
      room.players.reduce((n, p) => n + p.score, 0),
      reason === 'quit' ? 6 : 0,
    )
  }
  for (const guess of [true, false]) {
    const { room, g, r, ready, spy, group, request, votes } = setup(3)
    ready()
    if (guess) {
      request()
      votes([spy, spy, spy])
    }
    withdraw(
      room,
      g,
      room.players.find((p) => p.id === group[0])!,
      2000,
      'quit',
    )
    assert.equal(r.phase, 'end')
    assert.deepEqual(r.gains, {})
  }
})
