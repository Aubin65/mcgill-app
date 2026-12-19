import { useState } from 'preact/hooks'
import { EXERCISE_ORDER, ladder, levelOf, type Levels } from '../core/catalog.ts'
import { EXERCISE_NAMES, HAS_SIDES } from '../core/session/plan.ts'

interface Props {
  initial: Levels
  /** Premier lancement : pas de retour possible, un seul bouton pour valider. */
  firstLaunch: boolean
  onSave: (levels: Levels) => void
  onBack?: () => void
}

/** Choix du niveau de chaque exercice : au premier lancement, puis à la main. */
export function LevelsScreen({ initial, firstLaunch, onSave, onBack }: Props) {
  const [levels, setLevels] = useState<Levels>(initial)
  const changed = EXERCISE_ORDER.some((e) => levels[e] !== initial[e])

  return (
    <main>
      <header class="with-back">
        {onBack ? (
          <button class="link" onClick={onBack}>
            ← Accueil
          </button>
        ) : null}
        <h1>{firstLaunch ? 'Ton point de départ' : 'Niveaux'}</h1>
        <p class="subtitle">
          {firstLaunch
            ? 'Choisis le niveau de chaque exercice. Les valeurs proposées correspondent à 8 répétitions aux variantes de base.'
            : 'Corrige un niveau à la main si besoin.'}
        </p>
      </header>

      {EXERCISE_ORDER.map((exercise) => {
        const current = levelOf(exercise, levels[exercise])
        return (
          <section class="card" key={exercise}>
            <h2>{EXERCISE_NAMES[exercise]}</h2>
            <label class="level-select">
              <span class="sr-only">Niveau</span>
              <select
                value={String(current.number)}
                onChange={(e) =>
                  setLevels({ ...levels, [exercise]: Number((e.currentTarget as HTMLSelectElement).value) })
                }
              >
                {ladder(exercise).map((level) => (
                  <option key={level.number} value={String(level.number)}>
                    Niveau {level.number} — {level.variant.name} × {level.reps}
                  </option>
                ))}
              </select>
            </label>
            <p class="detail">
              {current.reps} répétitions{HAS_SIDES[exercise] ? ' par côté' : ''}, variante « {current.variant.name} »
            </p>
          </section>
        )
      })}

      <button class="primary" disabled={!firstLaunch && !changed} onClick={() => onSave(levels)}>
        {firstLaunch ? 'Commencer avec ces niveaux' : 'Enregistrer'}
      </button>
    </main>
  )
}
