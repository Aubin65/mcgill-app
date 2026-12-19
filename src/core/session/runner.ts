// Déroulement de séance : consomme les étapes au rythme de l'horloge et émet les signaux.

import type { Cancel, Clock, Signals } from '../ports.ts'
import { planDuration, type Position, type Step } from './plan.ts'

export type SessionStatus = 'ready' | 'running' | 'finished'
export type Phase = 'transition' | 'hold' | 'rest'

/** Ce que l'écran de séance doit afficher à un instant donné. */
export interface SessionView {
  status: SessionStatus
  phase: Phase | null
  /** La répétition en cours (maintien) ou celle qui arrive (repos, transition). */
  position: Position | null
  /** Ce qui suit le maintien en cours, ou la répétition attendue pendant un repos ou une transition. */
  next: Position | null
  remainingMs: number
  stepDurationMs: number
  elapsedMs: number
  totalMs: number
}

export interface SessionRunner {
  start(): void
  view(): SessionView
  /** Prévient à chaque changement d'étape ou de statut. Renvoie la désinscription. */
  onChange(listener: () => void): () => void
  /** Arrête tout, sans terminer la séance (par exemple quand l'écran est quitté). */
  dispose(): void
}

export const COUNTDOWN_BEEPS = 3
export const END_ANNOUNCEMENT = 'Séance terminée. Bravo !'
const HOLD_START_VIBRATION = [200]
const HOLD_END_VIBRATION = [100, 100, 100]

function positionOf(step: Step): Position {
  return step.kind === 'hold' ? step.position : step.upcoming
}

/** La prochaine répétition (maintien) après l'étape `index`. */
function nextHoldAfter(steps: Step[], index: number): Position | null {
  for (let i = index + 1; i < steps.length; i++) {
    const step = steps[i]
    if (step.kind === 'hold') return step.position
  }
  return null
}

export function createSessionRunner(steps: Step[], clock: Clock, signals: Signals): SessionRunner {
  const totalMs = planDuration(steps)
  const listeners = new Set<() => void>()
  let status: SessionStatus = 'ready'
  let index = -1
  let stepStartedAt = 0
  let elapsedBeforeStep = 0
  let pending: Cancel[] = []

  const notify = () => listeners.forEach((listener) => listener())

  function cancelPending() {
    pending.forEach((cancel) => cancel())
    pending = []
  }

  function scheduleStepSignals(step: Step) {
    if (step.kind === 'hold') {
      signals.beep('start')
      signals.vibrate(HOLD_START_VIBRATION)
      return
    }
    if (step.announce) signals.say(step.announce)
    // Compte à rebours sonore 3-2-1 sur les dernières secondes avant le maintien.
    for (let k = COUNTDOWN_BEEPS; k >= 1; k--) {
      const at = step.durationMs - k * 1000
      if (at >= 0) pending.push(clock.schedule(at, () => signals.beep('countdown')))
    }
  }

  function enterStep(i: number) {
    cancelPending()
    index = i
    if (i >= steps.length) {
      finish()
      return
    }
    const step = steps[i]
    stepStartedAt = clock.now()
    scheduleStepSignals(step)
    pending.push(clock.schedule(step.durationMs, () => leaveStep()))
    notify()
  }

  function leaveStep() {
    const step = steps[index]
    elapsedBeforeStep += step.durationMs
    if (step.kind === 'hold') {
      signals.beep('end')
      signals.vibrate(HOLD_END_VIBRATION)
    }
    enterStep(index + 1)
  }

  function finish() {
    status = 'finished'
    signals.say(END_ANNOUNCEMENT)
    notify()
  }

  return {
    start() {
      if (status !== 'ready') return
      status = 'running'
      if (steps.length === 0) {
        finish()
        return
      }
      enterStep(0)
    },

    view() {
      const step = status === 'running' ? steps[index] : undefined
      if (!step) {
        return {
          status,
          phase: null,
          position: null,
          next: null,
          remainingMs: 0,
          stepDurationMs: 0,
          elapsedMs: status === 'finished' ? totalMs : 0,
          totalMs,
        }
      }
      const inStep = Math.min(step.durationMs, Math.max(0, clock.now() - stepStartedAt))
      return {
        status,
        phase: step.kind,
        position: positionOf(step),
        next: step.kind === 'hold' ? nextHoldAfter(steps, index) : step.upcoming,
        remainingMs: step.durationMs - inStep,
        stepDurationMs: step.durationMs,
        elapsedMs: elapsedBeforeStep + inStep,
        totalMs,
      }
    },

    onChange(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },

    dispose() {
      cancelPending()
      listeners.clear()
    },
  }
}
