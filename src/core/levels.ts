import { topLevel } from './catalog.ts'
import type { ExerciseId } from './session/plan.ts'

/** Borne un niveau à l'échelle de l'exercice (entre 1 et le dernier niveau). */
export function clampLevel(exercise: ExerciseId, value: number): number {
  if (!Number.isFinite(value)) return 1
  return Math.min(topLevel(exercise), Math.max(1, Math.round(value)))
}
