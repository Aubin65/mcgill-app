import { useState } from 'preact/hooks'
import { FEELINGS, type Feeling } from '../core/history.ts'
import { EXERCISE_NAMES, type ExerciseId } from '../core/session/plan.ts'

export const FEELING_LABELS: Record<Feeling, string> = { facile: 'Facile', ok: 'OK', dur: 'Dur' }

interface Props {
  exercises: ExerciseId[]
  onRate: (exercise: ExerciseId, feeling: Feeling) => void
}

/** Un tap par exercice terminé : facile, ok ou dur. Chaque tap est enregistré tout de suite. */
export function FeelingsPanel({ exercises, onRate }: Props) {
  const [chosen, setChosen] = useState<Partial<Record<ExerciseId, Feeling>>>({})
  if (exercises.length === 0) return null

  return (
    <section class="feelings">
      <h2>Comment ça s'est passé ?</h2>
      {exercises.map((exercise) => (
        <div class="feeling-row" key={exercise}>
          <span>{EXERCISE_NAMES[exercise]}</span>
          <div class="feeling-choices" role="group" aria-label={`Ressenti ${EXERCISE_NAMES[exercise]}`}>
            {FEELINGS.map((feeling) => (
              <button
                key={feeling}
                class={`feeling feeling-${feeling}${chosen[exercise] === feeling ? ' chosen' : ''}`}
                aria-pressed={chosen[exercise] === feeling}
                onClick={() => {
                  setChosen({ ...chosen, [exercise]: feeling })
                  onRate(exercise, feeling)
                }}
              >
                {FEELING_LABELS[feeling]}
              </button>
            ))}
          </div>
        </div>
      ))}
    </section>
  )
}
