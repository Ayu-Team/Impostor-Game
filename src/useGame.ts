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
} from '../shared/game'

type Local = { room: Room; game?: Game; last?: string }
export function useGame(book: Book) {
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
    const client = (socket.current = io({ autoConnect: false, timeout: 6000 }))
    setStatus(join ? 'Connexion…' : 'Reconnexion…')
    client.on('connect', () => {
      const saved = sessionStorage.getItem('ticket')
      if (saved) client.emit('resume', JSON.parse(saved))
      else if (join) client.emit('enter', join)
    })
    client.on('ticket', (t: Ticket) => sessionStorage.setItem('ticket', JSON.stringify(t)))
    client.on('view', (v: View, time: number) => {
      setOffset(time - Date.now())
      setView(v)
      setStatus('')
    })
    client.on('notice', (text: string) => {
      if (!sessionStorage.getItem('ticket')) {
        client.disconnect()
        setStatus('')
      }
      message(text)
    })
    client.on('expired', () => {
      leave()
      message('Session expirée. Rejoins le salon avec son code.')
    })
    client.on('disconnect', (reason) => {
      if (reason !== 'io client disconnect') {
        setStatus('Reconnexion…')
        if (!client.active) client.connect()
      }
    })
    client.on('connect_error', () => {
      if (!sessionStorage.getItem('ticket')) {
        client.disconnect()
        setStatus('')
        message('Serveur inaccessible. Réessaie dans un instant.')
      } else setStatus('Reconnexion…')
    })
    client.connect()
  }
  function leave() {
    if (socket.current?.connected) socket.current.emit('act', { type: 'leave' })
    socket.current?.disconnect()
    socket.current = null
    local.current = null
    sessionStorage.removeItem('ticket')
    setStatus('')
    setView(undefined)
    setOffset(0)
  }
  function refresh() {
    const l = local.current!
    const index = l.game?.round.phase === 'deal' ? l.game.round.ready.length : 0
    setView(project(l.room, l.game, l.room.players[index].id))
  }
  function createLocal(names: string[], color: number, settings = defaults(book)) {
    const players = names.map((name, i) => ({
      id: String(i),
      name,
      color: (color + i) % 8,
      score: 0,
    }))
    local.current = { room: { code: '', players, settings: { ...settings, written: false } } }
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
      act(l.room, l.game, actor ?? view!.me, action)
    }
    refresh()
  }
  useEffect(() => {
    if (sessionStorage.getItem('ticket')) connect()
    const interval = setInterval(() => {
      const l = local.current
      if (l?.game && tick(l.room, l.game)) refresh()
    }, 150)
    return () => {
      clearInterval(interval)
      socket.current?.disconnect()
    }
  }, [])
  return { view, run, leave, connect, createLocal, status, offset, message, notice }
}
export type Run = ReturnType<typeof useGame>['run']
