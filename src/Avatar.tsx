import { useId } from 'react'
import { palette } from '../shared/game'
import './avatar.css'

const ink = '#190d35'
const cream = '#fff3d0'
const costumes = [
  { animal: 'bear', shade: '#0a7f8e', gaze: 4 },
  { animal: 'cat', shade: '#b01760', gaze: -2 },
  { animal: 'rabbit', shade: '#7838c4', gaze: -4 },
  { animal: 'chick', shade: '#f37b23', gaze: 2 },
  { animal: 'shark', shade: '#3441b2', gaze: -3 },
  { animal: 'axolotl', shade: '#c12789', gaze: 2 },
  { animal: 'frog', shade: '#259b69', gaze: -2 },
  { animal: 'fox', shade: '#cf3645', gaze: 3 },
] as const

type Animal = (typeof costumes)[number]['animal']

const ornaments = {
  chick: <path fill="#ff5061" d="M37 24C26 12 33 4 41 9C43-1 57 1 57 11C67 5 70 17 58 26Z" />,
  shark: <path d="M31 23Q44 4 65 4Q57 14 60 25Z" />,
  bear: (
    <>
      <circle cx="20" cy="25" r="15" />
      <circle cx="20" cy="26" r="9" stroke="none" fill="#146177" />
    </>
  ),
  cat: (
    <>
      <path d="M7 56Q7 20 14 6Q24 6 42 23Z" />
      <path d="M13 42Q13 24 17 13L33 23Z" fill="#9d174e" stroke="none" />
    </>
  ),
  rabbit: (
    <>
      <ellipse cx="26" cy="25" rx="13" ry="24" transform="rotate(-23 26 25)" />
      <ellipse
        cx="27"
        cy="28"
        rx="6"
        ry="17"
        transform="rotate(-23 27 28)"
        fill="#ff75ae"
        stroke="none"
      />
    </>
  ),
  frog: (
    <>
      <circle cx="24" cy="23" r="17" />
      <circle cx="24" cy="22" r="12" stroke="none" fill={cream} />
      <circle cx="24" cy="21" r="6" stroke="none" fill={ink} />
    </>
  ),
  fox: (
    <>
      <path d="M11 52Q1 23 5 4Q28 9 38 25Z" />
      <path d="M15 39L10 12Q22 16 31 27Z" fill={cream} stroke="none" />
      <path d="M5 4L20 9L5 20Z" fill={ink} stroke="none" />
    </>
  ),
  axolotl: <path d="M22 30C9 10 0 23 12 37C-2 32-1 49 12 48C-3 56 5 69 21 55Z" fill="#fe507e" />,
}

function Ornament({ animal }: { animal: Animal }) {
  // Crête et aileron sont centrés. Les autres motifs sont dessinés à gauche puis reflétés.
  const ornament = ornaments[animal]
  if (animal === 'chick' || animal === 'shark') return ornament
  return (
    <>
      {ornament}
      <g transform="translate(96) scale(-1 1)">{ornament}</g>
    </>
  )
}

export function Avatar({ color, size = 44 }: { color: number; size?: number }) {
  const id = useId()
  const { animal, shade, gaze } = costumes[color] ?? costumes[0]
  const hood = 'url(#' + id + ')'
  const transform =
    animal === 'rabbit'
      ? 'translate(0 13) scale(1 .86)'
      : animal === 'axolotl'
        ? 'translate(8 0) scale(.833 1)'
        : animal === 'frog'
          ? 'translate(0 7) scale(1 .92)'
          : undefined
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 96 96"
      aria-hidden="true"
      className="avatar"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <defs>
        <linearGradient id={id} x1=".2" y1="0" x2=".6" y2="1">
          <stop stopColor={cream} />
          <stop offset=".14" stopColor={palette[color]} />
          <stop offset=".54" stopColor={palette[color]} />
          <stop offset="1" stopColor={shade} />
        </linearGradient>
      </defs>
      <g fill={hood} stroke={ink} strokeWidth="4">
        <Ornament animal={animal} />
      </g>
      <g transform={transform}>
        <path
          d="M48 18C23 18 7 42 5 64C3 85 27 91 48 91S93 85 91 64C89 42 73 18 48 18Z"
          fill={hood}
          stroke={ink}
          strokeWidth="4"
        />
        <path d="M9 58C15 32 36 13 61 24Q31 20 9 58" fill={cream} opacity=".68" />
        <ellipse
          cx="26"
          cy="33"
          rx="5"
          ry="2"
          transform="rotate(-39 26 33)"
          fill={cream}
          opacity=".7"
        />
        {animal === 'fox' && (
          <path d="M8 57Q31 64 48 86Q65 64 88 57Q95 86 48 88Q1 86 8 57" fill={cream} />
        )}
        <path
          d="M48 33C39 33 12 49 12 65C12 79 29 82 48 82S84 79 84 65C84 49 57 33 48 33Z"
          fill={ink}
          stroke={shade}
          strokeWidth="3"
        />
        <path d="M13 66Q48 45 83 66C81 86 15 86 13 66Z" fill="#2f194b" />
        <path d="M15 74Q48 90 81 74Q75 83 48 84Q21 83 15 74Z" fill={cream} opacity=".28" />
        {animal === 'chick' && (
          <path d="M39 34Q48 26 57 34L48 42Z" fill="#ff8931" stroke="#98432a" strokeWidth="2" />
        )}
        {animal === 'shark' && (
          <path
            d="M22 48L32 41L32 49ZM35 39L44 34L42 45ZM52 34L61 39L54 45ZM64 41L74 48L64 49Z"
            fill={cream}
          />
        )}
        {animal === 'bear' && (
          <path
            d="M32 48Q40 48 42 43M54 43Q56 48 64 48"
            fill="none"
            stroke="#bc99df"
            strokeWidth="2.5"
          />
        )}
        {animal === 'rabbit' && (
          <path d="M54 43Q59 42 65 47" fill="none" stroke="#bc99df" strokeWidth="2.5" />
        )}
        {animal === 'axolotl' && <path d="M21 71H26M70 71H75" stroke="#fa91cd" strokeWidth="4" />}
        <g className="avatarEyes" style={{ animationDelay: -color * 0.73 + 's' }}>
          {[34, 62].map((x) => (
            <g key={x}>
              <ellipse cx={x} cy="62" rx="10" ry="10.5" fill={cream} />
              <ellipse cx={x + gaze} cy="62" rx="5.3" ry="7" fill={ink} />
              <circle cx={x + gaze - 2} cy="59" r="1.8" fill="white" />
            </g>
          ))}
          {animal === 'cat' && <path d="M21 48L47 59V46ZM75 48L49 59V46Z" fill={ink} />}
          {animal === 'rabbit' && <path d="M21 48L47 58V46Z" fill={ink} />}
          {animal === 'fox' && <path d="M22 76Q32 61 46 74ZM50 74Q64 61 74 76Z" fill="#2f194b" />}
        </g>
        <circle cx="48" cy="85" r="6.5" fill="#ffb32f" stroke={ink} strokeWidth="2.5" />
        <circle cx="47" cy="83" r="3" fill="#fff090" />
      </g>
    </svg>
  )
}
