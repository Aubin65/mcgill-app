import { EXERCISE_ORDER, levelOf } from '../core/catalog.ts'
import { completedExercises, levelSeries, sessionsNewestFirst, type History } from '../core/history.ts'
import { LevelChart } from './LevelChart.tsx'
import { EXERCISE_NAMES, SIDE_NAMES } from '../core/session/plan.ts'
import { FEELING_LABELS } from './FeelingsPanel.tsx'

const DATE_FORMAT = new Intl.DateTimeFormat('fr-FR', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
})

function formatDuration(ms: number): string {
  const total = Math.round(ms / 1000)
  return `${Math.floor(total / 60)} min ${String(total % 60).padStart(2, '0')}`
}

interface Props {
  history: History
  onBack: () => void
}

/** Les séances passées, de la plus récente à la plus ancienne. */
export function HistoryScreen({ history, onBack }: Props) {
  const sessions = sessionsNewestFirst(history)

  return (
    <main>
      <header class="with-back">
        <button class="link" onClick={onBack}>
          ← Accueil
        </button>
        <h1>Historique</h1>
        <p class="subtitle">
          {sessions.length === 0
            ? 'Aucune séance pour l’instant.'
            : `${sessions.length} séance${sessions.length > 1 ? 's' : ''}`}
        </p>
      </header>

      {history.startLevels ? (
        <section class="card">
          <h2>Niveau dans le temps</h2>
          {EXERCISE_ORDER.map((exercise) => (
            <LevelChart
              key={exercise}
              exercise={exercise}
              title={EXERCISE_NAMES[exercise]}
              points={levelSeries(history, exercise, new Date())}
            />
          ))}
        </section>
      ) : null}

      {sessions.map((session) => {
        const done = completedExercises(session)
        const reached = session.reached
        return (
          <section class="card history-item" key={session.id}>
            <div class="history-head">
              <strong>{DATE_FORMAT.format(new Date(session.startedAt))}</strong>
              <span class={`status status-${session.status}`}>
                {session.status === 'completed' ? 'Terminée' : 'Abandonnée'}
              </span>
            </div>
            <p class="detail">
              Durée : {formatDuration(session.durationMs)}
              {session.status === 'abandoned'
                ? reached
                  ? ` · arrêtée à ${EXERCISE_NAMES[reached.exercise]}${reached.side ? ` ${SIDE_NAMES[reached.side]}` : ''}, rép. ${reached.rep} / ${reached.totalReps}`
                  : ' · arrêtée pendant l’échauffement'
                : ''}
            </p>
            <ul class="plan">
              {EXERCISE_ORDER.map((exercise) => {
                const level = levelOf(exercise, session.levels[exercise])
                const feeling = session.feelings[exercise]
                return (
                  <li key={exercise}>
                    <span>
                      {EXERCISE_NAMES[exercise]}
                      <span class="level">
                        Niveau {level.number} · {level.variant.name} × {level.reps}
                      </span>
                    </span>
                    <span class={`detail feeling-tag${feeling ? ` feeling-${feeling}` : ''}`}>
                      {feeling ? FEELING_LABELS[feeling] : done.includes(exercise) ? '—' : 'non terminé'}
                    </span>
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
    </main>
  )
}
