import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  Check,
  Eye,
  Send,
  ChevronRight,
  Vote,
  Mic,
  MessageCircle,
  Hand,
  Minus,
  Plus,
} from 'lucide-react'
import { canPoll, current, type View } from '../shared/game'
import { Avatar, Modal, Person } from './ui'
import type { Run } from './useGame'

import { Results } from './Results'
import { Deal, useSecret } from './Deal'
import { sound } from './sound'
import './round.css'

function Clock({
  until,
  offset,
  seconds,
  audible,
}: {
  until: number
  offset: number
  seconds: number
  audible: boolean
}) {
  const [now, set] = useState(Date.now())
  useEffect(() => {
    const t = setInterval(() => set(Date.now()), 200)
    return () => clearInterval(t)
  }, [])
  const remaining = Math.max(0, until - now - offset)
  const left = Math.ceil(remaining / 1000)
  useEffect(() => {
    if (audible && left <= 3 && left > 0) void sound('tick')
  }, [left, audible])
  return (
    <strong className={'clock ' + (left <= 5 ? 'urgent' : '')} role="timer">
      <svg aria-hidden viewBox="0 0 56 56">
        <circle cx="28" cy="28" r="24" pathLength="100" />
        <circle
          cx="28"
          cy="28"
          r="24"
          pathLength="100"
          strokeDasharray="100"
          strokeDashoffset={100 - Math.min(100, remaining / (seconds * 10))}
        />
      </svg>
      <span>
        {left}
        <span className="srOnly"> secondes</span>
      </span>
    </strong>
  )
}

function OralVote({ v, run }: { v: View; run: Run }) {
  const ids = v.round!.alive
  const [votes, set] = useState<string[]>([])
  return (
    <div className="stack">
      <p>Comptez les voix à main levée. Les voix restantes valent une abstention.</p>
      <div className="stack tight">
        {ids.map((id) => (
          <Person key={id} p={v.players.find((p) => p.id === id)!}>
            <button
              className="icon"
              aria-label="Retirer une voix"
              disabled={!votes.includes(id)}
              onClick={() => set(votes.filter((_, i) => i !== votes.indexOf(id)))}
            >
              <Minus />
            </button>
            {votes.filter((x) => x === id).length}
            <button
              className="icon"
              aria-label="Ajouter une voix"
              disabled={votes.length === ids.length}
              onClick={() => set([...votes, id])}
            >
              <Plus />
            </button>
          </Person>
        ))}
      </div>
      <strong>Abstentions · {ids.length - votes.length}</strong>
      <button
        className="primary"
        onClick={() => ids.forEach((id, i) => run({ type: 'vote', value: votes[i] ?? '' }, id))}
      >
        Valider le vote
      </button>
    </div>
  )
}
function Reminder({ card }: { card?: string }) {
  const { open, show } = useSecret()
  return (
    <button className="peek" aria-expanded={open} onClick={() => show(!open)}>
      <Eye size={17} /> {open ? card || 'Mister White' : 'Revoir ma carte'}
    </button>
  )
}

