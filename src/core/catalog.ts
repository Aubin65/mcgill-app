// Catalogue d'exercices et échelles de niveaux (figés pour la v1).

import type { ExerciseId, ExerciseVolume } from './session/plan.ts'

export interface Variant {
  id: string
  /** Nom court, annoncé à la voix et affiché. */
  name: string
  /** 2 ou 3 consignes clés. */
  cues: string[]
}

export const EXERCISE_ORDER: ExerciseId[] = ['curl-up', 'side-plank', 'bird-dog']

export const VARIANTS: Record<ExerciseId, Variant[]> = {
  'curl-up': [
    {
      id: 'coudes-au-sol',
      name: 'coudes au sol',
      cues: [
        'Une jambe pliée, l’autre tendue ; les mains sous le creux du dos pour garder sa courbure.',
        'Décolle à peine la tête et les épaules, d’un bloc, sans plier le cou.',
        'Le bas du dos ne s’écrase pas sur les mains.',
      ],
    },
    {
      id: 'coudes-leves',
      name: 'coudes levés',
      cues: [
        'Même position, mais décolle les coudes du sol pendant le maintien.',
        'Garde le regard vers le plafond, menton neutre.',
      ],
    },
    {
      id: 'respiration-profonde',
      name: 'avec respiration profonde',
      cues: [
        'Coudes levés, respire profondément pendant tout le maintien.',
        'Le ventre reste gainé pendant l’inspiration : seule la cage thoracique bouge.',
      ],
    },
  ],
  'side-plank': [
    {
      id: 'genoux',
      name: 'sur les genoux',
      cues: [
        'Sur l’avant-bras, coude sous l’épaule, genoux pliés.',
        'Monte le bassin pour aligner genoux, hanches et épaules.',
        'Le bassin ne part ni en arrière ni vers le sol.',
      ],
    },
    {
      id: 'pieds-decales',
      name: "pieds l'un devant l'autre",
      cues: [
        'Jambes tendues, le pied du dessus posé devant l’autre.',
        'Corps droit des chevilles aux épaules.',
      ],
    },
    {
      id: 'pieds-empiles',
      name: 'pieds empilés',
      cues: [
        'Pieds posés l’un sur l’autre : la base est plus étroite.',
        'Main libre sur l’épaule opposée, le corps reste d’un bloc.',
      ],
    },
    {
      id: 'rotation',
      name: 'avec rotation',
      cues: [
        'Passe d’un côté à l’autre en roulant par la planche, sans poser le bassin.',
        'Épaules et bassin tournent ensemble, comme une seule pièce.',
      ],
    },
  ],
  'bird-dog': [
    {
      id: 'bras-jambe-tendus',
      name: 'bras et jambe tendus',
      cues: [
        'À quatre pattes, tends le bras et la jambe opposés à l’horizontale.',
        'Dos neutre, ni creusé ni arrondi ; le bassin ne bascule pas.',
        'La jambe ne monte pas plus haut que la hanche.',
      ],
    },
    {
      id: 'poing-serre',
      name: 'poing serré, pied fléchi',
      cues: [
        'Pendant le maintien, serre le poing et ramène les orteils vers toi.',
        'Tout le membre se contracte, le tronc reste immobile.',
      ],
    },
    {
      id: 'petits-carres',
      name: 'petits carrés',
      cues: [
        'Pendant le maintien, dessine de petits carrés avec la main et le pied.',
        'Les mouvements restent petits : le dos ne bouge pas.',
      ],
    },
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
    return { exercise, reps: level.reps, variant: level.variant.name, variantId: level.variant.id }
  })
}
