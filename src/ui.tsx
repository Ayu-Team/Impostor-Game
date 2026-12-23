import { useEffect, useRef, type ReactNode } from 'react'
import { X, Eye, Lightbulb, Vote, Trophy, Timer, Minus, Plus } from 'lucide-react'
import { palette, type Settings, type Profile, type Player } from '../shared/game'
import { Avatar } from './Avatar'

export { Avatar }

export function Person({ p, children }: { p: Player; children?: ReactNode }) {
  return (
    <div className="person">
      <Avatar color={p.color} />
      <b>{p.name}</b>
      {children}
    </div>
  )
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      aria-label={title}
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="panel stack">
        <div className="row">
          <h2>{title}</h2>
          <button className="icon" aria-label="Fermer" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
const animals = ['Ours', 'Chat', 'Lapin', 'Poussin', 'Requin', 'Axolotl', 'Grenouille', 'Renard']
export function Costumes({ value, choose }: { value: number; choose: (i: number) => void }) {
  return (
    <div className="colors" role="group" aria-label="Choisis ton personnage">
      {palette.map((color, i) => (
        <button
          key={color}
          type="button"
          aria-label={animals[i]}
          title={animals[i]}
          aria-pressed={i === value}
          onClick={() => choose(i)}
        >
          <Avatar color={i} size={44} />
        </button>
      ))}
    </div>
  )
}
export function Identity({ profile, update }: { profile: Profile; update: (p: Profile) => void }) {
  return (
    <div className="stack">
      <label>
        Ton pseudo
        <div className="row">
          <Avatar key={profile.color} color={profile.color} size={56} />
          <input
            autoComplete="nickname"
            value={profile.name}
            placeholder="Ton pseudo"
            maxLength={16}
            onChange={(e) => update({ ...profile, name: e.target.value })}
          />
        </div>
      </label>
      <Costumes value={profile.color} choose={(color) => update({ ...profile, color })} />
    </div>
  )
}
export function Rules() {
  return (
    <div className="stack rules">
      {[
        [
          Eye,
          'Découvre ta carte',
          'Tout le monde reçoit le même mot, sauf l’imposteur. Il reçoit un mot proche ou aucun mot. Garde ta carte secrète !',
        ],
        [
          Eye,
          'Mister White',
          'Il ne reçoit aucun mot. Il peut remplacer l’imposteur ou jouer en plus à partir de quatre joueurs.',
        ],
        [
          Lightbulb,
          'Donne un seul indice',
          'Choisis un mot qui prouve que tu connais le secret sans le dévoiler. Écoute les autres et repère qui bluffe.',
        ],
        [
          Timer,
          'Choisis ton rythme',
          'En mode chrono, chacun joue à son tour. Attendez un tour complet avant le premier vote. En mode libre, parlez et demandez un vote à tout moment.',
        ],
        [
          Vote,
          'Démasque l’imposteur',
          'La majorité absolue doit demander un vote. Le suspect en tête est éliminé, sauf en cas d’égalité ou si les abstentions atteignent son score. Seuls les joueurs encore en jeu votent.',
        ],
        [
          Trophy,
          'Gagne la manche',
          'Chaque intrus éliminé a un essai pour deviner le mot et gagner. Si tous les intrus échouent, le groupe gagne. À deux survivants, les intrus encore en jeu gagnent.',
        ],
      ].map(([Icon, title, desc]) => (
        <div key={String(title)}>
          <Icon />
          <div>
            <strong>{String(title)}</strong>
            <p>{String(desc)}</p>
          </div>
        </div>
      ))}
    </div>
  )
}
export function Choice({
  options,
  index,
  select,
}: {
  options: string[]
  index: number
  select: (i: number) => void
}) {
  return (
    <div className="choice">
      {options.map((name, i) => (
        <button type="button" key={i} aria-pressed={index === i} onClick={() => select(i)}>
          {name}
        </button>
      ))}
    </div>
  )
}
export function Options({
  settings: s,
  change,
  online,
  capacity,
}: {
  settings: Settings
  change: (s: Settings) => void
  online: boolean
  capacity: number
}) {
  const set = (val: Partial<Settings>) => change({ ...s, ...val })
  const times = (key: 'seconds' | 'poll', list: number[]) => (
    <Choice
      options={list.map((t) => t + ' s')}
      index={list.indexOf(s[key])}
      select={(i) => set({ [key]: list[i] })}
    />
  )
  return (
    <>
      <div>
        Variante
        <Choice
          options={['Mot proche', 'Sans mot']}
          index={+!s.near}
          select={(i) => set({ near: !i, white: false })}
        />
      </div>
      <div className="roleOption">
        {s.near ? (
          <label className="include">
            <input
              type="checkbox"
              checked={s.white}
              disabled={capacity < 4}
              onChange={() => set({ white: !s.white })}
            />{' '}
            Ajouter Mister White
          </label>
        ) : (
          <strong>Mister White seul</strong>
        )}
        <p>
          {s.near
            ? 'Dès 4 joueurs, un second intrus joue sans mot.'
            : 'À la place de l’imposteur, un joueur ne reçoit aucun mot.'}{' '}
          Une fois éliminé, il peut gagner en devinant le mot du groupe.
        </p>
      </div>
      {online && (
        <div>
          Indices
          <Choice
            options={['Écrit', 'Vocal externe']}
            index={+!s.written}
            select={(i) => set({ written: !i })}
          />
        </div>
      )}
      <div>
        Rythme
        <Choice
          options={['Chronométré', 'Libre']}
          index={+!s.timed}
          select={(i) => set({ timed: !i })}
        />
      </div>
      {s.timed && (
        <>
          <div>Durée d’un indice{times('seconds', [15, 30, 45, 60])}</div>
          {online && <div>Durée du vote{times('poll', [30, 45, 60, 90])}</div>}
        </>
      )}
      <div>
        Scores
        <Choice
          options={['Activés', 'Désactivés']}
          index={+!s.scoring}
          select={(i) => set({ scoring: !i })}
        />
      </div>
      {s.scoring &&
        ['Victoire du groupe', 'Bonus du dernier vote', 'Imposteur en jeu', 'Mot deviné'].map(
          (name, i) => {
            const adjust = (by: number) =>
              set({ points: s.points.map((v, j) => (j === i ? v + by : v)) })
            return !online && i === 1 ? null : (
              <div className="row" key={name}>
                <span className="grow">{name}</span>
                <button
                  aria-label={'Diminuer ' + name}
                  className="icon"
                  disabled={!s.points[i]}
                  onClick={() => adjust(-1)}
                >
                  <Minus />
                </button>
                {s.points[i]}
                <button
                  aria-label={'Augmenter ' + name}
                  className="icon"
                  disabled={s.points[i] === 10}
                  onClick={() => adjust(1)}
                >
                  <Plus />
                </button>
              </div>
            )
          },
        )}
    </>
  )
}
