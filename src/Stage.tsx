import { type CSSProperties } from 'react'

export function Title() {
  return (
    <h1 aria-label="L’Imposteur">
      {Array.from('L’IMPOSTEUR').map((l, i) => (
        <span key={i} style={{ '--n': (i - 5) ** 2, '--a': i - 5 } as CSSProperties}>
          {l}
        </span>
      ))}
    </h1>
  )
}

// Positions des reflets et poussières en pourcentage du décor.
const homeLights = [
  [21, 37],
  [34, 32],
  [53, 33],
  [63, 31],
  [77, 52],
  [66, 64],
  [38, 67],
  [69, 37],
]
const officeLights = [
  [10, 28],
  [18, 38],
  [16, 51],
  [8, 63],
  [14, 78],
  [82, 54],
  [90, 23],
  [79, 81],
]
export function Scene({ home }: { home: boolean }) {
  return (
    <div className={home ? 'art' : 'office'} aria-hidden>
      <div className="lights">
        {(home ? homeLights : officeLights).map(([x, y], i) => (
          <i key={i} style={{ left: x + '%', top: y + '%', animationDelay: -(i * 2.7) + 's' }} />
        ))}
      </div>
    </div>
  )
}
