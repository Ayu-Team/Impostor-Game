import { useEffect, useState } from 'react'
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
  ScrollText,
} from 'lucide-react'
import '@fontsource/lilita-one/latin-400.css'
import '@fontsource/nunito/latin-700.css'
import '@fontsource/nunito/latin-900.css'
import './style.css'
import './stage.css'
import { Title, Scene } from './Stage'
import { sound, setMuted } from './sound'
import {
  defaults,
  validProfile,
  normalize,
  type Book,
  type Profile,
  type Player,
} from '../shared/game'
import { useGame, useRooms } from './useGame'
import { Master } from './Flow'
import { Round } from './Round'
import { Avatar, Choice, Costumes, Identity, Modal, Rules } from './ui'
import { Directory, Roster, ConfirmBan, Waiting, Away } from './Salon'
import { GameOptions } from './GameOptions'
import { MasterWords } from './MasterWords'

const invite = new URLSearchParams(location.search).get('salon')?.toUpperCase().slice(0, 5) ?? ''
import { saved, readJson } from './storage'
const old = readJson<Profile>('profil')
const initial: Profile =
  old && validProfile(old)
    ? old
    : {
        name: '',
        color: Math.floor(Math.random() * 8),
      }
function App({ book }: { book: Book }) {
  const [profile, setProfile] = useState(initial)
  const [edit, update] = useState(initial)
  const [screen, navigate] = useState<'home' | 'local' | 'online'>(invite ? 'online' : 'home')
  const [modal, open] = useState('')
  const [mute, silence] = useState(saved('mute') === 'yes')
  const [names, setNames] = useState([initial.name, '', ''])
  const [costumes, dress] = useState(Array.from({ length: 8 }, (_, i) => (i + initial.color) % 8))
  const [dressing, pick] = useState(0)
  function swap(i: number, color: number) {
    const other = costumes.indexOf(color)
    dress(costumes.map((c, j) => (j === i ? color : j === other ? costumes[i] : c)))
  }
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
    if (phase === 'end' && v?.round?.winner) void sound('victory')
    if (phase === 'deal' || phase === 'vote' || phase === 'guess') void sound(phase)
    close()
  }, [phase, v?.code, v?.waiting])
  useEffect(() => {
    if (modal === 'masterWords' && v?.settings.master !== v?.me) close()
  }, [modal, v?.settings.master, v?.me])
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
    saved('profil', JSON.stringify(p))
    if (profile.color !== p.color) swap(0, p.color)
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
      {!config.master && customCount > 0 && (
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
        {host && v?.code && (phase || v.waiting) && (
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
          data-quiet
          aria-label={mute ? 'Activer le son' : 'Couper le son'}
          onClick={() => {
            setMuted(!mute)
            silence(!mute)
            if (mute) void sound('turn')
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
      <header className="modeTitle">
        <span>
          <UsersRound />
        </span>
        <div>
          <small>Sur un seul appareil</small>
          <h2>Partie locale</h2>
        </div>
      </header>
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
            <button
              className="dress"
              aria-label={'Personnage du joueur ' + (i + 1)}
              onClick={() => {
                pick(i)
                open('costume')
              }}
            >
              <Avatar color={costumes[i]} />
              <Pencil size={14} />
            </button>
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
      <button className="optionsBtn" onClick={options}>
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
          createLocal(list, costumes, settings)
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
      <header className="modeTitle">
        <span>
          <Globe2 />
        </span>
        <div>
          <small>3 à 8 joueurs</small>
          <h2>Partie en ligne</h2>
        </div>
      </header>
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
  const readyCount = v?.players.filter((p) => !p.away && p.id !== config.master).length ?? 0
  const masterOffline =
    !!config.master && !v?.players.some((p) => p.id === config.master && !p.away)
  const inGame = !!v?.code && !!phase && phase !== 'end'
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
      {config.master && <p>Mots personnalisés du MJ uniquement</p>}
      {config.master === v.me && (
        <button onClick={() => open('masterWords')}>
          <ScrollText /> Préparer mes mots
        </button>
      )}
      {!host && !config.master && config.categories.length > 0 && (
        <p>{config.categories.join(' · ')}</p>
      )}
      {host ? (
        <button
          className="primary"
          disabled={masterOffline || readyCount < required}
          onClick={() => run({ type: 'start' })}
        >
          {masterOffline
            ? 'Choisis un MJ connecté'
            : config.master && readyCount < required
              ? 'Il faut un MJ et ' + required + ' joueurs minimum'
              : readyCount < required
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
        if ((e.target as Element).closest('button:not([data-quiet]), summary')) void sound('tap')
      }}
    >
      <Scene home={home} />
      {toolbar}
      {!home && (
        <div className="brand">
          <Title />
        </div>
      )}
      {home ? (
        <>
          <div className="hero">
            <Title />
            <div className="tagline">
              Un mot secret. <em>Qui bluffe ?</em>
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
        <section
          className="panel"
          data-scene={phase ?? (v?.code ? 'lobby' : screen)}
          key={phase || v?.code || screen}
        >
          {!v?.waiting && v?.players.some((p) => p.away) && <Away v={v} offset={offset} />}
          {v?.reveal && inGame && v.settings.master === v.me && <Master v={v} />}
          {v?.waiting ? (
            <Waiting v={v} run={run} />
          ) : v?.round ? (
            !status && <Round v={v} run={run} offset={offset} />
          ) : v?.code ? (
            lobby
          ) : online ? (
            remote
          ) : (
            local
          )}
          {inGame && (
            <button className="flowFooter" onClick={() => open('back')}>
              Retour au salon
            </button>
          )}
          {v?.waiting && host && (
            <button className="flowFooter" onClick={() => open('stop')}>
              Ramener tout le monde au salon
            </button>
          )}
        </section>
      )}
      {modal === 'costume' && (
        <Modal title={names[dressing].trim() || 'Joueur ' + (dressing + 1)} close={close}>
          <p>Choisis ton personnage. Si un autre joueur l’a déjà, vous échangerez vos costumes.</p>
          <Costumes
            value={costumes[dressing]}
            choose={(color) => {
              swap(dressing, color)
              close()
            }}
          />
        </Modal>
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
            players={v?.players}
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
      {modal === 'masterWords' && v?.code && v.settings.master === v.me && !phase && !v.waiting && (
        <Modal title="Mes mots personnalisés" close={close}>
          <MasterWords key={String(v.settings.near)} v={v} close={close} />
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
      {modal === 'back' && (
        <Modal title="Retour au salon" close={close}>
          <p>Ton départ peut mettre fin à la partie.</p>
          <button
            className="primary"
            onClick={() => {
              run({ type: 'back' })
              close()
            }}
          >
            Quitter la partie seul
          </button>
          {host && <button onClick={() => open('stop')}>Ramener tout le monde au salon</button>}
          <button onClick={close}>Rester</button>
        </Modal>
      )}
      {modal === 'stop' && (
        <Modal title="Arrêter la partie ?" close={close}>
          <p>Aucun point ne sera attribué. Les scores précédents seront conservés.</p>
          <button
            className="primary"
            onClick={() => {
              run({ type: 'lobby' })
              close()
            }}
          >
            Ramener tout le monde au salon
          </button>
          <button onClick={close}>Annuler</button>
        </Modal>
      )}
      {modal === 'leave' && (
        <Modal title="Quitter la partie ?" close={close}>
          <p>
            {phase && phase !== 'end'
              ? v?.code
                ? 'Ton départ peut mettre fin à la partie. Tu quitteras aussi le salon.'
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
              Après 10 secondes de coupure, tu pourras demander à revenir si la partie continue.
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
