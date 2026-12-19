import { useEffect, useState } from 'preact/hooks'
import { browserClock } from '../adapters/browserClock.ts'
import type { ScreenWakeLock } from '../adapters/wakeLock.ts'
import type { WebSignals } from '../adapters/webSignals.ts'
import { buildSessionPlan, EXERCISE_NAMES, SIDE_NAMES, type Position, type SessionSettings } from '../core/session/plan.ts'
import { createSessionRunner, type Phase, type SessionView } from '../core/session/runner.ts'
import type { DevicePreferences } from '../core/preferences.ts'
import { createSignalMixer } from '../core/signalMixer.ts'
import { completedExercises, type Feeling } from '../core/history.ts'
import type { ExerciseId } from '../core/session/plan.ts'
import { FeelingsPanel } from './FeelingsPanel.tsx'
import { VariantIllustration } from './VariantIllustration.tsx'

const PHASE_LABELS: Record<Phase, string> = {
  warmup: 'Échauffement',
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
  preferences: DevicePreferences
  signals: WebSignals
  wakeLock: ScreenWakeLock
  /** Appelé une fois, à la fin (terminée ou abandonnée) ; renvoie l'identifiant de la séance enregistrée. */
  onEnded: (view: SessionView) => string
  onRate: (sessionId: string, exercise: ExerciseId, feeling: Feeling) => void
  onExit: () => void
}

export function SessionScreen({ settings, preferences, signals, wakeLock, onEnded, onRate, onExit }: Props) {
  // Le mélangeur applique les préférences et la sourdine de séance.
  // Figés pour toute la durée de l'écran : enregistrer la séance ou un ressenti ne doit pas la relancer.
  const [mixer] = useState(() => createSignalMixer(signals, preferences))
  const [runner] = useState(() => createSessionRunner(buildSessionPlan(settings), browserClock, mixer))
  const view = useSessionView(runner)
  const [confirmingAbandon, setConfirmingAbandon] = useState(false)
  const [muted, setMuted] = useState(false)

  function toggleMute() {
    const next = !muted
    mixer.setMuted(next)
    if (next) window.speechSynthesis?.cancel()
    setMuted(next)
  }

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
    if (view.status === 'finished' || view.status === 'abandoned') void wakeLock.release()
  }, [view.status, wakeLock])

  // Enregistre la séance dès qu'elle se termine, avant même le ressenti.
  const [sessionId, setSessionId] = useState<string | null>(null)
  const ended = view.status === 'finished' || view.status === 'abandoned'
  useEffect(() => {
    if (ended && sessionId === null) setSessionId(onEnded(view))
  }, [ended, sessionId, onEnded, view])

  /** La variante de l'exercice en cours, pour la petite illustration. */
  const currentVariant = (position: { exercise: ExerciseId }) => {
    const volume = settings.exercises.find((e) => e.exercise === position.exercise)
    return volume?.variantId ? volume : null
  }

  const rate = (exercise: ExerciseId, feeling: Feeling) => {
    if (sessionId) onRate(sessionId, exercise, feeling)
  }

  function pause() {
    runner.pause()
    window.speechSynthesis?.cancel()
  }

  function abandon() {
    runner.abandon()
    window.speechSynthesis?.cancel()
    setConfirmingAbandon(false)
  }

  if (view.status === 'finished') {
    return (
      <main class="session finished">
        <p class="phase">Séance terminée</p>
        <p class="big">Bravo !</p>
        <p class="detail">Durée : {formatClock(view.elapsedMs)}</p>
        <FeelingsPanel exercises={completedExercises({ status: 'completed', reached: null })} onRate={rate} />
        <button class="primary" onClick={onExit}>
          Retour à l'accueil
        </button>
      </main>
    )
  }

  if (view.status === 'abandoned') {
    return (
      <main class="session finished">
        <p class="phase">Séance abandonnée</p>
        {view.position ? (
          <p class="stopped-at">
            Arrêtée à : {describe(view.position)}, répétition {view.position.rep} / {view.position.totalReps}
          </p>
        ) : null}
        <p class="detail">Durée : {formatClock(view.elapsedMs)}</p>
        <FeelingsPanel exercises={completedExercises({ status: 'abandoned', reached: view.position })} onRate={rate} />
        <button class="primary" onClick={onExit}>
          Retour à l'accueil
        </button>
      </main>
    )
  }

  const { phase, position, next } = view
  const paused = view.status === 'paused'
  const seconds = Math.ceil(view.remainingMs / 1000)
  const progress = view.totalMs > 0 ? view.elapsedMs / view.totalMs : 0

  return (
    <main class={`session phase-${phase ?? 'none'}${paused ? ' paused' : ''}`}>
      <div class="progress" aria-hidden="true">
        <div style={{ width: `${Math.round(progress * 100)}%` }} />
      </div>
      <button class={`mute${muted ? ' on' : ''}`} onClick={toggleMute} aria-pressed={muted}>
        {muted ? 'Son coupé' : 'Couper le son'}
      </button>
      {phase === 'warmup' ? (
        <>
          <p class="phase">{paused ? 'En pause' : PHASE_LABELS.warmup}</p>
          <h1 class="exercise">Cat-camel</h1>
          <p class="countdown" aria-live="off">
            {seconds}
          </p>
          <p class="next">5 à 8 cycles lents : dos rond, puis dos creux, sans forcer.</p>
        </>
      ) : null}
      {position ? (
        <>
          <p class="phase">{paused ? 'En pause' : phase ? PHASE_LABELS[phase] : ''}</p>
          <h1 class="exercise">{describe(position)}</h1>
          {currentVariant(position) ? (
            <VariantIllustration
              variantId={currentVariant(position)!.variantId!}
              label={currentVariant(position)!.variant ?? ''}
              small
            />
          ) : null}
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

      {confirmingAbandon ? (
        <div class="controls confirm">
          <p>Abandonner la séance ?</p>
          <button class="danger" onClick={abandon}>
            Oui, abandonner
          </button>
          <button class="secondary" onClick={() => setConfirmingAbandon(false)}>
            Continuer la séance
          </button>
        </div>
      ) : (
        <div class="controls">
          {paused ? (
            <button class="control primary" onClick={() => runner.resume()}>
              Reprendre
            </button>
          ) : (
            <button class="control secondary" onClick={pause}>
              Pause
            </button>
          )}
          <button class="control secondary" onClick={() => runner.skip()}>
            Passer
          </button>
          <button class="control secondary" onClick={() => setConfirmingAbandon(true)}>
            Abandonner
          </button>
        </div>
      )}
    </main>
  )
}
