// Niveaux courants, enregistrés localement. Le choix de départ se fait au premier lancement.
// (L'historique, à venir, consignera ces niveaux et leurs changements.)

import { EXERCISE_ORDER, topLevel, type Levels } from './catalog.ts'
import type { KeyValueStore } from './ports.ts'
import type { ExerciseId } from './session/plan.ts'

const STORAGE_KEY = 'mcgill.levels.v1'

/** Les niveaux enregistrés, ou null si le choix de départ n'a pas encore été fait. */
export function loadLevels(store: KeyValueStore): Levels | null {
  const raw = store.get(STORAGE_KEY)
  if (!raw) return null
  try {
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) return null
    const record = parsed as Record<string, unknown>
    const levels = {} as Levels
    for (const exercise of EXERCISE_ORDER) {
      const value = record[exercise]
      if (typeof value !== 'number' || !Number.isFinite(value)) return null
      levels[exercise] = clampLevel(exercise, value)
    }
    return levels
  } catch {
    return null
  }
}

export function saveLevels(store: KeyValueStore, levels: Levels): void {
  const clamped = {} as Levels
  for (const exercise of EXERCISE_ORDER) clamped[exercise] = clampLevel(exercise, levels[exercise])
  store.set(STORAGE_KEY, JSON.stringify(clamped))
}

export function clampLevel(exercise: ExerciseId, value: number): number {
  return Math.min(topLevel(exercise), Math.max(1, Math.round(value)))
}
