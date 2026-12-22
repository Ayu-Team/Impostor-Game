import { randomBytes, randomInt, randomUUID } from 'node:crypto'
import { Server, type Socket } from 'socket.io'
import type { Server as Http } from 'node:http'
import {
  act,
  defaults,
  normalize,
  project,
  start,
  tick,
  validProfile,
  validSettings,
  type Book,
  type Room,
  type Game,
  type Join,
  type Ticket,
  type Action,
} from '../shared/game.js'

type Session = {
  room: Room
  password: string
  game?: Game
  lastWord?: string
  members: Map<string, { token: string; socket?: Socket }>
}
export function attach(http: Http, book: Book, grace = 30000) {
  const io = new Server(http, {
    maxHttpBufferSize: 8192,
    pingInterval: 5000,
    pingTimeout: 6000,
    serveClient: false,
  })
  const rooms = new Map<string, Session>()
  function newCode() {
    const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
    let code = ''
    do {
      code = Array.from({ length: 5 }, () => abc[randomInt(abc.length)]).join('')
    } while (rooms.has(code))
    return code
  }
  function broadcast(s: Session, notice?: string) {
    const { room, game } = s
    if (room.paused && !room.players.some((p) => p.away)) {
      if (game?.round.deadline) game.round.deadline += Date.now() - room.paused
      delete room.paused
    }
    for (const [id, m] of s.members) {
      m.socket?.emit('view', project(room, game, id), Date.now())
      if (notice) m.socket?.emit('notice', notice)
    }
  }
  function remove(s: Session, id: string) {
    const { room } = s
    const name = room.players.find((p) => p.id === id)?.name
    s.members.delete(id)
    room.players = room.players.filter((p) => p.id !== id)
    if (!room.players.length) {
      rooms.delete(room.code)
      return
    }
    const aborted = s.game && s.game.round.phase !== 'end'
    if (s.game) {
      delete s.game
      delete room.round
    }
    broadcast(s, name + ' a quitté le salon.' + (aborted ? ' Manche annulée.' : ''))
  }
  const clock = setInterval(() => {
    for (const s of rooms.values()) {
      for (const p of s.room.players) if (p.away && p.away <= Date.now()) remove(s, p.id)
      if (s.game && tick(s.room, s.game)) broadcast(s)
    }
  }, 200)
  http.on('close', () => clearInterval(clock))
  io.on('connection', (socket) => {
    let session: Session | undefined
    let id = ''
    let since = 0,
      events = 0
    socket.use((_, next) => {
      if (Date.now() - since > 1000) {
        since = Date.now()
        events = 0
      }
      if (++events > 24) return socket.disconnect(true)
      next()
    })
    function fail(message: string) {
      socket.emit('notice', message)
    }
    function enter(s: Session, player: string) {
      session = s
      id = player
      const member = s.members.get(id)!
      member.socket = socket
      const ticket: Ticket = { code: s.room.code, token: member.token }
      socket.emit('ticket', ticket)
      broadcast(s)
    }
    socket.on('resume', (ticket: Ticket) => {
      if (session) return
      const s = rooms.get(ticket?.code)
      const found = s?.room.players.find((p) => s.members.get(p.id)?.token === ticket?.token)
      if (!s || !found || !found.away || found.away <= Date.now()) return socket.emit('expired')
      delete found.away
      enter(s, found.id)
    })
    socket.on('enter', (req: Join) => {
      if (session) return
      if (!validProfile(req?.profile))
        return fail('Pseudo invalide. Utilise 1 à 16 lettres ou chiffres.')
      if (typeof req.password !== 'string' || req.password.length > 48)
        return fail('Mot de passe invalide.')
      let s: Session | undefined
      if (req.mode === 'create') {
        const code = newCode()
        s = {
          room: { code, players: [], settings: defaults(book) },
          password: req.password,
          members: new Map(),
        }
        rooms.set(code, s)
      } else if (req.mode === 'join') s = rooms.get(req.code)
      if (!s) return fail('Salon introuvable. Vérifie le code.')
      if (s.password !== req.password) return fail('Mot de passe incorrect.')
      if (s.game) return fail('Partie en cours. Attends le retour au salon.')
      const list = s.room.players
      if (list.length >= 8) return fail('Ce salon est complet.')
      const { name, color } = req.profile
      if (list.some((p) => normalize(p.name) === normalize(name)))
        return fail('Ce pseudo est déjà pris.')
      const player = randomUUID()
      list.push({ name, color, id: player, score: 0 })
      s.members.set(player, { token: randomBytes(32).toString('hex') })
      enter(s, player)
    })
    socket.on('act', (a: Action) => {
      if (!session || !a) return
      const s = session,
        { room, game } = s
      if (a.type === 'leave') {
        session = undefined
        remove(s, id)
        return
      }
      if (room.paused) return fail('Un joueur se reconnecte.')
      const host = room.players[0].id === id
      if (host && a.type === 'settings' && !game && validSettings(a.settings, book)) {
        const { near, written, timed, seconds, poll, scoring, points, categories } = a.settings
        room.settings = { near, written, timed, seconds, poll, scoring, points, categories }
      } else if (
        host &&
        a.type === 'start' &&
        (!game || game.round.phase === 'end') &&
        room.players.length >= 3
      ) {
        s.game = start(room, book, s.lastWord)
        s.lastWord = s.game.secret.word
      } else if (host && a.type === 'lobby' && game?.round.phase === 'end') {
        delete s.game
        delete room.round
      } else if (game) {
        if (tick(room, game)) return broadcast(s)
        if (!act(room, game, id, a))
          return fail(
            a.type === 'clue'
              ? 'Donne un seul mot, différent de ta carte.'
              : 'Action impossible pour le moment.',
          )
      } else return fail('Action impossible pour le moment.')
      broadcast(s)
    })
    socket.on('disconnect', () => {
      if (!session) return
      const s = session,
        p = s.room.players.find((p) => p.id === id)!
      delete s.members.get(id)!.socket
      p.away = Date.now() + grace
      s.room.paused ??= Date.now()
      broadcast(s)
    })
  })
  return io
}
