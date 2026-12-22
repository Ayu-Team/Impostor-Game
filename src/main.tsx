import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { QRCodeSVG } from 'qrcode.react'
import {
  UsersRound,
  Globe2,
  Volume2,
  VolumeX,
  BookOpen,
  Pencil,
  ArrowLeft,
  Plus,
  Minus,
  SlidersHorizontal,
  LogIn,
  Copy,
  Share2,
  Shield,
  WifiOff,
  ChevronRight,
  Clock3,
} from 'lucide-react'
import '@fontsource/lilita-one/latin-400.css'
import '@fontsource/nunito/latin-700.css'
import '@fontsource/nunito/latin-900.css'
import './style.css'
import {
  defaults,
  validProfile,
  normalize,
  type Book,
  type Profile,
  type Player,
} from '../shared/game'
import { useGame, useRooms } from './useGame'
import { Round } from './Round'
import { Avatar, Choice, Identity, Modal, Rules } from './ui'
import { Directory, Roster, ConfirmBan, Waiting, Away } from './Salon'
import { GameOptions } from './GameOptions'

const invite = new URLSearchParams(location.search).get('salon')?.toUpperCase().slice(0, 5) ?? ''
const initial: Profile = JSON.parse(localStorage.getItem('profil') || 'null') ?? {
  name: '',
  color: Math.floor(Math.random() * 8),
}
let context: AudioContext | undefined
function play(win = false) {
  if (localStorage.getItem('mute') === 'yes' || !window.AudioContext) return
  const ctx = (context ??= new AudioContext())
  if (ctx.state === 'suspended') void ctx.resume()
  ;(win ? [392, 494, 587, 784] : [520, 680]).forEach((hz, i) => {
    const o = ctx.createOscillator(),
      g = ctx.createGain(),
      t = ctx.currentTime + i * (win ? 0.13 : 0.052)
    o.frequency.value = hz
    o.type = 'sine'
    g.gain.setValueAtTime(0.055, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + (win ? 0.55 : 0.14))
    o.connect(g).connect(ctx.destination)
    o.start(t)
    o.stop(t + 0.6)
  })
}
function App({ book }: { book: Book }) {
  const [profile, setProfile] = useState(initial)
  const [edit, update] = useState(initial)
  const [screen, navigate] = useState<'home' | 'local' | 'online'>(invite ? 'online' : 'home')
  const [modal, open] = useState('')
  const [mute, silence] = useState(localStorage.getItem('mute') === 'yes')
  const [names, setNames] = useState([initial.name, '', ''])
  const [settings, configure] = useState(defaults(book))
  const [capacity, limit] = useState(8)
  const [target, selectPlayer] = useState<Player>()
  function ban(p: Player) {
    selectPlayer(p)
    open('ban')
  }
  const [join, mode] = useState(!!invite)
  const [password, secret] = useState(''),
    [code, setCode] = useState(invite)
  const {
    view: v,
    recent,
    returnToRoom,
    run,
    leave,
    connect,
    createLocal,
    status,
    notice,
    message,
    offset,
  } = useGame(book)
  const home = !v && screen === 'home',
    online = v ? !!v.code : screen === 'online'
  const directory = useRooms(screen === 'online' && join && !v && !status)
  const close = () => open('')
  const url = location.origin + '/?salon=' + v?.code
  const host = v?.players[0].id === v?.me
  const phase = v?.round?.phase
  useEffect(() => {
    if (phase === 'end') play(true)
    if (phase === 'deal' || phase === 'vote' || phase === 'guess') play()
    close()
  }, [phase, v?.code, v?.waiting])
  function quit() {
    leave(true)
    close()
    navigate('home')
    secret('')
    setCode('')
    mode(false)
    history.replaceState(null, '', '/')
  }
  function save() {
    const p = { ...edit, name: edit.name.trim() }
    if (!validProfile(p)) {
      message('Pseudo invalide. Utilise 1 à 16 lettres ou chiffres.')
      return false
    }
    localStorage.setItem('profil', JSON.stringify(p))
    setProfile(p)
    update(p)
    setNames([p.name, ...names.slice(1)])
    return p
  }
  function options() {
    open('options')
  }
  const config = v?.code ? v.settings : settings
  const customCount = v?.code ? v.customCount : settings.customPairs.length
  const configText = (
    <p className="sub">
      {config.white ? 'Imposteur + Mister White' : config.near ? 'Mot proche' : 'Mister White'} ·{' '}
      {config.timed ? config.seconds + ' s' : 'Libre'} ·{' '}
      {online ? (config.written ? 'Écrit' : 'Vocal externe') : 'Oral'}
      {customCount > 0 && (
        <>
          <br />
          {config.categories.length ? 'Avec' : 'Uniquement'} {customCount}{' '}
          {customCount === 1 ? 'paire personnalisée' : 'paires personnalisées'}
        </>
      )}
    </p>
  )
  const toolbar = (
    <div className="toolbar">
      {home ? (
        <button
          className="profile glass"
          onClick={() => {
            update(profile)
            open('profile')
          }}
        >
          <Avatar color={profile.color} size={42} />
          <span>{profile.name || 'Mon profil'}</span>
          <Pencil size={16} />
        </button>
      ) : (
        <button
          className="icon glass"
          aria-label="Retour"
          onClick={() => (v ? open('leave') : quit())}
        >
          <ArrowLeft />
        </button>
      )}
      <div className="row">
        {host && v?.code && phase && (
          <button
            className="icon glass"
            aria-label="Gérer les joueurs"
            onClick={() => open('manage')}
          >
            <Shield />
          </button>
        )}
        <button
          className="icon glass"
          aria-label={mute ? 'Activer le son' : 'Couper le son'}
          onClick={() => {
            localStorage.setItem('mute', mute ? 'no' : 'yes')
            silence(!mute)
            if (mute) play()
          }}
        >
          {mute ? <VolumeX /> : <Volume2 />}
        </button>
        <button className="glass rulesBtn" aria-label="Règles du jeu" onClick={() => open('rules')}>
          <BookOpen />
          <span>Règles du jeu</span>
        </button>
      </div>
    </div>
  )
  const local = (
    <div className="stack">
      <small>Sur un seul appareil</small>
      <h2>Partie locale</h2>
      <div className="row">
        <strong className="grow">{names.length} joueurs</strong>
        <button
          className="icon"
          aria-label="Retirer un joueur"
          disabled={names.length <= (settings.white ? 4 : 3)}
          onClick={() => setNames(names.slice(0, -1))}
        >
          <Minus />
        </button>
        <button
          className="icon"
          aria-label="Ajouter un joueur"
          disabled={names.length >= 8}
          onClick={() => setNames([...names, ''])}
        >
          <Plus />
        </button>
      </div>
      <div className="stack tight">
        {names.map((name, i) => (
          <div className="row" key={i}>
            <Avatar color={(i + profile.color) % 8} />
            <input
              aria-label={'Joueur ' + (i + 1)}
              placeholder={'Joueur ' + (i + 1)}
              maxLength={16}
              value={name}
              onChange={(e) => setNames(names.map((n, j) => (j === i ? e.target.value : n)))}
            />
          </div>
        ))}
      </div>
      <button onClick={options}>
        <SlidersHorizontal />
        Options de partie
      </button>
      {configText}
      <button
        className="primary"
        onClick={() => {
          const list = names.map((name, i) => name.trim() || 'Joueur ' + (i + 1))
          if (new Set(list.map(normalize)).size !== list.length)
            return message('Choisis des pseudos différents.')
          createLocal(list, profile.color, settings)
        }}
      >
        Distribuer les cartes <ChevronRight />
      </button>
    </div>
  )
  function enterRoom(salon = code, pass = password) {
    const p = save()
    if (p)
      connect({
        profile: p,
        password: pass,
        capacity,
        code: salon.trim().toUpperCase(),
        mode: join ? 'join' : 'create',
      })
  }
  const remote = (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        enterRoom()
      }}
    >
      <small>3 à 8 joueurs</small>
      <h2>Partie en ligne</h2>
      {recent && (
        <button type="button" className="secondary" onClick={returnToRoom}>
          Revenir au salon {recent.code}
        </button>
      )}
      <Choice
        options={['Créer un salon', 'Rejoindre']}
        index={+join}
        select={(i) => {
          mode(!!i)
          secret('')
        }}
      />
      <Identity profile={edit} update={update} />
      {!join ? (
        <div>
          Nombre maximal de joueurs
          <Choice
            options={['3', '4', '5', '6', '7', '8']}
            index={capacity - 3}
            select={(i) => limit(i + 3)}
          />
        </div>
      ) : (
        <Directory
          {...directory}
          choose={(r) => {
            setCode(r.code)
            secret('')
            if (!r.locked && edit.name.trim()) enterRoom(r.code, '')
            else if (!edit.name.trim())
              document.querySelector<HTMLInputElement>('[autocomplete=nickname]')?.focus()
            else document.querySelector<HTMLInputElement>('input[type=password]')?.focus()
          }}
        />
      )}
      {join && (
        <label>
          Code du salon
          <input
            required
            placeholder="ABCDE"
            autoComplete="off"
            maxLength={5}
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
          />
        </label>
      )}
      <label>
        Mot de passe{' '}
        <span className="muted">
          {join && directory.rooms?.some((r) => r.code === code && r.locked)
            ? '(requis)'
            : '(facultatif)'}
        </span>
        <input
          type="password"
          autoComplete="off"
          placeholder="••••••"
          maxLength={48}
          value={password}
          onChange={(e) => secret(e.target.value)}
        />
      </label>
      <button className="primary" disabled={!!status}>
        {join ? <LogIn /> : <Plus />}
        {join ? 'Rejoindre le salon' : 'Créer le salon'}
      </button>
    </form>
  )
  const readyCount = v?.players.filter((p) => !p.away).length ?? 0
  const required = config.white ? 4 : 3
  const lobby = v && (
    <div className="stack">
      <small>
        Salon · {v.players.length} / {v.capacity} joueurs
      </small>
      <div className="row">
        <h2 className="code">{v.code}</h2>
        <button onClick={() => open('invite')}>
          <Share2 />
          Inviter
        </button>
      </div>
      <Roster view={v} ban={ban} />
      {host && (
        <button onClick={options}>
          <SlidersHorizontal />
          Options de partie
        </button>
      )}
      {configText}
      {!host && config.categories.length > 0 && <p>{config.categories.join(' · ')}</p>}
      {host ? (
        <button
          className="primary"
          disabled={readyCount < required}
          onClick={() => run({ type: 'start' })}
        >
          {readyCount < required
            ? 'En attente de joueurs · ' + readyCount + '/' + required
            : 'Lancer la partie'}
        </button>
      ) : (
        <p>L’hôte lancera la partie.</p>
      )}
    </div>
  )
  return (
    <main
      className={home ? 'home' : 'inside'}
      onClickCapture={(e) => {
        if ((e.target as Element).closest('button')) play()
      }}
    >
      {toolbar}
      {home ? (
        <>
          <div className="art" />
          <div className="hero">
            <h1 aria-label="L’Imposteur">
              {Array.from('L’IMPOSTEUR').map((l, i) => (
                <span
                  key={i}
                  style={{ '--n': Math.abs(i - 5) ** 2, '--a': i - 5 } as React.CSSProperties}
                >
                  {l}
                </span>
              ))}
            </h1>
            <div className="tagline">
              Un mot secret. <em>Un intrus.</em>
            </div>
          </div>
          <div className="menu">
            <div className="actions">
              <button
                className="primary"
                onClick={() => {
                  update(profile)
                  navigate('online')
                }}
              >
                <Globe2 />
                Jouer en ligne
              </button>
              <button className="secondary" onClick={() => navigate('local')}>
                <UsersRound />
                Jouer en local
              </button>
            </div>
            <div className="meta">
              <UsersRound />3 à 8 joueurs
              <i />
              <Clock3 />
              10 à 20 min
            </div>
          </div>
        </>
      ) : (
        <section className="panel" key={phase || v?.code || screen}>
          {v?.players.some((p) => p.away) && <Away v={v} offset={offset} />}
          {v?.waiting ? (
            <Waiting v={v} />
          ) : v?.round ? (
            <Round v={v} run={run} offset={offset} />
          ) : v?.code ? (
            lobby
          ) : online ? (
            remote
          ) : (
            local
          )}
        </section>
      )}
      {modal === 'profile' && (
        <Modal title="Mon profil" close={close}>
          <Identity profile={edit} update={update} />
          <button
            className="primary"
            onClick={() => {
              if (save()) close()
            }}
          >
            Enregistrer
          </button>
          {notice && (
            <div className="dialogNotice" role="alert">
              {notice}
            </div>
          )}
        </Modal>
      )}
      {modal === 'rules' && (
        <Modal title="Règles du jeu" close={close}>
          <Rules />
        </Modal>
      )}
      {modal === 'options' && (
        <Modal title="Options de partie" close={close}>
          <GameOptions
            capacity={v?.code ? v.capacity : names.length}
            book={book}
            initial={config}
            online={online}
            apply={(draft) => {
              if (v?.code) run({ type: 'settings', settings: draft })
              else configure(draft)
              close()
            }}
          />
        </Modal>
      )}
      {modal === 'invite' && (
        <Modal title="Inviter des amis" close={close}>
          <div className="center stack">
            <h2 className="code">{v?.code}</h2>
            {['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) ? (
              <p>
                Pour inviter un téléphone, ouvre le jeu avec l’adresse réseau du serveur à la place
                de localhost.
              </p>
            ) : (
              <QRCodeSVG value={url} size={192} marginSize={3} />
            )}
            <input readOnly value={url} onFocus={(e) => e.target.select()} />
            <button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(url)
                  message('Lien copié !')
                } catch {
                  message('Sélectionne le lien pour le copier.')
                }
              }}
            >
              <Copy />
              Copier le lien
            </button>
            {notice && (
              <div className="dialogNotice" role="alert">
                {notice}
              </div>
            )}
          </div>
        </Modal>
      )}
      {modal === 'manage' && v && host && (
        <Modal title="Gérer les joueurs" close={close}>
          <Roster view={v} ban={ban} />
        </Modal>
      )}
      {modal === 'ban' && target && v && host && <ConfirmBan p={target} run={run} close={close} />}
      {modal === 'leave' && (
        <Modal title="Quitter la partie ?" close={close}>
          <p>
            {phase && phase !== 'end'
              ? v?.code
                ? 'La manche continue si possible. Tu as 10 secondes pour reprendre ta place dans « Jouer en ligne ».'
                : 'La partie locale sera perdue.'
              : 'Tu quitteras le salon et perdras ton score.'}
          </p>
          <button className="primary" onClick={quit}>
            Quitter
          </button>
          <button onClick={close}>Rester</button>
        </Modal>
      )}
      {status && (
        <div className="overlay">
          <div className="panel center stack">
            <WifiOff size={48} />
            <h2>{status}</h2>
            <p>
              Après 10 secondes d’absence, tu rejoindras la prochaine manche si une place reste
              libre.
            </p>
            <button onClick={quit}>Annuler</button>
          </div>
        </div>
      )}
      {notice && !modal && (
        <div className="toast" role="alert">
          {notice}
        </div>
      )}
    </main>
  )
}
const root = createRoot(document.getElementById('root')!)
fetch('/data/mots.json')
  .then((r) => r.json())
  .then((book) => root.render(<App book={book} />))
  .catch(() =>
    root.render(
      <button onClick={() => location.reload()}>Chargement impossible. Réessayer</button>,
    ),
  )
