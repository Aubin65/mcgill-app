// Déroulement de séance : consomme les étapes au rythme de l'horloge et émet les signaux.

import type { Cancel, Clock, Signals } from '../ports.ts'
import { planDuration, type Position, type Step } from './plan.ts'

export type SessionStatus = 'ready' | 'running' | 'paused' | 'finished' | 'abandoned'
export type Phase = 'warmup' | 'transition' | 'hold' | 'rest'

/** Ce que l'écran de séance doit afficher à un instant donné. */
export interface SessionView {
  status: SessionStatus
  phase: Phase | null
  /**
   * La répétition en cours (maintien) ou celle qui arrive (repos, transition).
   * Après un abandon : l'endroit où la séance s'est arrêtée.
   */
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
  /** Fige le chrono et les signaux. */
  pause(): void
  /** Reprend exactement où la pause a figé la séance. */
  resume(): void
  /** Termine l'étape en cours tout de suite et démarre la suivante (reprend aussi après une pause). */
  skip(): void
  /** Arrête la séance pour de bon, en gardant l'endroit atteint. */
  abandon(): void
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

function positionOf(step: Step): Position | null {
  if (step.kind === 'warmup') return null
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
  /** Temps passé dans l'étape en cours au moment de la pause. */
  let pausedInStep = 0
  let elapsedBeforeStep = 0
  let pending: Cancel[] = []

  const notify = () => listeners.forEach((listener) => listener())

  function cancelPending() {
    pending.forEach((cancel) => cancel())
    pending = []
  }

  function timeInStep(): number {
    const step = steps[index]
    if (!step) return 0
    const raw = status === 'paused' ? pausedInStep : clock.now() - stepStartedAt
    return Math.min(step.durationMs, Math.max(0, raw))
  }

  /**
   * Programme les signaux de l'étape et sa fin, à partir de `offset` ms dans l'étape.
   * Les signaux d'entrée (annonce, bip de début) ne sont émis qu'à l'entrée (offset 0).
   */
  function scheduleStep(step: Step, offset: number) {
    if (offset === 0) {
      if (step.kind === 'hold') {
        signals.beep('start')
        signals.vibrate(HOLD_START_VIBRATION)
      } else if (step.announce) {
        signals.say(step.announce)
      }
    }
    if (step.kind === 'transition' || step.kind === 'rest') {
      // Compte à rebours sonore 3-2-1 sur les dernières secondes avant le maintien.
      for (let k = COUNTDOWN_BEEPS; k >= 1; k--) {
        const at = step.durationMs - k * 1000
        // À l'entrée (offset 0), tous les bips sont à venir ; après une pause, seuls ceux
        // strictement après le point de reprise (un bip pile à l'instant de la pause a déjà sonné).
        const upcoming = offset === 0 ? at >= 0 : at > offset
        if (upcoming) pending.push(clock.schedule(at - offset, () => signals.beep('countdown')))
      }
    }
    pending.push(clock.schedule(step.durationMs - offset, () => leaveStep()))
  }

  function enterStep(i: number) {
    cancelPending()
    index = i
    if (i >= steps.length) {
      finish()
      return
    }
    stepStartedAt = clock.now()
    scheduleStep(steps[i], 0)
    notify()
  }

  function leaveStep() {
    const step = steps[index]
    elapsedBeforeStep += timeInStep()
    if (step.kind === 'hold' || step.kind === 'warmup') {
      signals.beep('end')
      signals.vibrate(HOLD_END_VIBRATION)
    }
    status = 'running'
    enterStep(index + 1)
  }

  function finish() {
    status = 'finished'
    signals.say(END_ANNOUNCEMENT)
    notify()
  }

  const isActive = () => status === 'running' || status === 'paused'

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

    pause() {
      if (status !== 'running') return
      pausedInStep = timeInStep()
      cancelPending()
      status = 'paused'
      notify()
    },

    resume() {
      if (status !== 'paused') return
      status = 'running'
      stepStartedAt = clock.now() - pausedInStep
      scheduleStep(steps[index], pausedInStep)
      notify()
    },

    skip() {
      if (!isActive()) return
      if (status === 'paused') {
        // Le temps passé avant la pause compte, puis l'étape se termine maintenant.
        status = 'running'
        stepStartedAt = clock.now() - pausedInStep
      }
      cancelPending()
      leaveStep()
    },

    abandon() {
      if (!isActive()) return
      elapsedBeforeStep += timeInStep()
      cancelPending()
      status = 'abandoned'
      notify()
    },

    view() {
      const step = steps[index]
      if (status === 'abandoned' && step) {
        return {
          status,
          phase: step.kind,
          position: positionOf(step),
          next: null,
          remainingMs: 0,
          stepDurationMs: step.durationMs,
          elapsedMs: elapsedBeforeStep,
          totalMs,
        }
      }
      if (!isActive() || !step) {
        return {
          status,
          phase: null,
          position: null,
          next: null,
          remainingMs: 0,
          stepDurationMs: 0,
          elapsedMs: status === 'finished' ? elapsedBeforeStep : 0,
          totalMs,
        }
      }
      const inStep = timeInStep()
      return {
        status,
        phase: step.kind,
        position: positionOf(step),
        next: step.kind === 'hold' || step.kind === 'warmup' ? nextHoldAfter(steps, index) : step.upcoming,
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
