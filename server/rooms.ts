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
  skipAbsent,
  withdraw,
  validProfile,
  validSettings,
  type Book,
  type Room,
  type Game,
  type Join,
  type Ticket,
  type Action,
  type Listing,
  type Player,
} from '../shared/game.js'

type Member = { token: string; socket?: Socket; device: string }
type Session = {
  room: Room
  password: string
  game?: Game
  lastWord?: string
  members: Map<string, Member>
  banned: Set<string>
  returning: Map<string, { player: Player; device: string; until: number }>
}
function inPlay(s: Session) {
  return !!s.game && s.game.round.phase !== 'end'
}
function listing(s: Session): Listing {
  const { code, players, capacity } = s.room
  return {
    code,
    host: players[0].name,
    count: players.length,
    capacity,
    locked: !!s.password,
    playing: inPlay(s),
  }
}
export function attach(http: Http, book: Book, grace = 10000) {
  const io = new Server(http, {
    maxHttpBufferSize: 24 * 1024,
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
    if (game && room.players.some((p) => p.away)) skipAbsent(room, game)
    if (!inPlay(s)) for (const p of room.players) delete p.waiting
    for (const [id, m] of s.members) {
      if (!m.socket) continue
      m.socket.emit('view', project(room, game, id), Date.now())
      if (notice) m.socket.emit('notice', notice)
    }
  }
  function remove(s: Session, p: Player, reason: 'quit' | 'expired' | 'ban') {
    const { room, game } = s,
      member = s.members.get(p.id)
    if (!member) return
    if (reason === 'expired') {
      s.returning.set(member.token, {
        player: p,
        device: member.device,
        until: Date.now() + 3600000,
      })
    }
    if (room.players[0].id === p.id) {
      room.settings.customPairs = []
      if (!room.settings.categories.length) room.settings.categories = defaults(book).categories
    }
    s.members.delete(p.id)
    room.players = room.players.filter((x) => x.id !== p.id)
    if (!room.players.length) {
      rooms.delete(room.code)
      return
    }
    const aborted = game && !withdraw(room, game, p)
    if (aborted) {
      delete s.game
      delete room.round
    }
    const notice = p.name + (reason === 'ban' ? ' a été banni.' : ' a quitté le salon.')
    broadcast(s, notice + (aborted ? ' Retour au salon, la manche ne peut plus continuer.' : ''))
  }
  function expire(s: Session) {
    const now = Date.now()
    // Respecter l’ordre des échéances même si deux délais expirent entre deux ticks.
    const expired = s.room.players
      .filter((p) => p.away && p.away <= now)
      .sort((a, b) => a.away! - b.away!)
    for (const p of expired) {
      if (s.game && tick(s.room, s.game, p.away!)) broadcast(s)
      remove(s, p, 'expired')
    }
    for (const [key, r] of s.returning) if (r.until <= now) s.returning.delete(key)
  }
  const clock = setInterval(() => {
    for (const s of rooms.values()) {
      expire(s)
      if (s.game && tick(s.room, s.game)) broadcast(s)
    }
  }, 200)
  http.on('close', () => clearInterval(clock))
  io.on('connection', (socket) => {
    const auth = socket.handshake.auth?.device
    const device =
      typeof auth === 'string' && /^[a-zA-Z0-9-]{16,64}$/.test(auth) ? auth : randomUUID()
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
    function enter(s: Session, p: Player) {
      session = s
      id = p.id
      delete p.away
      const member = s.members.get(id)!
      const previous = member.socket
      member.socket = socket
      if (previous && previous !== socket) {
        // Un rechargement peut arriver avant la détection de la coupure de l’ancien socket.
        // L’ancien ticket ne doit pas permettre à la connexion remplacée de reprendre la place.
        member.token = randomBytes(32).toString('hex')
        previous.emit('expired', 'La partie a repris dans un autre onglet.')
        previous.disconnect(true)
      }
      const ticket: Ticket = { code: s.room.code, token: member.token }
      socket.emit('ticket', ticket)
      broadcast(s)
    }
    function admit(s: Session, name: string, color: number, score = 0) {
      const p: Player = { name, color, id: randomUUID(), score, waiting: inPlay(s) }
      s.room.players.push(p)
      s.members.set(p.id, { token: randomBytes(32).toString('hex'), device, socket })
      enter(s, p)
    }
    const blocked = (s: Session, name: string) =>
      s.banned.has('device:' + device) || s.banned.has('name:' + normalize(name))
    socket.on('list', () => {
      if (session) return
      socket.emit(
        'rooms',
        Array.from(rooms.values())
          .filter((s) => !s.banned.has('device:' + device) && s.room.players.some((p) => !p.away))
          .map(listing),
      )
    })
    socket.on('resume', (ticket: Ticket) => {
      if (session) return
      const s = rooms.get(ticket?.code)
      if (s) expire(s)
      if (!s || !rooms.has(s.room.code)) return socket.emit('expired')
      const found = s.room.players.find((p) => s.members.get(p.id)?.token === ticket.token)
      if (found) {
        if (!found.away && s.members.get(found.id)?.device !== device) {
          return socket.emit('expired', 'Ce joueur est déjà connecté.')
        }
        return enter(s, found)
      }
      const late = s.returning.get(ticket.token)
      if (!late || blocked(s, late.player.name) || s.banned.has('device:' + late.device))
        return socket.emit('expired')
      if (s.room.players.length >= s.room.capacity)
        return socket.emit('expired', 'Le salon est désormais complet.')
      if (s.room.players.some((p) => normalize(p.name) === normalize(late.player.name)))
        return socket.emit('expired')
      s.returning.delete(ticket.token)
      admit(s, late.player.name, late.player.color, late.player.score)
    })
    socket.on('enter', (req: Join) => {
      if (session) return
      if (!validProfile(req?.profile))
        return fail('Pseudo invalide. Utilise 1 à 16 lettres ou chiffres.')
      if (typeof req.password !== 'string' || req.password.length > 48)
        return fail('Mot de passe invalide.')
      let s: Session | undefined
      if (req.mode === 'create') {
        const code = newCode(),
          capacity = req.capacity ?? 8
        if (!Number.isInteger(capacity) || capacity < 3 || capacity > 8)
          return fail('Choisis entre 3 et 8 places.')
        s = {
          room: { code, players: [], settings: defaults(book), capacity },
          password: req.password,
          members: new Map(),
          banned: new Set(),
          returning: new Map(),
        }
        rooms.set(code, s)
      } else if (req.mode === 'join') {
        s = rooms.get(req.code)
        if (s) {
          expire(s)
          s = rooms.get(req.code)
        }
      }
      if (!s) return fail('Salon introuvable. Vérifie le code.')
      const { name, color } = req.profile
      if (blocked(s, name)) return fail('Tu es banni de ce salon.')
      if (s.password !== req.password) return fail('Mot de passe incorrect.')
      const list = s.room.players
      const same = list.find((p) => normalize(p.name) === normalize(name))
      if (same?.away && s.members.get(same.id)?.device === device) return enter(s, same)
      if (same) return fail('Ce pseudo est déjà pris.')
      if (list.length >= s.room.capacity) return fail('Ce salon est complet.')
      for (const [token, r] of s.returning)
        if (r.device === device && normalize(r.player.name) === normalize(name)) {
          s.returning.delete(token)
          return admit(s, name, color, r.player.score)
        }
      admit(s, name, color)
    })
    function depart(voluntary: boolean) {
      const s = session
      session = undefined
      if (!s || s.members.get(id)?.socket !== socket) return
      if (s.game && tick(s.room, s.game)) broadcast(s)
      const p = s.room.players.find((p) => p.id === id)!
      delete s.members.get(id)!.socket
      if (voluntary && (!inPlay(s) || p.waiting)) return remove(s, p, 'quit')
      p.away = Date.now() + grace
      broadcast(s)
    }
    socket.on('act', (a: Action) => {
      if (!session || !a || session.members.get(id)?.socket !== socket) return
      const s = session,
        { room, game } = s
      if (a.type === 'leave') return depart(true)
      if (room.players.find((p) => p.id === id)?.waiting)
        return fail('Tu participeras à la prochaine manche.')
      const host = room.players[0].id === id
      if (host && a.type === 'ban' && a.value !== id) {
        const p = room.players.find((p) => p.id === a.value)
        if (!p) return fail('Joueur introuvable.')
        if (game && tick(room, game)) broadcast(s)
        const member = s.members.get(p.id)!
        s.banned.add('name:' + normalize(p.name))
        s.banned.add('device:' + member.device)
        member.socket?.emit('banned')
        remove(s, p, 'ban')
        member.socket?.disconnect(true)
        return
      }
      if (host && a.type === 'settings' && !game) {
        if (!validSettings(a.settings, book) || (a.settings.white && room.capacity < 4))
          return fail('Vérifie les options du salon.')
        const {
          near,
          white,
          written,
          timed,
          seconds,
          poll,
          scoring,
          points,
          categories,
          customPairs,
        } = a.settings
        room.settings = {
          near,
          white,
          written,
          timed,
          seconds,
          poll,
          scoring,
          points,
          categories,
          customPairs,
        }
      } else if (host && a.type === 'start' && !inPlay(s)) {
        const present = room.players.filter((p) => !p.away)
        if (present.length < (room.settings.white ? 4 : 3))
          return fail('Pas assez de joueurs connectés.')
        // Un joueur absent au lancement n’a pas de carte pour cette manche.
        for (const p of room.players) p.waiting = !!p.away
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
    socket.on('disconnect', () => depart(false))
  })
  return io
}
