import { matchesWord, validPairs, type Book, type Pair } from './words.js'
export { normalize, type Book } from './words.js'
export type Profile = { name: string; color: number }
export type Player = Profile & { id: string; score: number; away?: number; waiting?: boolean }
export type Settings = {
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
export function validSettings(s: Settings, book: Book) {
  return (
    s &&
    (!s.white || s.near) &&
    [s.near, s.white, s.written, s.timed, s.scoring].every((x) => typeof x === 'boolean') &&
    [15, 30, 45, 60].includes(s.seconds) &&
    [30, 45, 60, 90].includes(s.poll) &&
    Array.isArray(s.points) &&
    s.points.length === 4 &&
    s.points.every((x) => Number.isInteger(x) && x >= 0 && x <= 10) &&
    Array.isArray(s.categories) &&
    validPairs(s.customPairs, book) &&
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
  phase: 'deal' | 'clues' | 'vote' | 'guess' | 'end'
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
export type Game = { round: Round; secret: Secret; ballots: Record<string, string> }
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
  customCount: number
  me: string
  card?: string
  reveal?: Secret
}
export type Action =
  | { type: 'ready' | 'request' | 'next' | 'start' | 'lobby' | 'leave' }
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

export function start(room: Room, book: Book, previous?: string): Game {
  const ids = room.players.filter((p) => !p.waiting).map((p) => p.id)
  if (
    ids.length < (room.settings.white ? 4 : 3) ||
    ids.length > 8 ||
    !validSettings(room.settings, book)
  )
    throw Error('Paramètres invalides')
  const pick = <T>(a: T[]) => a[Math.floor(Math.random() * a.length)]
  const pairs = pool(room.settings, book)
  const fresh = pairs.filter((p) => !previous || !p.some((word) => matchesWord(previous, word)))
  const pair = pick(fresh.length ? fresh : pairs)
  const n = pick([0, 1])
  const spy = pick(ids)
  const secret: Secret = {
    spy,
    white: room.settings.white ? pick(ids.filter((id) => id !== spy)) : undefined,
    word: pair[n],
    other: room.settings.near ? pair[1 - n] : '',
  }
  const first = pick(ids.map((_, i) => i))
  const round: Round = {
    phase: 'deal',
    alive: ids.slice(first).concat(ids.slice(0, first)),
    ready: [],
    former: [],
    requests: [],
    cast: [],
    clues: [],
    turn: 0,
    deadline: 0,
  }
  room.round = round
  return { round, secret, ballots: {} }
}
export const cardFor = (game: Game, id: string) =>
  game.secret.white === id ? '' : game.secret.spy === id ? game.secret.other : game.secret.word
// Only this projection crosses the network. The room never holds session tokens or ballots.
export function project(room: Room, game: Game | undefined, me: string): View {
  const waiting = !!room.players.find((p) => p.id === me)?.waiting
  return {
    ...room,
    waiting,
    round: waiting ? undefined : room.round,
    customCount: room.settings.customPairs.length,
    settings: {
      ...room.settings,
      customPairs: !game && me === room.players[0]?.id ? room.settings.customPairs : [],
    },
    me,
    card: game && !waiting && game.round.phase !== 'end' ? cardFor(game, me) : undefined,
    reveal: game?.round.phase === 'end' ? game.secret : undefined,
  }
}
export const current = (r: Round) => r.alive[r.turn % r.alive.length]
export const canPoll = (r: Round, s: Settings) => !s.timed || r.turn >= r.alive.length
function resume(r: Round, s: Settings, now: number) {
  r.phase = 'clues'
  r.deadline = s.timed ? now + s.seconds * 1000 : 0
}
function opponent(g: Game, id: string) {
  return id === g.secret.spy || id === g.secret.white
}
function finish(room: Room, g: Game, winner: NonNullable<Round['winner']>) {
  const r = g.round,
    s = room.settings
  r.phase = 'end'
  r.winner = winner
  r.deadline = 0
  r.gains = {}
  const [base, bonus, escape, guess] = s.points
  for (const p of room.players) {
    if (p.waiting) continue
    let points = 0
    if (s.scoring) {
      if (winner === 'group' && !opponent(g, p.id))
        points =
          base + (room.code && r.out && g.ballots[p.id] === r.out && opponent(g, r.out) ? bonus : 0)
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

function beginVote(room: Room, g: Game, now: number) {
  const r = g.round
  r.phase = 'vote'
  r.deadline = room.code && room.settings.timed ? now + room.settings.poll * 1000 : 0
  g.ballots = {}
  delete r.tally
  delete r.out
  delete r.exposedWhite
  delete r.guess
}

// Retire définitivement un siège après le délai, sans redistribuer les cartes.
export function withdraw(room: Room, g: Game, p: Player, now = Date.now()): boolean {
  const r = g.round
  if (p.waiting) return true
  r.former.push(p)
  if (r.phase === 'end') return true
  const guessing = r.phase === 'guess' && r.exposed === p.id
  if (!guessing && !r.alive.includes(p.id)) return true
  const position = r.alive.indexOf(p.id)
  const wasCurrent = current(r) === p.id
  const wasDone = canPoll(r, room.settings)
  const previousSize = r.alive.length
  r.alive = r.alive.filter((id) => id !== p.id)
  if (r.alive.length < 3 && r.phase !== 'guess') return false
  if (guessing) {
    delete r.exposed
    if (!resolveSurvivors(room, g)) resume(r, room.settings, now)
    return true
  }
  const i = r.turn % previousSize
  r.turn = (wasDone && room.settings.timed ? r.alive.length : 0) + i - (position < i ? 1 : 0)
  r.ready = r.ready.filter((id) => id !== p.id)
  r.requests = r.requests.filter((id) => id !== p.id)
  if (r.phase === 'guess') return r.alive.length >= 1
  if (!r.alive.some((id) => opponent(g, id))) return false
  if (r.phase === 'deal' && r.ready.length === r.alive.length) resume(r, room.settings, now)
  if (r.phase === 'vote') {
    delete g.ballots[p.id]
    for (const id of r.alive) if (g.ballots[id] === p.id) delete g.ballots[id]
    r.cast = Object.keys(g.ballots)
    if (r.cast.length === r.alive.length) countVotes(room, g, now)
  } else if (r.phase === 'clues') {
    if (wasCurrent) resume(r, room.settings, now)
    if (r.requests.length > r.alive.length / 2) beginVote(room, g, now)
  }
  return true
}

export function countVotes(room: Room, g: Game, now = Date.now()) {
  const r = g.round
  if (r.phase !== 'vote') return
  const tally: Record<string, number> = { '': 0 }
  for (const id of r.alive) tally[id] = 0
  for (const id of r.alive) tally[g.ballots[id] ?? '']++
  const top = Math.max(...Object.values(tally))
  const leaders = r.alive.filter((id) => tally[id] === top)
  r.tally = tally
  r.out = leaders.length === 1 && top > tally[''] ? leaders[0] : undefined
  r.requests = []
  r.cast = []
  r.deadline = 0
  if (r.out) {
    const next = current(r)
    const index = r.alive.indexOf(next)
    r.alive = r.alive.filter((id) => id !== r.out)
    r.turn = r.alive.length + (next === r.out ? index % r.alive.length : r.alive.indexOf(next))
    if (opponent(g, r.out)) {
      r.exposedWhite = r.out === g.secret.white || !room.settings.near
      r.exposed = r.out
      r.phase = 'guess'
      return
    }
    if (resolveSurvivors(room, g)) return
  }
  resume(r, room.settings, now)
}
export function act(room: Room, g: Game, id: string, a: Action, now = Date.now()): boolean {
  const r = g.round,
    s = room.settings
  if (!a) return false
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
    if (r.ready.length === r.alive.length) resume(r, s, now)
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
  if (s.timed && current(r) !== id) return false
  if (
    a.type === 'clue' &&
    s.written &&
    typeof a.value === 'string' &&
    /^[\p{L}\p{N}][\p{L}\p{M}\p{N}’'\-]{0,29}$/u.test(a.value)
  ) {
    if (matchesWord(a.value, cardFor(g, id))) return false
    r.clues.push({ id, text: a.value })
    r.clues = r.clues.slice(-100)
  } else if (a.type !== 'next' || !s.timed || s.written) return false
  r.turn++
  resume(r, s, now)
  return true
}
export function skipAbsent(room: Room, g: Game, now = Date.now()) {
  const r = g.round
  const present = r.alive.filter((id) => !room.players.some((p) => p.id === id && p.away))
  if (!present.length || present.length === r.alive.length) return
  if (r.phase === 'deal' && present.every((id) => r.ready.includes(id)))
    resume(r, room.settings, now)
  if (r.phase === 'vote' && present.every((id) => r.cast.includes(id))) countVotes(room, g, now)
  if (r.phase !== 'clues' || !room.settings.timed) return
  // Le vote peut avoir éliminé le dernier joueur connecté. Chercher sur un seul tour.
  const next = r.alive.findIndex((_, i) => present.includes(r.alive[(r.turn + i) % r.alive.length]))
  if (next > 0) {
    r.turn += next
    resume(r, room.settings, now)
  }
}

export function tick(room: Room, g: Game, now = Date.now()) {
  const r = g.round
  if (!r.deadline || now < r.deadline) return false
  if (r.phase === 'vote') countVotes(room, g, now)
  else {
    r.turn++
    resume(r, room.settings, now)
  }
  return true
}
