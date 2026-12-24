import { useEffect, useRef, useState } from 'react'
import { io, type Socket } from 'socket.io-client'
import {
  act,
  defaults,
  project,
  start,
  tick,
  type Action,
  type Book,
  type Game,
  type Join,
  type Room,
  type Ticket,
  type View,
  type Listing,
} from '../shared/game'

import { saved, readJson } from './storage'
function ticket() {
  const t = readJson<Ticket>('ticket')
  if (t && typeof t.code === 'string' && typeof t.token === 'string') return t
  saved('ticket', null)
}
// Identifiant pseudonyme de ce navigateur, limité à l’origine du jeu.
const device =
  saved('imposteur.device') ??
  Array.from(crypto.getRandomValues(new Uint32Array(4)), (x) =>
    x.toString(16).padStart(8, '0'),
  ).join('')
saved('imposteur.device', device)

export function useRooms(active: boolean) {
  const [rooms, setRooms] = useState<Listing[] | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!active) return
    setRooms(null)
    setFailed(false)
    const directory = io({ forceNew: true, auth: { device } })
    function refresh() {
      if (directory.connected) directory.emit('list')
    }
    directory.on('connect', refresh)
    directory.on('rooms', (list: Listing[]) => {
      setRooms(list)
      setFailed(false)
    })
    directory.on('connect_error', () => setFailed(true))
    const interval = setInterval(refresh, 4000)
    return () => {
      clearInterval(interval)
      directory.disconnect()
    }
  }, [active])
  return { rooms, failed }
}

type Local = { room: Room; game?: Game; last?: string }
export function useGame(book: Book) {
  const [recent, setRecent] = useState<Ticket>()
  function returnToRoom() {
    if (!recent) return
    saved('ticket', JSON.stringify(recent))
    setRecent(undefined)
    connect()
  }
  const [view, setView] = useState<View>()
  const local = useRef<Local | null>(null)
  const socket = useRef<Socket | null>(null)
  const [status, setStatus] = useState('')
  const [offset, setOffset] = useState(0)
  const [notice, setNotice] = useState('')
  const timer = useRef<number>(0)
  function message(text: string) {
    setNotice(text)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setNotice(''), 3700)
  }
  function connect(join?: Join) {
    socket.current?.disconnect()
    const client = (socket.current = io({ autoConnect: false, timeout: 6000, auth: { device } }))
    setStatus(join ? 'Connexion…' : 'Reconnexion…')
    client.on('connect', () => {
      const existing = ticket()
      if (existing) client.emit('resume', existing)
      else if (join) client.emit('enter', join)
    })
    client.on('ticket', (t: Ticket) => {
      setRecent(undefined)
      saved('ticket', JSON.stringify(t))
    })
    client.on('view', (v: View, time: number) => {
      setOffset(time - Date.now())
      setView(v)
      setStatus('')
    })
    client.on('notice', (text: string) => {
      if (!ticket()) {
        client.disconnect()
        setStatus('')
      }
      message(text)
    })
    client.on('banned', () => {
      leave()
      message('L’hôte t’a banni de ce salon.')
    })
    client.on('expired', (reason?: string) => {
      leave()
      message(reason || 'Session expirée. Rejoins le salon avec son code.')
    })
    client.on('disconnect', (reason) => {
      if (socket.current === client && reason !== 'io client disconnect') {
        setStatus('Reconnexion…')
        if (!client.active) client.connect()
      }
    })
    client.on('connect_error', () => {
      if (!ticket()) {
        client.disconnect()
        setStatus('')
        message('Serveur inaccessible. Réessaie dans un instant.')
      } else setStatus('Reconnexion…')
    })
    client.connect()
  }
  function leave(remember = false) {
    if (remember && view?.code && (view.waiting || (view.round && view.round.phase !== 'end'))) {
      const existing = ticket()
      if (existing) setRecent(existing)
    }
    if (socket.current?.connected) socket.current.emit('act', { type: 'leave' })
    socket.current?.disconnect()
    socket.current = null
    local.current = null
    saved('ticket', null)
    clearTimeout(timer.current)
    setNotice('')
    setStatus('')
    setView(undefined)
    setOffset(0)
  }
  function refresh() {
    const l = local.current!
    const index = l.game?.round.phase === 'deal' ? l.game.round.ready.length : 0
    setView(project(l.room, l.game, l.room.players[index].id))
  }
  function createLocal(names: string[], colors: number[], settings = defaults(book)) {
    const players = names.map((name, i) => ({
      id: String(i),
      name,
      color: colors[i],
      score: 0,
    }))
    local.current = {
      room: { code: '', capacity: 8, players, settings: { ...settings, written: false } },
    }
    run({ type: 'start' })
  }
  function run(action: Action, actor?: string) {
    const l = local.current
    if (!l) {
      if (socket.current?.connected) socket.current.emit('act', action)
      return
    }
    if (action.type === 'start') {
      l.game = start(l.room, book, l.last)
      l.last = l.game.secret.word
    } else if (action.type === 'lobby') {
      delete l.game
      delete l.room.round
    } else if (l.game) {
      if (!tick(l.room, l.game)) act(l.room, l.game, actor ?? view!.me, action)
    }
    refresh()
  }
  useEffect(() => {
    if (ticket()) connect()
    return () => {
      clearTimeout(timer.current)
      socket.current?.disconnect()
    }
  }, [])
  const running = !!local.current?.game?.round.deadline
  useEffect(() => {
    if (!running) return
    const interval = setInterval(() => {
      const l = local.current
      if (l?.game && tick(l.room, l.game)) refresh()
    }, 150)
    return () => clearInterval(interval)
  }, [running])
  return {
    recent,
    returnToRoom,
    view,
    run,
    leave,
    connect,
    createLocal,
    status,
    offset,
    message,
    notice,
  }
}
export type Run = ReturnType<typeof useGame>['run']
