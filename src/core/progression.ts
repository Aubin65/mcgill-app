// Moteur de progression : fonction pure de l'historique vers les propositions de niveau.

import { EXERCISE_ORDER, topLevel } from './catalog.ts'
import { changeLevels, currentLevels, type Feeling, type History, type SessionRecord } from './history.ts'
import type { ExerciseId } from './session/plan.ts'

/** Séances terminées au niveau courant nécessaires avant une montée. */
export const SESSIONS_BEFORE_LEVEL_UP = 14
/** Dernières séances qui doivent toutes être « facile » pour une montée. */
export const EASY_STREAK = 3
/** Séances « dur » consécutives qui déclenchent une descente. */
export const HARD_STREAK = 2
/** Jours sans séance qui déclenchent une descente sur chaque exercice. */
export const BREAK_DAYS = 7

const DAY_MS = 24 * 60 * 60 * 1000

export type ProposalReason = 'level-up' | 'too-hard' | 'break'

export interface Proposal {
  exercise: ExerciseId
  from: number
  to: number
  reason: ProposalReason
}

export interface ExerciseProgress {
  exercise: ExerciseId
  level: number
  /** Séances terminées depuis le dernier changement de niveau de l'exercice. */
  sessionsAtLevel: number
  sessionsRequired: number
  /** Ressentis des dernières séances au niveau, du plus ancien au plus récent (null : non noté). */
  recentFeelings: (Feeling | null)[]
  /** Dernier niveau de l'échelle : plus de montée proposée. */
  maintenance: boolean
  proposal: Proposal | null
}

/** Les séances terminées au niveau courant de l'exercice, depuis son dernier changement de niveau. */
function sessionsAtLevel(history: History, exercise: ExerciseId, level: number): SessionRecord[] {
  const lastChange = history.levelChanges.filter((c) => c.exercise === exercise).at(-1)?.at ?? ''
  return history.sessions
    .filter((s) => s.status === 'completed' && s.startedAt >= lastChange && s.levels[exercise] === level)
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt))
}

function lastCompletedAt(history: History): number | null {
  const times = history.sessions.filter((s) => s.status === 'completed').map((s) => Date.parse(s.startedAt))
  return times.length ? Math.max(...times) : null
}

/** Après un arrêt de 7 jours ou plus depuis la dernière séance terminée. */
export function isReturningFromBreak(history: History, now: Date): boolean {
  const last = lastCompletedAt(history)
  return last !== null && now.getTime() - last >= BREAK_DAYS * DAY_MS
}

/** La progression de chaque exercice vers sa prochaine proposition, et la proposition s'il y en a une. */
export function progress(history: History, now: Date): ExerciseProgress[] {
  const levels = currentLevels(history)
  if (!levels) return []
  const onBreak = isReturningFromBreak(history, now)

  return EXERCISE_ORDER.map((exercise) => {
    const level = levels[exercise]
    const top = topLevel(exercise)
    const atLevel = sessionsAtLevel(history, exercise, level)
    const feelings = atLevel.map((s) => s.feelings[exercise] ?? null)
    const last = (n: number) => feelings.slice(-n)

    let proposal: Proposal | null = null
    const down = (reason: ProposalReason): Proposal | null =>
      level > 1 ? { exercise, from: level, to: level - 1, reason } : null

    if (onBreak) {
      proposal = down('break')
    } else if (feelings.length >= HARD_STREAK && last(HARD_STREAK).every((f) => f === 'dur')) {
      proposal = down('too-hard')
    } else if (
      level < top &&
      atLevel.length >= SESSIONS_BEFORE_LEVEL_UP &&
      last(EASY_STREAK).every((f) => f === 'facile')
    ) {
      proposal = { exercise, from: level, to: level + 1, reason: 'level-up' }
    }

    return {
      exercise,
      level,
      sessionsAtLevel: atLevel.length,
      sessionsRequired: SESSIONS_BEFORE_LEVEL_UP,
      recentFeelings: last(EASY_STREAK),
      maintenance: level >= top,
      proposal,
    }
  })
}

export function proposals(history: History, now: Date): Proposal[] {
  return progress(history, now).flatMap((p) => (p.proposal ? [p.proposal] : []))
}

/** Accepter une proposition : applique le niveau et le consigne comme changement de niveau. */
export function acceptProposal(history: History, proposal: Proposal, now: Date): History {
  const levels = currentLevels(history)
  if (!levels || levels[proposal.exercise] !== proposal.from) return history
  return changeLevels(history, { ...levels, [proposal.exercise]: proposal.to }, now, proposal.reason === 'break' ? 'break' : 'accepted')
}
