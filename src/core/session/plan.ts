// Planificateur de séance : transforme des réglages en une suite ordonnée d'étapes.

export type ExerciseId = 'curl-up' | 'side-plank' | 'bird-dog'
export type Side = 'left' | 'right'

export const EXERCISE_NAMES: Record<ExerciseId, string> = {
  'curl-up': 'Curl-up',
  'side-plank': 'Side plank',
  'bird-dog': 'Bird-dog',
}

/** Le Curl-up n'a pas de côté : il change de jambe à mi-parcours. */
export const HAS_SIDES: Record<ExerciseId, boolean> = {
  'curl-up': false,
  'side-plank': true,
  'bird-dog': true,
}

export const SIDE_NAMES: Record<Side, string> = { left: 'gauche', right: 'droit' }

/** Volume d'un exercice : nombre de répétitions (par côté s'il en a). */
export interface ExerciseVolume {
  exercise: ExerciseId
  reps: number
}

export interface SessionSettings {
  holdMs: number
  restMs: number
  sideTransitionMs: number
  exerciseTransitionMs: number
  /** Exercices dans l'ordre de la séance. */
  exercises: ExerciseVolume[]
}

export const DEFAULT_SESSION_SETTINGS: SessionSettings = {
  holdMs: 10_000,
  restMs: 5_000,
  sideTransitionMs: 5_000,
  exerciseTransitionMs: 10_000,
  exercises: [
    { exercise: 'curl-up', reps: 8 },
    { exercise: 'side-plank', reps: 8 },
    { exercise: 'bird-dog', reps: 8 },
  ],
}

/** Où l'on en est (ou où l'on va) dans la séance. */
export interface Position {
  exercise: ExerciseId
  side: Side | null
  /** Numéro de la répétition, à partir de 1. */
  rep: number
  totalReps: number
}

export type Step =
  /** Mise en place avant un nouvel exercice ou un nouveau côté. */
  | { kind: 'transition'; durationMs: number; announce: string; upcoming: Position }
  /** Maintien d'une répétition. */
  | { kind: 'hold'; durationMs: number; position: Position }
  /** Repos entre deux maintiens du même exercice et du même côté. */
  | { kind: 'rest'; durationMs: number; announce: string | null; upcoming: Position }

export const LEG_SWITCH_ANNOUNCEMENT = 'Change de jambe.'

function exerciseAnnouncement(exercise: ExerciseId, side: Side | null, reps: number): string {
  const name = EXERCISE_NAMES[exercise]
  return side
    ? `${name}, côté ${SIDE_NAMES[side]}. ${reps} répétitions par côté.`
    : `${name}. ${reps} répétitions.`
}

function sideAnnouncement(side: Side): string {
  return `Côté ${SIDE_NAMES[side]}.`
}

/** Répétition après laquelle le Curl-up change de jambe (la moitié, arrondie à l'inférieur). */
export function legSwitchAfter(reps: number): number | null {
  return reps >= 2 ? Math.floor(reps / 2) : null
}

/**
 * Construit la suite des étapes : pour chaque exercice et chaque côté (par blocs),
 * une transition, puis les maintiens séparés par des repos.
 */
export function buildSessionPlan(settings: SessionSettings): Step[] {
  const steps: Step[] = []
  for (const { exercise, reps } of settings.exercises) {
    const sides: (Side | null)[] = HAS_SIDES[exercise] ? ['left', 'right'] : [null]
    sides.forEach((side, sideIndex) => {
      for (let rep = 1; rep <= reps; rep++) {
        const position: Position = { exercise, side, rep, totalReps: reps }
        if (rep === 1) {
          steps.push(
            sideIndex === 0 || side === null
              ? {
                  kind: 'transition',
                  durationMs: settings.exerciseTransitionMs,
                  announce: exerciseAnnouncement(exercise, side, reps),
                  upcoming: position,
                }
              : {
                  kind: 'transition',
                  durationMs: settings.sideTransitionMs,
                  announce: sideAnnouncement(side),
                  upcoming: position,
                },
          )
        } else {
          const legSwitch = side === null && rep - 1 === legSwitchAfter(reps)
          steps.push({
            kind: 'rest',
            durationMs: settings.restMs,
            announce: legSwitch ? LEG_SWITCH_ANNOUNCEMENT : null,
            upcoming: position,
          })
        }
        steps.push({ kind: 'hold', durationMs: settings.holdMs, position })
      }
    })
  }
  return steps
}

export function planDuration(steps: Step[]): number {
  return steps.reduce((total, step) => total + step.durationMs, 0)
}
