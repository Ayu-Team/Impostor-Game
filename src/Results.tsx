import { useEffect, useRef } from 'react'
import { RotateCcw, Sparkle, Star } from 'lucide-react'
import type { View } from '../shared/game'
import { Avatar } from './ui'
import type { Run } from './useGame'
import './results.css'

function Confetti() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!
    const ctx = canvas.getContext('2d')
    const reduce = matchMedia('(prefers-reduced-motion: reduce)')
    if (!ctx || reduce.matches) return
    const width = (canvas.width = window.innerWidth),
      height = (canvas.height = window.innerHeight)
    const colors = ['#ffdb54', '#ff708a', '#a383ff', '#fff5d5', '#59e5ca']
    // Deux gerbes latérales. Les rubans tournent, ralentissent et retombent.
    const pieces = Array.from({ length: Math.min(96, Math.ceil(width / 7)) }, (_, i) => {
      const side = i % 2 === 0 ? 1 : -1
      return {
        x: side === 1 ? 0 : width,
        y: height * 0.64,
        vx: side * width * (0.12 + Math.random() * 0.54),
        vy: -height * (0.84 + Math.random() * 0.92),
        spin: 5 + Math.random() * 11,
        color: colors[i % colors.length],
      }
    })
    let id = 0
    const start = performance.now()
    const frame = (now: number) => {
      ctx.clearRect(0, 0, width, height)
      if (reduce.matches || document.hidden || now - start > 3100) return
      const t = (now - start) / 1000
      for (const p of pieces) {
        const x = p.x + (p.vx * (1 - Math.exp(-1.25 * t))) / 1.25 + 10 * Math.sin(t * p.spin)
        const y = p.y + p.vy * t + height * 0.76 * t * t
        if (y > height + 14) continue
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(p.spin * t * 0.55)
        ctx.fillStyle = p.color
        ctx.globalAlpha = Math.min(0.94, Math.max(0, 2.7 - t))
        ctx.fillRect(-3, -6, 6 * Math.cos(p.spin * t), 12)
        ctx.restore()
      }
      id = requestAnimationFrame(frame)
    }
    id = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(id)
  }, [])
  return <canvas aria-hidden ref={ref} className="confetti" />
}

function Trophy() {
  return (
    <span aria-hidden className="trophy">
      <Sparkle size={22} fill="currentColor" />
      <Star size={16} fill="currentColor" />
      <svg
        viewBox="0 0 120 102"
        width="100"
        height="85"
        fill="none"
        stroke="#351441"
        style={{ strokeWidth: 4 }}
        strokeLinejoin="round"
      >
        <defs>
          <linearGradient id="cup">
            <stop stopColor="#f19524" />
            <stop offset=".23" stopColor="#ffde4f" />
            <stop offset=".31" stopColor="#fff59b" />
            <stop offset=".5" stopColor="#ffdc40" />
            <stop offset=".86" stopColor="#f79719" />
            <stop offset="1" stopColor="#ffca2a" />
          </linearGradient>
        </defs>
        <g fill="url(#cup)">
          <path
            fillRule="evenodd"
            d="M37 18H9Q4 18 5 24Q7 56 41 56L39 45Q20 44 17 29H37ZM83 18H111Q116 18 115 24Q113 56 79 56L81 45Q100 44 103 29H83Z"
          />
          <path d="M52 51Q58 75 40 77V84H80V77Q62 75 68 51Z" />
          <path d="M26 10Q27 64 60 65Q93 64 94 10Z" />
          <rect x="22" y="6" rx="6" width="76" height="13" />
          <rect fill="#733d70" x="35" y="80" rx="5" width="50" height="15" />
          <rect stroke="none" x="45" y="84" rx="2" width="30" height="7" />
        </g>
        <path
          stroke="#fffacc"
          strokeWidth="3"
          strokeLinecap="round"
          d="M30 10H73M34 25Q35 40 41 46"
        />
        <path
          fill="#fcb633"
          stroke="#ba5a23"
          d="M60 26L65 35L76 37L68 44L70 55L60 50L50 55L52 44L44 37L55 35Z"
        />
      </svg>
      <Star size={20} fill="currentColor" />
      <Sparkle size={28} fill="currentColor" />
    </span>
  )
}
export function Results({ v, run }: { v: View; run: Run }) {
  const { players, me, code, settings: s } = v
  const r = v.round!,
    secret = v.reveal!,
    gains = r.gains!
  const winner =
    r.winner === 'group'
      ? 'Le groupe gagne !'
      : r.winner === 'both'
        ? 'Les deux intrus gagnent !'
        : r.winner === 'white' || !s.near
          ? 'Mister White gagne !'
          : 'L’imposteur gagne !'
  const enough =
    (!s.master || players.some((p) => p.id === s.master && !p.away)) &&
    players.filter((p) => !p.away && p.id !== s.master).length >= (s.white ? 4 : 3)
  const intruders = [secret.spy, ...(secret.white ? [secret.white] : [])].map((id) =>
    [...players, ...r.former].find((p) => p.id === id)!,
  )
  const ranked = players.filter((p) => p.id !== s.master).sort((a, b) => b.score - a.score)
  return (
    <div className="stack center results">
      {r.winner && (
        <>
          <Confetti />
          <Trophy />
        </>
      )}
      <h2>{r.winner ? winner : 'Partie interrompue'}</h2>
      {r.reason && <p>{r.reason} Retour automatique au salon.</p>}
      <div className="identities">
        {intruders.map((p) => (
          <div key={p.id}>
            <Avatar color={p.color} size={48} />
            <span>
              <b>{p.name}</b>
              {p.id === secret.white || !s.near ? 'Mister White' : 'Imposteur'}
            </span>
          </div>
        ))}
      </div>
      {!r.reason && me !== s.master && !(me in gains) && (
        <p>Tu es dans le salon pour la prochaine manche.</p>
      )}
      <div className="summary">
        <p>
          Mot du groupe <b>{secret.word}</b>
        </p>
        {s.near && (
          <p>
            Mot de l’imposteur <b>{secret.other}</b>
          </p>
        )}
        {r.guess && (
          <p>
            Réponse <b>{r.guess}</b>
          </p>
        )}
      </div>
      {s.scoring && (
        <div className="standings" aria-label="Classement">
          {ranked.map((p) => {
            const rank = ranked.findIndex((q) => q.score === p.score) + 1
            return (
              <div key={p.id} className={'row ' + (rank === 1 && p.score ? 'first' : '')}>
                <span className="rank">{rank}</span>
                <Avatar color={p.color} size={36} />
                <b>{p.name}</b>
                {gains[p.id] > 0 && <span className="gain">+{gains[p.id]}</span>}
                <span>
                  {p.score} {p.score > 1 ? 'pts' : 'pt'}
                </span>
              </div>
            )
          })}
        </div>
      )}
      {r.reason ? null : players[0].id === me ? (
        <>
          <button disabled={!enough} className="primary" onClick={() => run({ type: 'start' })}>
            <RotateCcw /> Revanche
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
