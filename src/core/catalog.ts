// Catalogue d'exercices et échelles de niveaux (figés pour la v1).

import type { ExerciseId, ExerciseVolume } from './session/plan.ts'

export interface Variant {
  id: string
  /** Nom court, annoncé à la voix et affiché. */
  name: string
}

export const EXERCISE_ORDER: ExerciseId[] = ['curl-up', 'side-plank', 'bird-dog']

export const VARIANTS: Record<ExerciseId, Variant[]> = {
  'curl-up': [
    { id: 'coudes-au-sol', name: 'coudes au sol' },
    { id: 'coudes-leves', name: 'coudes levés' },
    { id: 'respiration-profonde', name: 'avec respiration profonde' },
  ],
  'side-plank': [
    { id: 'genoux', name: 'sur les genoux' },
    { id: 'pieds-decales', name: "pieds l'un devant l'autre" },
    { id: 'pieds-empiles', name: 'pieds empilés' },
    { id: 'rotation', name: 'avec rotation' },
  ],
  'bird-dog': [
    { id: 'bras-jambe-tendus', name: 'bras et jambe tendus' },
    { id: 'poing-serre', name: 'poing serré, pied fléchi' },
    { id: 'petits-carres', name: 'petits carrés' },
  ],
}

/** Répétitions (par côté, ou totales pour le Curl-up) des trois niveaux de chaque variante. */
export const REPS_PER_VARIANT = [6, 8, 10] as const

export interface Level {
  /** Numéro du niveau, à partir de 1. */
  number: number
  variant: Variant
  reps: number
}

/** L'échelle d'un exercice : pour chaque variante, dans l'ordre, 6, 8 puis 10 répétitions. */
export function ladder(exercise: ExerciseId): Level[] {
  return VARIANTS[exercise].flatMap((variant, v) =>
    REPS_PER_VARIANT.map((reps, r) => ({ number: v * REPS_PER_VARIANT.length + r + 1, variant, reps })),
  )
}

export function topLevel(exercise: ExerciseId): number {
  return VARIANTS[exercise].length * REPS_PER_VARIANT.length
}

/** Le niveau `number` de l'exercice, borné à l'échelle. */
export function levelOf(exercise: ExerciseId, number: number): Level {
  const levels = ladder(exercise)
  const index = Math.min(levels.length, Math.max(1, Math.round(number))) - 1
  return levels[index]
}

export type Levels = Record<ExerciseId, number>

/** Niveaux de départ proposés : 8 répétitions partout, aux variantes actuelles. */
export const SUGGESTED_START_LEVELS: Levels = { 'curl-up': 2, 'side-plank': 2, 'bird-dog': 5 }

/** Les exercices de la séance, au niveau courant de chacun. */
export function sessionExercises(levels: Levels): ExerciseVolume[] {
  return EXERCISE_ORDER.map((exercise) => {
    const level = levelOf(exercise, levels[exercise])
    return { exercise, reps: level.reps, variant: level.variant.name }
  })
}
