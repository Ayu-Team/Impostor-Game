import { masterListError, matchesWord, validPairs, type Book, type Pair } from './words.js'
export { normalize, type Book } from './words.js'
export type Profile = { name: string; color: number }
export type Player = Profile & {
  id: string
  score: number
  away?: number
  waiting?: boolean
  absent?: boolean
}
export type Settings = {
  lastChance: boolean
  master: string
  near: boolean
  white: boolean
  written: boolean
  timed: boolean
  seconds: number
  poll: number
  scoring: boolean
  points: number[]
  categories: string[]
  customPairs: Pair[]
}
export const palette = [
  '#52e3bd',
  '#ff5864',
  '#c69bff',
  '#ffbf44',
  '#60baff',
  '#fa91cd',
  '#a7df59',
  '#ff864e',
]
export function defaults(book: Book): Settings {
  return {
    lastChance: true,
    master: '',
    near: true,
    white: false,
    written: true,
    timed: true,
    seconds: 30,
    poll: 45,
    scoring: true,
    points: [2, 1, 4, 2],
    customPairs: [],
    categories: book.categories.map((c) => c.nom),
  }
}
export function validSettings(s: Settings, book: Book, online = false) {
  return (
    s &&
    typeof s.lastChance === 'boolean' &&
    typeof s.master === 'string' &&
    (!s.white || s.near) &&
    [s.near, s.white, s.written, s.timed, s.scoring].every((x) => typeof x === 'boolean') &&
    [15, 30, 45, 60].includes(s.seconds) &&
    [30, 45, 60, 90].includes(s.poll) &&
    Array.isArray(s.points) &&
    s.points.length === 4 &&
    s.points.every((x) => Number.isInteger(x) && x >= 0 && x <= 10) &&
    Array.isArray(s.categories) &&
    (online
      ? Array.isArray(s.customPairs) && s.customPairs.length === 0
      : validPairs(s.customPairs, book)) &&
    (s.categories.length > 0 || s.customPairs.length > 0) &&
    new Set(s.categories).size === s.categories.length &&
    s.categories.every((x) => book.categories.some((c) => c.nom === x))
  )
}
export function validProfile(p: Profile) {
  return (
    p &&
    typeof p.name === 'string' &&
    p.name.trim() === p.name &&
    /^[\p{L}\p{M}\p{N} _.'’\-]{1,16}$/u.test(p.name) &&
    Number.isInteger(p.color) &&
    !!palette[p.color]
  )
}
export type Round = {
  order: string[]
  lap: number
  passed: string[]
  outIds: string[]
  idleAt: number
  skips: string[]
  paused?: number
  back?: { id: string; until: number }
  notice?: string
  submitted?: number
  reason?: string
  phase: 'choose' | 'summary' | 'deal' | 'clues' | 'vote' | 'guess' | 'end'
  alive: string[]
  ready: string[]
  requests: string[]
  cast: string[]
  clues: { id: string; text: string }[]
  turn: number
  deadline: number
  tally?: Record<string, number>
  out?: string
  exposed?: string
  winner?: 'group' | 'spy' | 'white' | 'both'
  exposedWhite?: boolean
  former: Player[]
  gains?: Record<string, number>
  guess?: string
}
export type Secret = { spy: string; white?: string; word: string; other: string }
export type Game = {
  round: Round
  secret: Secret
  previous?: string
  ballots: Record<string, string>
  queue: string[]
  decisions: Record<string, boolean>
  denied: string[]
  cuts: Record<string, number>
  bonus: boolean
}
export type Room = {
  code: string
  players: Player[]
  settings: Settings
  round?: Round
  capacity: number
}
export type Listing = {
  code: string
  host: string
  count: number
  capacity: number
  locked: boolean
  playing: boolean
}
export type View = Room & {
  waiting?: boolean
  returnState?: 'pending' | 'refused' | 'eligible'
  answered?: boolean
  skipping?: boolean
  customCount: number
  me: string
  card?: string
  reveal?: Secret
}
export type Action =
  | {
      type: 'ready' | 'request' | 'next' | 'start' | 'lobby' | 'leave' | 'back' | 'return' | 'skip'
    }
  | { type: 'approve'; value: boolean }
  | { type: 'choose'; pairs: Pair[] }
  | { type: 'clue' | 'guess' | 'vote'; value: string }
  | { type: 'ban'; value: string }
  | { type: 'settings'; settings: Settings }
export type Join = {
  mode: 'create' | 'join'
  code: string
  password: string
  profile: Profile
  capacity?: number
}
export type Ticket = { code: string; token: string }

export function pool(settings: Settings, book: Book): Pair[] {
  return book.categories
    .filter((c) => settings.categories.includes(c.nom))
    .flatMap((c) => c.paires)
    .concat(settings.customPairs)
}

function drawRoles(ids: string[], white: boolean) {
  const spy = ids[Math.floor(Math.random() * ids.length)],
    others = ids.filter((id) => id !== spy)
  return { spy, white: white ? others[Math.floor(Math.random() * others.length)] : undefined }
}
function drawPair(pairs: Pair[], previous?: string) {
  const fresh = previous
    ? pairs.filter((pair) => !pair.some((word) => matchesWord(previous, word)))
    : pairs
  const list = fresh.length ? fresh : pairs
  return list[Math.floor(Math.random() * list.length)]
}
export function start(room: Room, book: Book, previous?: string): Game {
  const s = room.settings
  const ids = room.players
    .filter((p) => !p.waiting && !p.away && p.id !== s.master)
    .map((p) => p.id)
  if (
    ids.length < (s.white ? 4 : 3) ||
    ids.length > 8 ||
    !validSettings(s, book, !!room.code) ||
    (s.master &&
      (!room.code || !room.players.some((p) => p.id === s.master && !p.away && !p.waiting)))
  )
    throw Error('Paramètres invalides')
  const random = (n: number) => Math.floor(Math.random() * n)
  for (let i = ids.length - 1; i > 0; i--) {
    const j = random(i + 1)
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
  }
  const secret: Secret = {
    ...(s.master ? { spy: '' } : drawRoles(ids, s.white)),
    word: '',
    other: '',
  }
  if (!s.master) {
    const pair = drawPair(pool(s, book), previous),
      i = random(2)
    secret.word = pair[i]
    secret.other = s.near ? pair[1 - i] : ''
  }
  const round: Round = {
    phase: s.master ? 'choose' : 'deal',
    order: ids,
    alive: [...ids],
    ready: [],
    former: [],
    requests: [],
    cast: [],
    clues: [],
    turn: 0,
    deadline: 0,
    lap: 1,
    passed: [],
    outIds: [],
    idleAt: 0,
    skips: [],
  }
  room.round = round
  return {
    round,
    secret,
    previous,
    ballots: {},
    queue: [],
    denied: [],
    decisions: {},
    cuts: {},
    bonus: true,
  }
}
export const cardFor = (game: Pick<Game, 'secret'>, id: string) =>
  game.secret.white === id ? '' : game.secret.spy === id ? game.secret.other : game.secret.word
export function project(room: Room, game: Game | undefined, me: string): View {
  const member = room.players.find((p) => p.id === me)
  const r = game?.round,
    ended = r?.phase === 'end',
    master = room.settings.master === me
  const waiting = !!member?.waiting && !ended
  const participant = !!member && !!r?.order.includes(me)
  const visible = !!r && !waiting && (participant || master || ended)
  const spectator = ended && (!participant || member?.waiting || member?.absent) && !master
  const copy = visible && r ? { ...r, skips: [], guess: ended ? r.guess : undefined } : undefined
  if (copy && spectator) {
    copy.clues = []
    delete copy.tally
    delete copy.submitted
  }
  const eligible = member?.absent && game && waiting
  return {
    code: room.code,
    players: room.players,
    capacity: room.capacity,
    me,
    waiting,
    round: copy,
    returnState: eligible
      ? game.denied.includes(me)
        ? 'refused'
        : game.queue.includes(me) || r?.back?.id === me
          ? 'pending'
          : 'eligible'
      : undefined,
    answered:
      visible && r?.back && r.alive.includes(me) ? Object.hasOwn(game!.decisions, me) : undefined,
    skipping: visible ? r?.skips.includes(me) : undefined,
    customCount: room.code ? 0 : room.settings.customPairs.length,
    settings: {
      ...room.settings,
      customPairs: !room.code && !game ? room.settings.customPairs : [],
    },
    card:
      visible && participant && !ended && r?.phase !== 'choose' && game
        ? cardFor(game, me)
        : undefined,
    reveal: visible && (ended || (master && r?.phase !== 'choose')) ? game?.secret : undefined,
  }
}
export const current = (r: Round) => r.alive[r.turn % r.alive.length]
export const canPoll = (r: Round, s: Settings) => !s.timed || r.lap > 1
export const connected = (room: Room, r: Round) =>
  r.alive.filter((id) => room.players.some((p) => p.id === id && !p.away && !p.waiting))
function resume(r: Round, s: Settings, now: number) {
  r.phase = 'clues'
  r.deadline = s.timed ? now + s.seconds * 1000 : 0
  r.idleAt = s.timed ? 0 : now + 60000
  r.skips = []
  delete r.paused
}
function advance(r: Round, s: Settings, now: number) {
  delete r.notice
  const id = current(r)
  r.passed.push(id)
  r.turn++
  if (r.turn % r.alive.length === 0) {
    r.lap++
    r.passed = []
  }
  resume(r, s, now)
}
function opponent(g: Game, id: string) {
  return id === g.secret.spy || id === g.secret.white
}
function finish(room: Room, g: Game, winner: NonNullable<Round['winner']>) {
  const r = g.round,
    s = room.settings
  r.phase = 'end'
  r.requests = []
  r.cast = []
  r.skips = []
  r.idleAt = 0
  delete r.paused
  delete r.back
  g.queue = []
  r.winner = winner
  r.deadline = 0
  r.gains = {}
  const [base, bonus, escape, guess] = s.points
  for (const p of room.players) {
    if (p.waiting || !r.order.includes(p.id)) continue
    let points = 0
    if (s.scoring) {
      if (winner === 'group' && !opponent(g, p.id))
        points =
          base +
          (g.bonus && room.code && r.out && g.ballots[p.id] === r.out && opponent(g, r.out)
            ? bonus
            : 0)
      if (
        (winner === 'spy' && p.id === g.secret.spy) ||
        (winner === 'white' && p.id === g.secret.white) ||
        (winner === 'both' && opponent(g, p.id))
      )
        points = r.exposed === p.id ? guess : escape
    }
    p.score += points
    r.gains[p.id] = points
  }
}
function resolveSurvivors(room: Room, g: Game) {
  const remaining = g.round.alive.filter((id) => opponent(g, id))
  if (!remaining.length) finish(room, g, 'group')
  else if (g.round.alive.length <= 2)
    finish(
      room,
      g,
      remaining.length === 2 ? 'both' : remaining[0] === g.secret.spy ? 'spy' : 'white',
    )
  else return false
  return true
}

function abort(room: Room, g: Game, reason: string, now: number) {
  const r = g.round
  r.phase = 'end'
  r.reason = reason
  r.deadline = now + 8000
  r.gains = {}
  r.cast = []
  r.requests = []
  r.skips = []
  r.idleAt = 0
  delete r.back
  delete r.paused
  g.queue = []
  room.round = r
}
function beginVote(room: Room, g: Game, now: number) {
  const r = g.round
  delete r.notice
  r.phase = 'vote'
  r.deadline = room.code && room.settings.timed ? now + room.settings.poll * 1000 : 0
  r.idleAt = 0
  delete r.paused
  r.skips = []
  r.requests = []
  r.cast = []
  g.ballots = {}
  delete r.out
  delete r.tally
  delete r.exposedWhite
  delete r.submitted
  delete r.guess
}
function drop(r: Round, id: string) {
  const i = r.alive.indexOf(id)
  if (i < 0) return
  const active = r.turn % r.alive.length
  r.alive = r.alive.filter((x) => x !== id)
  const next = active - Number(i < active)
  if (next === r.alive.length) {
    r.lap++
    r.passed = []
  }
  r.turn = next % Math.max(1, r.alive.length)
}
export function countVotes(room: Room, g: Game, now = Date.now()) {
  const r = g.round
  if (r.phase !== 'vote') return
  const tally: Record<string, number> = { '': 0 }
  for (const id of r.alive) tally[id] = 0
  for (const id of r.alive) tally[g.ballots[id] ?? '']++
  const top = Math.max(...r.alive.map((id) => tally[id]))
  const leaders = r.alive.filter((id) => tally[id] === top)
  r.tally = tally
  r.submitted = r.cast.length
  r.out = leaders.length === 1 && top > tally[''] ? leaders[0] : undefined
  r.cast = []
  r.requests = []
  r.phase = 'summary'
  r.deadline = now + 5500
  if (r.out) {
    r.outIds.push(r.out)
    drop(r, r.out)
  }
  room.round = r
}
function afterVote(room: Room, g: Game, now: number) {
  const r = g.round
  r.deadline = 0
  if (r.out) {
    if (opponent(g, r.out)) {
      r.exposedWhite = r.out === g.secret.white || !room.settings.near
      if (
        (r.exposedWhite || room.settings.lastChance) &&
        room.players.some((p) => p.id === r.out && !p.waiting)
      ) {
        r.exposed = r.out
        r.phase = 'guess'
        return
      }
    }
    if (resolveSurvivors(room, g)) return
  }
  resume(r, room.settings, now)
}
function restore(g: Game, p: Player) {
  const r = g.round
  delete p.waiting
  delete p.absent
  if (!r.order.includes(p.id) || r.outIds.includes(p.id)) return
  const active = current(r)
  const idx = r.order.indexOf(p.id)
  const canPlay = idx > r.order.indexOf(active) && !r.passed.includes(p.id)
  if (!canPlay && !r.passed.includes(p.id)) r.passed.push(p.id)
  r.alive = r.order.filter((id) => id === p.id || r.alive.includes(id))
  r.turn = r.alive.indexOf(active)
  if (r.phase === 'deal') {
    r.turn = 0
    r.passed = []
  } else if (!r.ready.includes(p.id)) r.ready.push(p.id)
}
function processReturn(room: Room, g: Game, now: number) {
  const r = g.round
  if (r.back) {
    // Une coupure du demandeur ne modifie ni les réponses ni l’échéance du scrutin.
    const { id, until } = r.back
    if (now < until) return
    const member = room.players.find((x) => x.id === id)
    const p = member ?? r.former.find((x) => x.id === id)
    if (p) {
      const votes = connected(room, r).map((id) => g.decisions[id])
      const denied = votes.filter((v) => v === false).length > votes.filter(Boolean).length
      if (denied) g.denied.push(p.id)
      else if (member) restore(g, member)
      r.notice = 'Retour de ' + p.name + (denied ? ' refusé.' : ' accepté.')
    }
    delete r.back
    g.decisions = {}
  }
  while (g.queue.length) {
    const id = g.queue.shift()!
    if (room.players.some((p) => p.id === id && p.absent)) {
      r.back = { id, until: now + 10000 }
      break
    }
  }
}
// Une pause conserve le temps restant, y compris si plusieurs demandes se suivent.
export function sync(room: Room, g: Game, now = Date.now()) {
  const r = g.round
  if (r.phase === 'deal' && r.alive.every((id) => r.ready.includes(id)))
    resume(r, room.settings, now)
  if (r.phase !== 'clues' && r.phase !== 'deal') return
  if (r.back || g.queue.length) processReturn(room, g, now)
  if (r.phase !== 'clues') return
  const present = connected(room, r)
  if (r.back || !present.includes(current(r))) {
    if (r.paused === undefined) r.paused = now
    return
  }
  if (r.paused !== undefined) {
    const span = now - r.paused
    if (r.deadline) r.deadline += span
    if (r.idleAt) r.idleAt += span
    delete r.paused
  }
  if (r.requests.length > r.alive.length / 2) beginVote(room, g, now)
  else if (r.skips.filter((id) => present.includes(id)).length > (present.length - 1) / 2)
    advance(r, room.settings, now)
}

function endDeparture(room: Room, g: Game, reason: 'quit' | 'expired' | 'ban', now: number) {
  const r = g.round
  if (reason === 'quit') {
    g.bonus = false
    finish(room, g, 'group')
    r.reason = 'Le dernier intrus a abandonné. Victoire du groupe sans bonus de vote.'
    r.deadline = now + 8000
  } else
    abort(
      room,
      g,
      reason === 'ban'
        ? 'Le dernier intrus a été exclu. Aucun point attribué.'
        : 'Le dernier intrus a perdu la connexion. Aucun point attribué.',
      now,
    )
}
export function withdraw(
  room: Room,
  g: Game,
  p: Player,
  now = Date.now(),
  reason: 'quit' | 'expired' | 'ban' = 'expired',
) {
  const r = g.round
  if (
    (r.order.includes(p.id) || p.id === room.settings.master) &&
    !r.former.some((x) => x.id === p.id) &&
    !room.players.includes(p)
  )
    r.former.push({ ...p, away: undefined })
  g.queue = g.queue.filter((id) => id !== p.id)
  if (r.phase === 'end' || p.waiting) {
    sync(room, g, now)
    return true
  }
  p.waiting = true
  p.absent = true
  if (r.phase === 'choose' && p.id === room.settings.master) return false
  const guessing = r.phase === 'guess' && p.id === r.exposed
  const canGuess =
    r.phase === 'summary' &&
    r.out === p.id &&
    (room.settings.lastChance || p.id === g.secret.white || !room.settings.near)
  if ((guessing || canGuess) && opponent(g, p.id) && !r.alive.some((id) => opponent(g, id))) {
    endDeparture(room, g, reason, now)
    return true
  }
  if (guessing) {
    delete r.exposed
    if (!resolveSurvivors(room, g)) resume(r, room.settings, now)
  } else if (r.alive.includes(p.id)) {
    const wasCurrent = current(r) === p.id
    drop(r, p.id)
    r.requests = r.requests.filter((x) => x !== p.id)
    r.ready = r.ready.filter((x) => x !== p.id)
    r.skips = r.skips.filter((x) => x !== p.id)
    if (r.phase === 'choose') return r.alive.length >= (room.settings.white ? 4 : 3)
    const intruder = opponent(g, p.id)
    if (intruder && !r.alive.some((id) => opponent(g, id))) {
      endDeparture(room, g, reason, now)
      return true
    }
    if (r.alive.length < 3) {
      abort(
        room,
        g,
        'Il reste moins de trois joueurs après le départ de ' + p.name + '. Aucun point attribué.',
        now,
      )
      return true
    }
    if (r.phase === 'vote') {
      delete g.ballots[p.id]
      for (const id of r.alive) if (g.ballots[id] === p.id) g.ballots[id] = ''
      r.cast = r.cast.filter((x) => x !== p.id)
      if (r.cast.length === r.alive.length) countVotes(room, g, now)
    } else if (wasCurrent && r.phase === 'clues') resume(r, room.settings, now)
  }
  sync(room, g, now)
  return true
}
function perform(room: Room, g: Game, id: string, a: Action, now: number) {
  const r = g.round,
    s = room.settings,
    p = room.players.find((x) => x.id === id)
  if (!a || !p || p.away || r.phase === 'end') return false
  if (a.type === 'return') {
    if (!p.absent || g.denied.includes(id) || g.queue.includes(id) || r.back?.id === id)
      return false
    if (id === s.master || r.outIds.includes(id)) restore(g, p)
    else g.queue.push(id)
    return true
  }
  if (p.waiting) return false
  if (
    a.type === 'approve' &&
    r.back &&
    r.alive.includes(id) &&
    typeof a.value === 'boolean' &&
    !Object.hasOwn(g.decisions, id)
  ) {
    g.decisions[id] = a.value
    return true
  }
  if (r.back) return false
  if (r.phase === 'choose' && id === s.master && a.type === 'choose') {
    if (masterListError(a.pairs, s.near)) return false
    const [word, other] = drawPair(a.pairs, g.previous)
    g.secret = { ...drawRoles(r.alive, s.white), word, other }
    r.phase = 'deal'
    return true
  }
  if (
    r.phase === 'guess' &&
    id === r.exposed &&
    a.type === 'guess' &&
    typeof a.value === 'string' &&
    a.value.trim() &&
    a.value.length <= 64
  ) {
    r.guess = a.value.trim()
    if (matchesWord(a.value, g.secret.word))
      finish(room, g, id === g.secret.white ? 'white' : 'spy')
    else {
      delete r.exposed
      if (!resolveSurvivors(room, g)) resume(r, s, now)
    }
    return true
  }
  if (!r.alive.includes(id)) return false
  if (r.phase === 'deal' && a.type === 'ready' && !r.ready.includes(id)) {
    r.ready.push(id)
    return true
  }
  if (
    r.phase === 'vote' &&
    a.type === 'vote' &&
    !r.cast.includes(id) &&
    (a.value === '' || r.alive.includes(a.value))
  ) {
    g.ballots[id] = a.value
    r.cast.push(id)
    if (r.cast.length === r.alive.length) countVotes(room, g, now)
    return true
  }
  if (r.phase !== 'clues') return false
  if (a.type === 'request' && canPoll(r, s)) {
    r.requests = r.requests.includes(id) ? r.requests.filter((x) => x !== id) : [...r.requests, id]
    if (r.requests.length > r.alive.length / 2) beginVote(room, g, now)
    return true
  }
  if (r.paused !== undefined) return false
  if (
    a.type === 'skip' &&
    id !== current(r) &&
    r.idleAt &&
    now >= r.idleAt &&
    !r.skips.includes(id)
  ) {
    r.skips.push(id)
    return true
  }
  if (current(r) !== id) return false
  if (
    a.type === 'clue' &&
    s.written &&
    typeof a.value === 'string' &&
    /^[\p{L}\p{N}][\p{L}\p{M}\p{N}’'\-]{0,29}$/u.test(a.value)
  ) {
    if (matchesWord(a.value, cardFor(g, id))) return false
    r.clues.push({ id, text: a.value })
    r.clues = r.clues.slice(-100)
  } else if (a.type !== 'next' || s.written) return false
  advance(r, s, now)
  return true
}
export function act(room: Room, g: Game, id: string, a: Action, now = Date.now()) {
  const result = perform(room, g, id, a, now)
  if (result) sync(room, g, now)
  return result
}
export function tick(room: Room, g: Game, now = Date.now()) {
  const r = g.round
  if (r.back && now >= r.back.until) {
    sync(room, g, now)
    return true
  }
  if (r.paused !== undefined || !r.deadline || now < r.deadline || r.phase === 'end') return false
  if (r.phase === 'vote') countVotes(room, g, now)
  else if (r.phase === 'summary') afterVote(room, g, now)
  else advance(r, room.settings, now)
  sync(room, g, now)
  return true
}
