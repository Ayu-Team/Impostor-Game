import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  Send,
  Timer,
  Trophy,
  Vote,
  RotateCcw,
  Mic,
  MessageCircle,
  Hand,
  Minus,
  Plus,
} from 'lucide-react'
import { canPoll, current, type View } from '../shared/game'
import { Avatar, Modal, Person } from './ui'
import type { Run } from './useGame'

function Clock({ until, offset }: { until: number; offset: number }) {
  const [time, set] = useState(Date.now())
  useEffect(() => {
    const t = setInterval(() => set(Date.now()), 180)
    return () => clearInterval(t)
  }, [])
  const left = Math.max(0, Math.ceil((until - time - offset) / 1000))
  return (
    <strong className={'clock ' + (left <= 5 ? 'urgent' : '')}>
      <Timer size={20} />
      {left} s
    </strong>
  )
}

function Deal({ v, run }: { v: View; run: Run }) {
  const [open, show] = useState(false)
  const p = v.players.find((p) => p.id === v.me)!
  const r = v.round!
  if (r.ready.includes(v.me))
    return (
      <div className="center stack">
        <Check size={52} />
        <h2>Carte mémorisée !</h2>
        <p>En attente des autres joueurs…</p>
        <strong>
          {r.ready.length} / {r.alive.length} prêts
        </strong>
      </div>
    )
  return (
    <div className="center stack">
      <small>
        {v.code ? 'Ta carte secrète' : 'Carte ' + (r.ready.length + 1) + ' / ' + r.alive.length}
      </small>
      <h2>{v.code || open ? 'À toi, ' + p.name : 'Passe l’appareil à ' + p.name}</h2>
      <div key={String(open)} className={'card ' + (open ? 'shown' : '')}>
        {open ? (
          <>
            <small>{v.card ? 'Ton mot' : 'Ton rôle'}</small>
            <h2>{v.card || 'Mister White'}</h2>
            <p>{v.card ? 'Garde-le pour toi.' : 'Bluffe pour passer inaperçu.'}</p>
          </>
        ) : (
          <>
            <Avatar color={p.color} size={94} />
            <strong>À l’abri des regards</strong>
          </>
        )}
      </div>
      {open ? (
        <button className="primary" onClick={() => run({ type: 'ready' })}>
          <EyeOff />
          Masquer et continuer
        </button>
      ) : (
        <button className="primary" onClick={() => show(true)}>
          <Eye />
          Voir ma carte
        </button>
      )}
    </div>
  )
}
function OralVote({ v, run }: { v: View; run: Run }) {
  const ids = v.round!.alive
  const [votes, set] = useState<string[]>([])
  return (
    <div className="stack">
      <p>
        Votez à l’oral. Comptez les voix de chaque suspect. Les voix restantes sont des abstentions.
      </p>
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
export function Round({ v, run, offset }: { v: View; run: Run; offset: number }) {
  const { players, me, code, settings: s } = v,
    r = v.round!
  const [input, setInput] = useState('')
  const [confirm, setConfirm] = useState(false)
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' })
  }, [r.clues.at(-1), r.phase])
  useEffect(() => {
    setInput('')
    setConfirm(false)
  }, [r.phase])
  const player = (id: string) => [...players, ...r.former].find((p) => p.id === id)!
  const active = !code || r.alive.includes(me)
  const mine = !code || current(r) === me || !s.timed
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
  if (r.phase === 'end') {
    const secret = v.reveal!,
      spy = player(secret.spy)
    const winner =
      r.winner === 'group'
        ? 'Le groupe gagne !'
        : r.winner === 'both'
          ? 'Les deux intrus gagnent !'
          : r.winner === 'white' || !s.near
            ? 'Mister White gagne !'
            : 'L’imposteur gagne !'
    const enough = players.filter((p) => !p.away).length >= (s.white ? 4 : 3)
    return (
      <div className="stack center">
        <Trophy className="gold" size={48} />
        <h2>{winner}</h2>
        <Avatar color={spy.color} size={72} />
        <strong>
          {spy.name} était {s.near ? 'l’imposteur' : 'Mister White'}
        </strong>
        {secret.white && <strong>{player(secret.white).name} était Mister White</strong>}
        {!(me in r.gains!) && <p>Tu es dans le salon pour la prochaine manche.</p>}
        <div className="summary">
          <p>
            Mot du groupe <b>{secret.word}</b>
          </p>
          <p>
            {s.near ? 'Imposteur' : 'Mister White'} <b>{secret.other || 'Sans mot'}</b>
          </p>
          {r.guess && (
            <p>
              Réponse <b>{r.guess}</b>
            </p>
          )}
        </div>
        {s.scoring && (
          <div className="stack tight">
            {[...players]
              .sort((a, b) => b.score - a.score)
              .map((p) => (
                <Person key={p.id} p={p}>
                  <span className="gold">+{r.gains![p.id] ?? 0}</span>
                  {p.score} pts
                </Person>
              ))}
          </div>
        )}
        {players[0].id === me ? (
          <>
            <button disabled={!enough} className="primary" onClick={() => run({ type: 'start' })}>
              <RotateCcw />
              Revanche
            </button>
            <button onClick={() => run({ type: 'lobby' })}>
              {code ? 'Retour au salon' : 'Nouvelle partie'}
            </button>
          </>
        ) : (
          <p>En attente de l’hôte…</p>
        )}
      </div>
    )
  }
  if (r.phase === 'guess')
    return (
      <div className="center stack">
        <Avatar color={player(r.exposed!).color} size={100} />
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
  const clock = !!r.deadline && <Clock until={r.deadline} offset={offset} />
  if (r.phase === 'vote')
    return (
      <div className="stack">
        <div className="row">
          <h2>Qui bluffe ?</h2>
          {clock}
        </div>
        {!code ? (
          <OralVote v={v} run={run} />
        ) : (
          <>
            <p>
              {r.cast.length} / {r.alive.length} votes enregistrés
            </p>
            {active && !r.cast.includes(me) ? (
              <>
                {r.alive.map((id) => (
                  <button key={id} onClick={() => run({ type: 'vote', value: id })}>
                    <Avatar color={player(id).color} />
                    {player(id).name}
                  </button>
                ))}
                <button onClick={() => run({ type: 'vote', value: '' })}>Je m’abstiens</button>
              </>
            ) : (
              <strong>
                {active ? 'Vote enregistré. ' : 'Éliminé. '}En attente des autres votes…
              </strong>
            )}
          </>
        )}
      </div>
    )
  return (
    <div className="stack">
      <div className="row">
        <h2>{s.timed ? 'Au tour de ' + player(current(r)).name : 'Indices libres'}</h2>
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
              <Avatar size={36} color={p.color} />
              {p.name}
            </span>
          ))}
      </div>
      {s.written ? (
        <>
          <div className="log">
            {!r.clues.length && (
              <p>
                <MessageCircle /> Donnez vos indices ici.
              </p>
            )}
            {r.clues.map((c, i) => (
              <div key={i}>
                <b>{player(c.id).name}</b> {c.text}
              </div>
            ))}
            <div ref={end} />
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
        </p>
      ) : code ? (
        <button onClick={() => run({ type: 'request' })}>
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
      {code && active && (
        <details>
          <summary>Revoir ma carte</summary>
          <strong>{v.card || 'Mister White'}</strong>
        </details>
      )}
    </div>
  )
}