export function Round({ v, run, offset }: { v: View; run: Run; offset: number }) {
  const { players, me, code, settings: s } = v,
    r = v.round!
  const [input, setInput] = useState('')

  const [confirm, setConfirm] = useState(false)
  const log = useRef<HTMLDivElement>(null)
  const follow = useRef(true)
  const last = r.clues.at(-1)
  const latest = JSON.stringify([r.clues.length, last?.id, last?.text])
  const prior = useRef(latest)
  useEffect(() => {
    if (log.current && follow.current) log.current.scrollTop = log.current.scrollHeight
    if (prior.current !== latest && last && !(s.timed && current(r) === me)) void sound('clue')
    prior.current = latest
  }, [latest])
  const player = (id: string) => [...players, ...r.former].find((p) => p.id === id)!
  const active = !code || r.alive.includes(me)
  const mine = !code || current(r) === me || !s.timed
  const myTurn = r.phase === 'clues' && s.timed && active && mine
  useEffect(() => {
    if (myTurn) void sound('turn')
  }, [myTurn, r.turn])
  const majority = Math.floor(r.alive.length / 2) + 1
  const submit = (type: 'clue' | 'guess') => (
    <form
      className="row"
      onSubmit={(e) => {
        e.preventDefault()
        if (input.trim()) {
          run({ type, value: input.trim() }, type === 'guess' ? r.exposed : me)
          setInput('')
        }
      }}
    >
      <input
        required
        autoComplete="off"
        aria-label={type === 'clue' ? 'Indice' : 'Mot secret'}
        maxLength={type === 'clue' ? 30 : 64}
        value={input}
        placeholder={type === 'clue' ? 'Un seul mot…' : 'Le mot du groupe…'}
        onChange={(e) => setInput(e.target.value)}
      />
      <button className="primary" aria-label="Envoyer" disabled={!input.trim()}>
        <Send />
      </button>
    </form>
  )
  if (r.phase === 'deal') return <Deal key={me} v={v} run={run} />
  if (r.phase === 'end') return <Results v={v} run={run} />
  if (r.phase === 'guess')
    return (
      <div className="center stack guess">
        <span className="suspect">
          <Avatar color={player(r.exposed!).color} size={104} />
        </span>
        <small>{r.exposedWhite ? 'Mister White' : 'Imposteur'} démasqué</small>
        <h2>Dernière chance, {player(r.exposed!).name} !</h2>
        {!code || me === r.exposed ? (
          <>
            <p>Devine le mot du groupe pour remporter la manche. Tu n’as qu’un essai.</p>
            {submit('guess')}
          </>
        ) : (
          <p>{player(r.exposed!).name} tente de deviner votre mot…</p>
        )}
      </div>
    )
  const voting = r.phase === 'vote'
  const clock = !!r.deadline && (
    <Clock
      key={r.deadline}
      until={r.deadline}
      offset={offset}
      seconds={voting ? s.poll : s.seconds}
      audible={active && (voting ? !r.cast.includes(me) : mine)}
    />
  )
  if (r.phase === 'vote')
    return (
      <div className="stack voting">
        <div className="row">
          <div>
            <small>Vote</small>
            <h2>Qui bluffe ?</h2>
          </div>
          {clock}
        </div>
        {!code ? (
          <OralVote v={v} run={run} />
        ) : (
          <>
            <div className="voteProgress" role="status">
              <progress max={r.alive.length} value={r.cast.length} />
              {r.cast.length} / {r.alive.length} votes enregistrés
            </div>
            {active && !r.cast.includes(me) ? (
              <>
                <div className="stack tight">
                  {r.alive.map((id) => {
                    const clue = r.clues.findLast((c) => c.id === id)
                    const p = player(id)
                    return (
                      <button
                        key={id}
                        className="voteFor"
                        aria-label={p.name}
                        aria-description={clue ? 'Dernier indice, ' + clue.text : undefined}
                        onClick={() => run({ type: 'vote', value: id })}
                      >
                        <Avatar color={p.color} />
                        <span>
                          {p.name}
                          {clue && (
                            <span className="lastClue" title="Dernier indice">
                              « {clue.text} »
                            </span>
                          )}
                        </span>
                        <ChevronRight size={20} />
                      </button>
                    )
                  })}
                </div>
                <button onClick={() => run({ type: 'vote', value: '' })}>Je m’abstiens</button>
              </>
            ) : (
              <strong className="voted">
                {active && <Check />}
                {active ? 'Vote enregistré. ' : 'Éliminé. '}En attente des autres votes…
              </strong>
            )}
          </>
        )}
      </div>
    )
  return (
    <div className="stack playingRound">
      <div className="row">
        <div aria-live="polite">
          <small>
            {r.alive.length} en jeu · {s.written ? 'Écrit' : 'Oral'}
          </small>
          <h2 key={s.timed ? current(r) : 'free'}>
            {s.timed
              ? code && myTurn
                ? 'À toi de jouer !'
                : 'Au tour de ' + player(current(r)).name
              : 'Indices libres'}
          </h2>
        </div>
        {clock}
      </div>
      {r.tally && (
        <details className="summary">
          <summary>
            {r.out
              ? player(r.out).name +
                ' est éliminé · ' +
                (r.exposedWhite === undefined
                  ? 'innocent'
                  : r.exposedWhite
                    ? 'Mister White'
                    : 'imposteur')
              : 'Personne n’est éliminé'}
          </summary>
          {Object.entries(r.tally).map(([id, n]) => (
            <p key={id}>
              {id ? player(id).name : 'Abstentions'} <b>{n}</b>
            </p>
          ))}
        </details>
      )}
      <div className="players">
        {players
          .filter((p) => !p.waiting)
          .map((p) => (
            <span
              key={p.id}
              className={
                !r.alive.includes(p.id) || p.away
                  ? 'out'
                  : s.timed && p.id === current(r)
                    ? 'playing'
                    : ''
              }
            >
              <Avatar size={42} color={p.color} />
              <b title={p.name}>{p.name}</b>
            </span>
          ))}
      </div>
      {s.written ? (
        <>
          <div
            className="log"
            role="log"
            aria-label="Indices"
            ref={log}
            onScroll={(e) => {
              const el = e.currentTarget
              follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 30
            }}
          >
            {!r.clues.length && (
              <p>
                <MessageCircle /> Donnez vos indices ici.
              </p>
            )}
            {r.clues.map((c, i) => (
              <div
                className={c.id === me ? 'clue mine' : 'clue'}
                key={i + '-' + c.id + '-' + c.text}
              >
                <Avatar color={player(c.id).color} size={32} />
                <div>
                  <b>{player(c.id).name}</b> {c.text}
                </div>
              </div>
            ))}
          </div>
          {active && mine && submit('clue')}
        </>
      ) : (
        <>
          <p className="hint">
            <Mic />
            {code
              ? 'Donnez un indice en un mot sur votre vocal externe.'
              : 'À voix haute, donnez un indice en un seul mot.'}
          </p>
          {active && mine && s.timed && (
            <button className="primary" onClick={() => run({ type: 'next' }, current(r))}>
              Indice donné <ArrowRight />
            </button>
          )}
        </>
      )}
      {!active ? (
        <p>Tu es éliminé. Tu peux suivre la fin de la manche.</p>
      ) : !canPoll(r, s) ? (
        <p className="turnInfo">
          Vote après le premier tour · {r.turn} / {r.alive.length}
          <progress value={r.turn} max={r.alive.length} />
        </p>
      ) : code ? (
        <button aria-pressed={r.requests.includes(me)} onClick={() => run({ type: 'request' })}>
          <Hand />
          {r.requests.includes(me) ? 'Retirer ma demande' : 'Demander le vote'} ·{' '}
          {r.requests.length}/{majority}
        </button>
      ) : (
        <button onClick={() => setConfirm(true)}>
          <Vote />
          Passer au vote
        </button>
      )}
      {confirm && (
        <Modal title="Passer au vote ?" close={() => setConfirm(false)}>
          <p>
            Au moins {majority} joueurs sur {r.alive.length} doivent être d’accord à l’oral.
          </p>
          <button
            className="primary"
            onClick={() => r.alive.slice(0, majority).forEach((id) => run({ type: 'request' }, id))}
          >
            Majorité atteinte
          </button>
        </Modal>
      )}
      {code && active && <Reminder card={v.card} />}
    </div>
  )
}
