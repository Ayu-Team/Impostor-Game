import { useEffect, useState } from 'react'
import { Check, CheckCheck, Vote, WifiOff, UserRoundX, ScrollText } from 'lucide-react'
import { current, type View } from '../shared/game'
import { matchesWord } from '../shared/words'
import { Avatar } from './ui'
import type { Run } from './useGame'
import './flow.css'

type Props = { v: View; run: Run; offset: number }
const player = (v: View, id: string) => [...v.players, ...v.round!.former].find((p) => p.id === id)!
export function useSeconds(until: number, offset: number) {
  const [, refresh] = useState(0)
  useEffect(() => {
    if (!until) return
    const interval = setInterval(() => refresh((x) => x + 1), 250)
    return () => clearInterval(interval)
  }, [until])
  return Math.max(0, Math.ceil((until - Date.now() - offset) / 1000))
}
export function Order({ v }: { v: View }) {
  const r = v.round!,
    active = current(r),
    next = r.alive[(r.turn + 1) % r.alive.length]
  const playing = r.phase === 'clues'
  return (
    <div className="track" aria-label="Ordre de passage">
      {r.order.map((id, i) => {
        const p = player(v, id),
          gone = !r.alive.includes(id),
          out = r.outIds.includes(id)
        const voting = r.cast.includes(id),
          asked = r.requests.includes(id)
        return (
          <div
            key={id}
            className={'seat ' + (gone || p.away ? 'dim' : playing && id === active ? 'now' : '')}
          >
            <div>
              <i>{i + 1}</i> <Avatar color={p.color} size={40} />
              {asked && <Vote className="ask" aria-label="Demande le vote" />}
              {voting ? (
                <CheckCheck className="votedIcon" />
              ) : gone || p.away ? (
                out ? (
                  <UserRoundX />
                ) : (
                  <WifiOff />
                )
              ) : playing && r.passed.includes(id) ? (
                <Check className="done" aria-label="Tour terminé" />
              ) : null}
            </div>
            <b>{p.name}</b>
            <span>
              {out
                ? 'Éliminé'
                : gone
                  ? 'Absent'
                  : p.away
                    ? 'Reconnexion…'
                    : voting
                      ? 'A voté'
                      : playing && id === active
                        ? v.code && v.me === id
                          ? 'À toi !'
                          : 'En jeu'
                        : playing && id === next
                          ? 'Suivant'
                          : ''}
            </span>
          </div>
        )
      })}
    </div>
  )
}
export function ReturnVote({ v, run, offset }: Props) {
  const r = v.round!,
    back = r.back!,
    left = useSeconds(back.until, offset)
  return (
    <section className="decision stack center" role="status">
      {r.notice && <p>{r.notice}</p>}
      <small>Retour en jeu · {left} s</small>
      <h2>{player(v, back.id).name} veut revenir</h2>
      {r.alive.includes(v.me) &&
        (!v.answered ? (
          <div className="row">
            <button className="primary" onClick={() => run({ type: 'approve', value: true })}>
              Accepter
            </button>
            <button onClick={() => run({ type: 'approve', value: false })}>Refuser</button>
          </div>
        ) : (
          <p>Réponse enregistrée.</p>
        ))}
      <p>Vote anonyme. En cas d’égalité, le retour est accepté.</p>
    </section>
  )
}
export function Idle({ v, run, offset }: Props) {
  const r = v.round!,
    left = useSeconds(r.idleAt, offset)
  if (!r.idleAt || left || r.paused || (!r.alive.includes(v.me) && v.code)) return null
  const others = r.alive.filter((id) => id !== current(r) && !player(v, id).away)
  return (
    <div className="decision stack tight">
      {(!v.code || v.me === current(r)) && <strong>Tu es toujours là ?</strong>}
      {(!v.code || v.me !== current(r)) && (
        <button
          disabled={v.skipping}
          onClick={() => {
            if (v.code) run({ type: 'skip' })
            else
              others
                .slice(0, Math.floor(others.length / 2) + 1)
                .forEach((id) => run({ type: 'skip' }, id))
          }}
        >
          {v.skipping
            ? 'Demande enregistrée'
            : v.code
              ? 'Passer son tour'
              : 'Passer son tour · majorité à main levée'}
        </button>
      )}
    </div>
  )
}
export function VoteSummary({ v, offset }: Omit<Props, 'run'>) {
  const r = v.round!,
    t = r.tally!,
    blank = t[''],
    left = useSeconds(r.deadline, offset)
  const ids = r.order.filter((id) => Object.hasOwn(t, id))
  const max = Math.max(...ids.map((id) => t[id])),
    leaders = ids.filter((id) => t[id] === max)
  const names = new Intl.ListFormat('fr').format(leaders.map((id) => player(v, id).name))
  const tie = max > 0 && leaders.length > 1
  const abst = blank + ' abstention' + (blank <= 1 ? '' : 's')
  const result =
    !r.submitted || max === 0
      ? 'Personne n’a voté pour un joueur. La partie continue.'
      : tie
        ? 'Égalité entre ' +
          names +
          ', avec ' +
          max +
          ' voix chacun. Personne n’est éliminé, la partie continue.'
        : r.out
          ? 'Le groupe élimine ' + names + ' avec ' + max + ' voix.'
          : abst +
            ' contre ' +
            max +
            ' voix pour ' +
            names +
            '. Il faut plus de voix que d’abstentions, donc personne n’est éliminé.'
  return (
    <section className="stack center">
      <small>
        Résultat du vote · Tour {r.lap} · {left} s
      </small>
      <h2>{r.out ? 'Élimination' : tie ? 'Égalité' : 'Aucune élimination'}</h2>
      <div className="tallies">
        {r.order.map((id, index) => (
          <div key={id} className={leaders.includes(id) && max ? 'leader' : ''}>
            <span className="seatNumber">{index + 1}</span>
            <Avatar color={player(v, id).color} size={36} />
            <b>{player(v, id).name}</b>
            <strong>{t[id] ?? (r.outIds.includes(id) ? 'Éliminé' : 'Absent')}</strong>
          </div>
        ))}
      </div>
      <b>{abst}</b>
      <p role="status">{!r.submitted ? 'Personne n’a voté. La partie continue.' : result}</p>
    </section>
  )
}
export function Choose({ v, run }: Pick<Props, 'v' | 'run'>) {
  const [word, set] = useState(''),
    [other, change] = useState('')
  const s = v.settings
  if (v.me !== s.master)
    return (
      <div className="stack center">
        <Avatar color={player(v, s.master).color} size={90} />
        <h2>{player(v, s.master).name} choisit les mots…</h2>
      </div>
    )
  const a = word.trim(),
    b = other.trim()
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        run({ type: 'choose', word: a, other: b })
      }}
    >
      <small>Maître du jeu</small>
      <h2>À toi de choisir</h2>
      <label>
        Mot du groupe
        <input
          required
          minLength={2}
          maxLength={30}
          autoComplete="off"
          value={word}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      {s.near && (
        <label>
          Mot de l’imposteur
          <input
            required
            minLength={2}
            maxLength={30}
            autoComplete="off"
            value={other}
            onChange={(e) => change(e.target.value)}
          />
        </label>
      )}
      <p>De 2 à 30 caractères par mot.{s.near ? ' Choisis deux mots différents.' : ''}</p>
      <button
        className="primary"
        disabled={a.length < 2 || (s.near && (b.length < 2 || matchesWord(a, b)))}
      >
        Distribuer les cartes
      </button>
    </form>
  )
}
export function Master({ v }: { v: View }) {
  const secret = v.reveal!
  return (
    <div className="master">
      <ScrollText size={22} />
      <div>
        <b>Groupe · {secret.word}</b>
        <p>
          {player(v, secret.spy).name} · {secret.other || 'Mister White'}
          {secret.white && ' • ' + player(v, secret.white).name + ' · Mister White'}
        </p>
      </div>
    </div>
  )
}
