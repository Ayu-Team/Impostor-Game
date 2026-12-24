import { useEffect, useState } from 'react'
import {
  ScrollText,
  Ban,
  Clock3,
  Crown,
  LockKeyhole,
  LogIn,
  UsersRound,
  WifiOff,
} from 'lucide-react'
import type { Listing, Player, View } from '../shared/game'
import { Person, Modal } from './ui'
import type { Run } from './useGame'

export function Directory({
  rooms,
  failed,
  choose,
}: {
  rooms: Listing[] | null
  failed: boolean
  choose: (room: Listing) => void
}) {
  return (
    <section className="directory stack tight">
      <strong>Salons disponibles</strong>
      {failed ? (
        <p>Liste indisponible. Reconnexion…</p>
      ) : !rooms ? (
        <p>Recherche des salons…</p>
      ) : !rooms.length ? (
        <p>Aucun salon pour le moment. Crée le premier !</p>
      ) : (
        <div className="roomList stack tight">
          {rooms.map((r) => {
            const full = r.count >= r.capacity
            return (
              <button
                type="button"
                className="roomItem"
                disabled={full && !r.playing}
                key={r.code}
                onClick={() => choose(r)}
                aria-label={'Rejoindre le salon de ' + r.host + ' ' + r.code}
              >
                {r.locked ? <LockKeyhole /> : <UsersRound />}
                <span className="grow">
                  <b>
                    {r.host} · {r.code}
                  </b>
                  <span>
                    {full
                      ? 'Complet'
                      : r.playing
                        ? 'En cours · prochaine manche'
                        : r.locked
                          ? 'Mot de passe'
                          : 'Ouvert'}
                  </span>
                </span>
                {r.count}/{r.capacity}
                {!full && <LogIn size={17} />}
              </button>
            )
          })}
        </div>
      )}
    </section>
  )
}

export function Roster({ view, ban }: { view: View; ban: (p: Player) => void }) {
  return (
    <div className="stack tight">
      {view.players.map((p, i) => (
        <Person p={p} key={p.id}>
          {p.id === view.me && 'Toi'}
          {view.settings.master === p.id && (
            <span className="gold" title="Maître du jeu">
              <ScrollText size={17} /> MJ
            </span>
          )}
          {!i && <Crown className="gold" size={19} />}
          {p.away ? (
            <WifiOff size={20} />
          ) : (
            p.waiting && <Clock3 size={20} aria-label="En attente" />
          )}
          {i > 0 && view.players[0].id === view.me && (
            <button className="ban" aria-label={'Bannir ' + p.name} onClick={() => ban(p)}>
              <Ban size={18} />
            </button>
          )}
        </Person>
      ))}
    </div>
  )
}

export function ConfirmBan({ p, run, close }: { p: Player; run: Run; close: () => void }) {
  return (
    <Modal title={'Bannir ' + p.name + ' ?'} close={close}>
      <p>
        Ce joueur sera exclu pour toute la durée du salon. Son pseudo et ce navigateur ne pourront
        plus rejoindre ce salon.
      </p>
      <button
        className="primary"
        onClick={() => {
          run({ type: 'ban', value: p.id })
          close()
        }}
      >
        Confirmer le bannissement
      </button>
      <button onClick={close}>Annuler</button>
    </Modal>
  )
}

export function Waiting({ v, run }: { v: View; run: Run }) {
  return (
    <div className="center stack">
      <Clock3 size={52} className="gold" />
      <small>Salon {v.code}</small>
      <h2>Partie en cours</h2>
      {v.returnState === 'eligible' && (
        <button className="primary" onClick={() => run({ type: 'return' })}>
          Rejoindre la partie
        </button>
      )}
      {v.returnState === 'pending' && <strong>Demande de retour en attente…</strong>}
      {v.returnState === 'refused' && <strong>Retour refusé pour cette manche.</strong>}
      <b>En attente de la prochaine manche</b>
      <p>
        La partie est déjà en cours. Ta place est réservée. Tu rejoindras automatiquement le groupe
        dès la fin de la manche.
      </p>
      <strong>
        {v.players.length} / {v.capacity} joueurs
      </strong>
    </div>
  )
}

export function Away({ v, offset }: { v: View; offset: number }) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(t)
  }, [])
  return (
    <div className="away" role="status">
      {v.players
        .filter((p) => p.away)
        .map((p) => (
          <div key={p.id}>
            <WifiOff size={15} /> <b>{p.name}</b> · Reconnexion…{' '}
            {Math.max(0, Math.ceil((p.away! - offset - now) / 1000))} s
          </div>
        ))}
    </div>
  )
}
