import { useEffect, useMemo, useState } from 'preact/hooks'
import { browserClock } from '../adapters/browserClock.ts'
import type { ScreenWakeLock } from '../adapters/wakeLock.ts'
import type { WebSignals } from '../adapters/webSignals.ts'
import { buildSessionPlan, EXERCISE_NAMES, SIDE_NAMES, type Position, type SessionSettings } from '../core/session/plan.ts'
import { createSessionRunner, type Phase, type SessionView } from '../core/session/runner.ts'

const PHASE_LABELS: Record<Phase, string> = {
  transition: 'Mise en place',
  hold: 'Maintien',
  rest: 'Repos',
}

function describe(position: Position): string {
  const name = EXERCISE_NAMES[position.exercise]
  return position.side ? `${name}, côté ${SIDE_NAMES[position.side]}` : name
}

function formatClock(ms: number): string {
  const total = Math.round(ms / 1000)
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

/** Rafraîchit la vue de la séance plusieurs fois par seconde pour le chrono. */
function useSessionView(runner: { view(): SessionView; onChange(l: () => void): () => void }): SessionView {
  const [view, setView] = useState(() => runner.view())
  useEffect(() => {
    const refresh = () => setView(runner.view())
    const unsubscribe = runner.onChange(refresh)
    const timer = window.setInterval(refresh, 200)
    return () => {
      unsubscribe()
      window.clearInterval(timer)
    }
  }, [runner])
  return view
}

interface Props {
  settings: SessionSettings
  signals: WebSignals
  wakeLock: ScreenWakeLock
  onExit: () => void
}

export function SessionScreen({ settings, signals, wakeLock, onExit }: Props) {
  const runner = useMemo(
    () => createSessionRunner(buildSessionPlan(settings), browserClock, signals),
    [settings, signals],
  )
  const view = useSessionView(runner)

  // L'écran reste allumé pendant toute la séance.
  useEffect(() => {
    void wakeLock.acquire()
    runner.start()
    return () => {
      runner.dispose()
      window.speechSynthesis?.cancel()
      void wakeLock.release()
    }
  }, [runner, wakeLock])

  useEffect(() => {
    if (view.status === 'finished') void wakeLock.release()
  }, [view.status, wakeLock])

  if (view.status === 'finished') {
    return (
      <main class="session finished">
        <p class="phase">Séance terminée</p>
        <p class="big">Bravo !</p>
        <p class="detail">Durée : {formatClock(view.totalMs)}</p>
        <button class="primary" onClick={onExit}>
          Retour à l'accueil
        </button>
      </main>
    )
  }

  const { phase, position, next } = view
  const seconds = Math.ceil(view.remainingMs / 1000)
  const progress = view.totalMs > 0 ? view.elapsedMs / view.totalMs : 0

  return (
    <main class={`session phase-${phase ?? 'none'}`}>
      <div class="progress" aria-hidden="true">
        <div style={{ width: `${Math.round(progress * 100)}%` }} />
      </div>
      {position ? (
        <>
          <p class="phase">{phase ? PHASE_LABELS[phase] : ''}</p>
          <h1 class="exercise">{describe(position)}</h1>
          <p class="countdown" aria-live="off">
            {seconds}
          </p>
          <p class="reps">
            {position.rep} / {position.totalReps}
          </p>
          {/* Pendant un repos ou une transition, le titre montre déjà ce qui arrive.
              Pendant le dernier maintien d'un côté, on annonce la suite. */}
          {phase === 'hold' && next && (next.exercise !== position.exercise || next.side !== position.side) ? (
            <p class="next">Ensuite : {describe(next)}</p>
          ) : null}
        </>
      ) : null}
      <p class="elapsed">
        {formatClock(view.elapsedMs)} / {formatClock(view.totalMs)}
      </p>
    </main>
  )
}
