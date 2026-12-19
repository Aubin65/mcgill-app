import { useState } from 'preact/hooks'
import { topLevel } from '../core/catalog.ts'
import type { LevelChangeOrigin, LevelPoint } from '../core/history.ts'
import type { ExerciseId } from '../core/session/plan.ts'

// Un seul exercice par graphique (petits multiples) : une seule couleur, pas de légende.
const LINE = '#22c55e'
const SURFACE = '#1e293b'
const GRID = '#334155'
const AXIS_TEXT = '#94a3b8'

const ORIGIN_LABELS: Record<LevelChangeOrigin, string> = {
  start: 'Départ',
  accepted: 'Proposition acceptée',
  manual: 'Réglage manuel',
  break: 'Reprise après arrêt',
}

const DAY_FORMAT = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' })
const LONG_FORMAT = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })

const W = 320
const H = 120
const PAD = { top: 12, right: 12, bottom: 22, left: 26 }

interface Props {
  exercise: ExerciseId
  title: string
  points: LevelPoint[]
}

/** Niveau d'un exercice dans le temps, en escalier. Chaque changement porte un repère survolable. */
export function LevelChart({ exercise, title, points }: Props) {
  const [hover, setHover] = useState<number | null>(null)
  if (points.length === 0) return null

  const times = points.map((p) => Date.parse(p.at))
  const t0 = times[0]
  const t1 = Math.max(times[times.length - 1], t0 + 24 * 3600 * 1000)
  const max = topLevel(exercise)
  const x = (t: number) => PAD.left + ((t - t0) / (t1 - t0)) * (W - PAD.left - PAD.right)
  const y = (level: number) => PAD.top + (1 - (level - 1) / (max - 1)) * (H - PAD.top - PAD.bottom)

  // Escalier : on garde le niveau jusqu'au changement suivant.
  const path = points
    .map((p, i) => {
      const px = x(times[i])
      const py = y(p.level)
      return i === 0 ? `M${px},${py}` : `H${px} V${py}`
    })
    .join(' ')

  const ticks = [1, Math.ceil(max / 2), max]
  const changes = points.map((p, i) => ({ p, i })).filter(({ p }) => p.origin !== null)
  const active = hover !== null ? points[hover] : null

  return (
    <figure class="level-chart">
      <figcaption>
        <strong>{title}</strong>
        <span class="detail">
          {active
            ? `${LONG_FORMAT.format(new Date(active.at))} · niveau ${active.level}${active.origin ? ` · ${ORIGIN_LABELS[active.origin]}` : ' · aujourd’hui'}`
            : `Niveau ${points[points.length - 1].level} aujourd’hui`}
        </span>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Niveau de ${title} dans le temps`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} stroke={GRID} stroke-width="1" />
            <text x={PAD.left - 6} y={y(t) + 4} text-anchor="end" fill={AXIS_TEXT} font-size="10">
              {t}
            </text>
          </g>
        ))}
        <text x={PAD.left} y={H - 6} fill={AXIS_TEXT} font-size="10">
          {DAY_FORMAT.format(new Date(t0))}
        </text>
        <text x={W - PAD.right} y={H - 6} text-anchor="end" fill={AXIS_TEXT} font-size="10">
          aujourd’hui
        </text>
        <path d={path} fill="none" stroke={LINE} stroke-width="2" stroke-linejoin="round" />
        {changes.map(({ p, i }) => (
          <g key={i}>
            <circle
              cx={x(times[i])}
              cy={y(p.level)}
              r={hover === i ? 6 : 4}
              fill={LINE}
              stroke={SURFACE}
              stroke-width="2"
            />
            {/* Zone de survol plus grande que le repère, utilisable au doigt. */}
            <circle
              cx={x(times[i])}
              cy={y(p.level)}
              r="14"
              fill="transparent"
              onPointerEnter={() => setHover(i)}
              onPointerLeave={() => setHover(null)}
              onClick={() => setHover(hover === i ? null : i)}
            >
              <title>
                {LONG_FORMAT.format(new Date(p.at))} : niveau {p.level} ({ORIGIN_LABELS[p.origin!]})
              </title>
            </circle>
          </g>
        ))}
      </svg>
      <details class="chart-table">
        <summary>Voir les changements</summary>
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Niveau</th>
              <th>Origine</th>
            </tr>
          </thead>
          <tbody>
            {changes.map(({ p, i }) => (
              <tr key={i}>
                <td>{LONG_FORMAT.format(new Date(p.at))}</td>
                <td>{p.level}</td>
                <td>{ORIGIN_LABELS[p.origin!]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  )
}
