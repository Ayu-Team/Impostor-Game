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
  sync,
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
function reserved(s: Session) {
  if (!inPlay(s)) return []
  return Array.from(s.returning.values()).filter(
    (item) => s.game?.round.former.some((p) => p.id === item.player.id) && item.player.absent,
  )
}
function listing(s: Session): Listing {
  const { code, players, capacity } = s.room
  return {
    code,
    host: players[0].name,
    count: players.length + reserved(s).length,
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
  function lobby(s: Session) {
    delete s.game
    delete s.room.round
    for (const p of s.room.players) {
      delete p.waiting
      delete p.absent
    }
    if (!s.room.players.some((p) => p.id === s.room.settings.master)) s.room.settings.master = ''
  }
  function broadcast(s: Session, notice?: string) {
    const { room, game } = s
    if (!game && room.players.length < 4) room.settings.master = ''
    if (game) sync(room, game)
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
    if (reason === 'expired' || (reason === 'quit' && inPlay(s))) {
      s.returning.set(member.token, {
        player: p,
        device: member.device,
        until: Date.now() + 3600000,
      })
    }
    s.members.delete(p.id)
    room.players = room.players.filter((x) => x.id !== p.id)
    if (!room.players.length) {
      rooms.delete(room.code)
      return
    }
    const aborted = game && !withdraw(room, game, p, Date.now(), reason)
    if (!game && room.settings.master === p.id) room.settings.master = ''
    if (aborted) lobby(s)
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
    if (
      s.game &&
      s.game.round.phase === 'end' &&
      s.game.round.deadline &&
      s.game.round.deadline <= now
    ) {
      lobby(s)
      broadcast(s)
    }
    for (const [key, r] of s.returning) if (!inPlay(s) && r.until <= now) s.returning.delete(key)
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
    function reenter(s: Session, p: Player) {
      const r = s.game?.round
      if (!r || !inPlay(s) || !r.former.some((x) => x.id === p.id))
        return admit(s, p.name, p.color, p.score)
      r.former = r.former.filter((x) => x.id !== p.id)
      p.waiting = true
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
      const held = reserved(s)
      if (!held.includes(late) && s.room.players.length + held.length >= s.room.capacity)
        return socket.emit('expired', 'Salon complet pour cette manche.')
      s.returning.delete(ticket.token)
      reenter(s, late.player)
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
          return reenter(s, r.player)
        }
      const held = reserved(s)
      if (held.some((x) => normalize(x.player.name) === normalize(name)))
        return fail('Ce pseudo est réservé pour cette manche.')
      if (list.length + held.length >= s.room.capacity)
        return fail('Les places restantes sont réservées pour cette manche.')
      admit(s, name, color)
    })
    function depart(voluntary: boolean) {
      const s = session
      session = undefined
      if (!s || s.members.get(id)?.socket !== socket) return
      expire(s)
      if (s.game && tick(s.room, s.game)) broadcast(s)
      const p = s.room.players.find((p) => p.id === id)!
      delete s.members.get(id)!.socket
      if (voluntary) return remove(s, p, 'quit')
      const g = s.game
      if (inPlay(s) && g && !p.waiting) {
        if (g.round.phase === 'choose' && p.id === s.room.settings.master) lobby(s)
        else if ((g.cuts[id] ?? 0) >= 3) return remove(s, p, 'expired')
        else g.cuts[id] = (g.cuts[id] ?? 0) + 1
      }
      p.away = Date.now() + grace
      broadcast(s)
    }
    socket.on('act', (a: Action) => {
      if (!session || !a || session.members.get(id)?.socket !== socket) return
      const s = session
      expire(s)
      const { room, game } = s
      if (a.type === 'leave') return depart(true)
      if (game && tick(room, game)) {
        broadcast(s)
        if (!['lobby', 'back', 'ban', 'return'].includes(a.type)) return
      }
      const host = room.players[0].id === id
      const player = room.players.find((p) => p.id === id)!
      if (host && a.type === 'lobby' && game) {
        lobby(s)
        return broadcast(s, 'Retour au salon.')
      }
      if (game && inPlay(s) && a.type === 'back' && !player.waiting) {
        if (!withdraw(room, game, player, Date.now(), 'quit')) lobby(s)
        return broadcast(s)
      }
      if (player.waiting && a.type !== 'return' && !(host && a.type === 'ban'))
        return fail('Tu participeras à la prochaine manche.')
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
        if (
          !validSettings(a.settings, book, true) ||
          (a.settings.white && room.capacity < (a.settings.master ? 5 : 4)) ||
          (a.settings.master && !room.players.some((p) => p.id === a.settings.master && !p.away))
        )
          return fail('Vérifie les options du salon.')
        if (a.settings.master && room.players.filter((p) => !p.away).length < 4)
          return fail('Il faut quatre personnes connectées pour désigner un maître du jeu.')
        const {
          master,
          lastChance,
          near,
          white,
          written,
          timed,
          seconds,
          poll,
          scoring,
          points,
          categories,
        } = a.settings
        room.settings = {
          master,
          lastChance,
          near,
          white,
          written,
          timed,
          seconds,
          poll,
          scoring,
          points,
          categories,
          customPairs: [],
        }
      } else if (host && a.type === 'start' && !inPlay(s)) {
        const master = room.settings.master
        if (master && !room.players.some((p) => p.id === master && !p.away))
          return fail('Choisis un maître du jeu connecté.')
        const present = room.players.filter((p) => !p.away && p.id !== master)
        if (present.length < (room.settings.white ? 4 : 3))
          return fail('Pas assez de joueurs connectés.')
        // Un joueur absent au lancement n’a pas de carte pour cette manche.
        for (const p of room.players) {
          p.waiting = !!p.away
          delete p.absent
        }
        s.game = start(room, book, s.lastWord)
        if (!master) s.lastWord = s.game.secret.word
      } else if (game) {
        if (!act(room, game, id, a))
          return fail(
            a.type === 'clue'
              ? 'Donne un seul mot, différent de ta carte.'
              : 'Action impossible pour le moment.',
          )
        if (a.type === 'choose') s.lastWord = game.secret.word
      } else return fail('Action impossible pour le moment.')
      broadcast(s)
    })
    socket.on('disconnect', () => depart(false))
  })
  return io
}
