export type Book = { categories: { nom: string; paires: [string, string][] }[] }
export type Profile = { name: string; color: number }
export type Player = Profile & { id: string; score: number; away?: number }
export type Settings = {
  near: boolean
  written: boolean
  timed: boolean
  seconds: number
  poll: number
  scoring: boolean
  points: number[]
  categories: string[]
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
    written: true,
    timed: true,
    seconds: 30,
    poll: 45,
    scoring: true,
    points: [2, 1, 4, 2],
    categories: book.categories.map((c) => c.nom),
  }
}
export function validSettings(s: Settings, book: Book) {
  return (
    s &&
    [s.near, s.written, s.timed, s.scoring].every((x) => typeof x === 'boolean') &&
    [15, 30, 45, 60].includes(s.seconds) &&
    [30, 45, 60, 90].includes(s.poll) &&
    Array.isArray(s.points) &&
    s.points.length === 4 &&
    s.points.every((x) => Number.isInteger(x) && x >= 0 && x <= 10) &&
    Array.isArray(s.categories) &&
    s.categories.length > 0 &&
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
export const normalize = (text: string) =>
  text.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/’/g, "'")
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
  winner?: 'group' | 'spy'
  gains?: Record<string, number>
  guess?: string
}
export type Secret = { spy: string; word: string; other: string }
export type Game = { round: Round; secret: Secret; ballots: Record<string, string> }
export type Room = {
  code: string
  players: Player[]
  settings: Settings
  round?: Round
  paused?: number
}
export type View = Room & { me: string; card?: string; reveal?: Secret }
export type Action =
  | { type: 'ready' | 'request' | 'next' | 'start' | 'lobby' | 'leave' }
  | { type: 'clue' | 'guess' | 'vote'; value: string }
  | { type: 'settings'; settings: Settings }
export type Join = { mode: 'create' | 'join'; code: string; password: string; profile: Profile }
export type Ticket = { code: string; token: string }

export function start(room: Room, book: Book, previous?: string): Game {
  const ids = room.players.map((p) => p.id)
  if (ids.length < 3 || ids.length > 8 || !validSettings(room.settings, book))
    throw Error('Paramètres invalides')
  const pick = <T>(a: T[]) => a[Math.floor(Math.random() * a.length)]
  const pairs = book.categories
    .filter((c) => room.settings.categories.includes(c.nom))
    .flatMap((c) => c.paires)
  const fresh = pairs.filter((p) => !previous || !p.includes(previous))
  const pair = pick(fresh.length ? fresh : pairs)
  const n = pick([0, 1])
  const secret = { spy: pick(ids), word: pair[n], other: room.settings.near ? pair[1 - n] : '' }
  const first = pick(ids.map((_, i) => i))
  const round: Round = {
    phase: 'deal',
    alive: ids.slice(first).concat(ids.slice(0, first)),
    ready: [],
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
  game.secret.spy === id ? game.secret.other : game.secret.word
// Only this projection crosses the network. The room never holds session tokens or ballots.
export function project(room: Room, game: Game | undefined, me: string): View {
  return {
    ...room,
    me,
    card: game ? cardFor(game, me) : undefined,
    reveal: game?.round.phase === 'end' ? game.secret : undefined,
  }
}
export const current = (r: Round) => r.alive[r.turn % r.alive.length]
export const canPoll = (r: Round, s: Settings) => !s.timed || r.turn >= r.alive.length
function resume(r: Round, s: Settings, now: number) {
  r.phase = 'clues'
  r.deadline = s.timed ? now + s.seconds * 1000 : 0
}
function finish(room: Room, g: Game, winner: 'spy' | 'group') {
  const r = g.round,
    s = room.settings
  r.phase = 'end'
  r.winner = winner
  r.deadline = 0
  r.gains = {}
  const [base, bonus, escape, guess] = s.points
  for (const p of room.players) {
    let points = 0
    if (s.scoring) {
      if (winner === 'group' && p.id !== g.secret.spy)
        points = base + (room.code && g.ballots[p.id] === g.secret.spy ? bonus : 0)
      if (winner === 'spy' && p.id === g.secret.spy) points = r.exposed ? guess : escape
    }
    p.score += points
    r.gains[p.id] = points
  }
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
    if (r.out === g.secret.spy) {
      r.exposed = r.out
      r.phase = 'guess'
      return
    }
    if (r.alive.length === 2) {
      finish(room, g, 'spy')
      return
    }
  }
  resume(r, room.settings, now)
}
export function act(room: Room, g: Game, id: string, a: Action, now = Date.now()): boolean {
  const r = g.round,
    s = room.settings
  if (room.paused || !a) return false
  if (
    r.phase === 'guess' &&
    id === r.exposed &&
    a.type === 'guess' &&
    typeof a.value === 'string' &&
    a.value.trim() &&
    a.value.length <= 64
  ) {
    r.guess = a.value.trim()
    finish(room, g, normalize(a.value) === normalize(g.secret.word) ? 'spy' : 'group')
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
    if (r.requests.length > r.alive.length / 2) {
      r.phase = 'vote'
      r.deadline = room.code && s.timed ? now + s.poll * 1000 : 0
      g.ballots = {}
      delete r.tally
      delete r.out
    }
    return true
  }
  if (s.timed && current(r) !== id) return false
  if (
    a.type === 'clue' &&
    s.written &&
    typeof a.value === 'string' &&
    /^[\p{L}\p{N}][\p{L}\p{M}\p{N}’'\-]{0,29}$/u.test(a.value)
  ) {
    if (normalize(a.value) === normalize(cardFor(g, id))) return false
    r.clues.push({ id, text: a.value })
    r.clues = r.clues.slice(-100)
  } else if (a.type !== 'next' || !s.timed || s.written) return false
  r.turn++
  resume(r, s, now)
  return true
}
export function tick(room: Room, g: Game, now = Date.now()) {
  const r = g.round
  if (room.paused || !r.deadline || now < r.deadline) return false
  if (r.phase === 'vote') countVotes(room, g, now)
  else {
    r.turn++
    resume(r, room.settings, now)
  }
  return true
}
