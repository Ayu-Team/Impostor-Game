import { useEffect, useState } from 'react'
import { Check, Eye, EyeOff, KeyRound, LockKeyhole, Sparkle, VenetianMask } from 'lucide-react'
import type { View } from '../shared/game'
import { Avatar } from './ui'
import { sound } from './sound'
import type { Run } from './useGame'
import './deal.css'

// Masquer le secret si le téléphone est verrouillé ou si l’on change d’onglet.
export function useSecret() {
  const [open, show] = useState(false)
  useEffect(() => {
    const cover = () => show(false)
    document.addEventListener('visibilitychange', cover)
    window.addEventListener('pagehide', cover)
    return () => {
      document.removeEventListener('visibilitychange', cover)
      window.removeEventListener('pagehide', cover)
    }
  }, [])
  return { open, show }
}

function Filigree() {
  return (
    <svg aria-hidden className="filigree" viewBox="0 0 240 312" fill="none" stroke="currentColor">
      {[0, 1, 2, 3].map((i) => (
        <g
          key={i}
          transform={
            'translate(' +
            (i % 2 ? 240 : 0) +
            ' ' +
            (i >= 2 ? 312 : 0) +
            ') scale(' +
            (i % 2 ? -1 : 1) +
            ' ' +
            (i >= 2 ? -1 : 1) +
            ')'
          }
        >
          <path
            d="M12 69V41C12 14 26 24 26 17A5 5 0 0 0 16 17C16 26 30 12 41 12H95L103 16H113"
            strokeWidth="2"
          />
          <path d="M23 23Q36 24 42 17Q39 28 28 29Q27 38 17 42Q22 35 23 23" fill="currentColor" />
          <path d="M12 81L15 86L12 91L9 86ZM120 11L125 16L120 21L115 16Z" fill="currentColor" />
        </g>
      ))}
    </svg>
  )
}
export function Deal({ v, run }: { v: View; run: Run }) {
  const { open, show } = useSecret()
  const [unlocked, unlock] = useState(false)
  const [sent, setSent] = useState(false)
  useEffect(() => {
    unlock(false)
    if (!open) return
    const id = setTimeout(
      () => unlock(true),
      matchMedia('(prefers-reduced-motion: reduce)').matches ? 320 : 550,
    )
    return () => clearTimeout(id)
  }, [open])
  const p = v.players.find((p) => p.id === v.me)!
  const r = v.round!
  if (r.ready.includes(v.me))
    return (
      <div className="center stack waitingCards">
        <span className="readySeal">
          <Check size={44} />
        </span>
        <h2>Carte mémorisée !</h2>
        <p>En attente des autres joueurs…</p>
        <div className="readyPlayers">
          {v.players
            .filter((p) => r.alive.includes(p.id))
            .map((p) => (
              <span key={p.id} title={p.name} className={r.ready.includes(p.id) ? 'ready' : ''}>
                <Avatar color={p.color} size={46} />
                {r.ready.includes(p.id) && <Check size={16} />}
              </span>
            ))}
        </div>
        <strong role="status">
          {r.ready.length} / {r.alive.length} prêts
        </strong>
      </div>
    )
  function reveal() {
    void sound('reveal')
    show(true)
  }
  const word = v.card || 'Mister White'
  return (
    <div className="deal stack center">
      <small>
        {v.code ? 'Ta carte secrète' : 'Carte ' + (r.ready.length + 1) + ' / ' + r.alive.length}
      </small>
      <h2>
        <Avatar color={p.color} size={52} />{' '}
        <span>
          {v.code || open ? 'À toi, ' : 'Passe l’appareil à '}
          {p.name}
        </span>
      </h2>
      <div className={'card ' + (open ? 'shown' : '')}>
        <button
          type="button"
          className="cardBack"
          onClick={reveal}
          aria-label="Retourner la carte"
          data-quiet
          disabled={open || sent}
          aria-hidden={open}
        >
          <Filigree />
          <span className="emblem" aria-hidden>
            <span>?</span>
          </span>
          <span>
            <LockKeyhole size={15} /> À l’abri des regards
          </span>
        </button>
        {open && (
          <div className="cardFace" role="status">
            <Filigree />
            {v.card ? <KeyRound size={36} /> : <VenetianMask size={40} />}
            <small>{v.card ? 'Ton mot' : 'Ton rôle'}</small>
            <h2 className={word.length > 22 ? 'longWord' : ''}>{word}</h2>
            <span className="separator">
              <Sparkle fill="currentColor" size={15} />
            </span>
            <p>{v.card ? 'Garde-le pour toi.' : 'Bluffe pour passer inaperçu.'}</p>
          </div>
        )}
      </div>
      {open ? (
        <button
          className="primary"
          disabled={!unlocked || sent}
          onClick={() => {
            unlock(false)
            setSent(true)
            show(false)
            run({ type: 'ready' })
          }}
        >
          <EyeOff /> Masquer et continuer
        </button>
      ) : (
        <button className="primary" disabled={sent} onClick={reveal} data-quiet>
          <Eye /> Voir ma carte
        </button>
      )}
    </div>
  )
}
