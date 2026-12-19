import { useMemo, useState } from 'preact/hooks'
import { localStore } from './adapters/localStore.ts'
import { createScreenWakeLock } from './adapters/wakeLock.ts'
import { createWebSignals } from './adapters/webSignals.ts'
import { loadPreferences, savePreferences, sessionSettingsFrom, type DevicePreferences } from './core/preferences.ts'
import { levelOf, sessionExercises, SUGGESTED_START_LEVELS, type Levels } from './core/catalog.ts'
import {
  changeLevels,
  chooseStartLevels,
  currentLevels,
  loadHistory,
  rateExercise,
  recordSession,
  saveHistory,
  setVideoLink,
  type Feeling,
  type History,
} from './core/history.ts'
import { EXERCISE_NAMES, HAS_SIDES, type ExerciseId } from './core/session/plan.ts'
import type { SessionView } from './core/session/runner.ts'
import { HistoryScreen } from './ui/HistoryScreen.tsx'
import { LevelsScreen } from './ui/LevelsScreen.tsx'
import { SessionScreen } from './ui/SessionScreen.tsx'
import { SettingsScreen } from './ui/SettingsScreen.tsx'
import { SignalTestCard } from './ui/SignalTestCard.tsx'
import { acceptProposal, progress, type Proposal } from './core/progression.ts'
import { ProposalsCard } from './ui/ProposalsCard.tsx'
import { ProgressLine } from './ui/ProgressLine.tsx'
import { ExerciseSheet } from './ui/ExerciseSheet.tsx'
import { BackupCard } from './ui/BackupCard.tsx'
import { SyncCard } from './ui/SyncCard.tsx'
import { useSync } from './ui/useSync.ts'
import './app.css'

type Screen = 'home' | 'session' | 'settings' | 'levels' | 'history' | ExerciseId

/** Niveaux enregistrés par la toute première version, avant l'historique. */
function legacyLevels(): Levels | null {
  try {
    const raw = localStore.get('mcgill.levels.v1')
    const value = raw ? (JSON.parse(raw) as Partial<Levels>) : null
    if (!value) return null
    const { 'curl-up': c, 'side-plank': s, 'bird-dog': b } = value
    return typeof c === 'number' && typeof s === 'number' && typeof b === 'number'
      ? { 'curl-up': c, 'side-plank': s, 'bird-dog': b }
      : null
  } catch {
    return null
  }
}

function initialHistory(): History {
  const history = loadHistory(localStore)
  const legacy = history.startLevels ? null : legacyLevels()
  return legacy ? chooseStartLevels(history, legacy, new Date()) : history
}

export function App() {
  const signals = useMemo(() => createWebSignals(), [])
  const wakeLock = useMemo(() => createScreenWakeLock(), [])
  const [screen, setScreen] = useState<Screen>('home')
  const [preferences, setPreferences] = useState<DevicePreferences>(() => loadPreferences(localStore))
  const [history, setHistory] = useState<History>(initialHistory)
  const [sessionStartedAt, setSessionStartedAt] = useState(() => new Date())
  const levels = useMemo(() => currentLevels(history), [history])
  const settings = useMemo(
    () => ({ ...sessionSettingsFrom(preferences), exercises: sessionExercises(levels ?? SUGGESTED_START_LEVELS) }),
    [preferences, levels],
  )

  /** Applique un changement à l'historique et l'enregistre sur le téléphone. */
  function updateHistory(change: (h: History) => History) {
    setHistory((previous) => {
      const next = change(previous)
      saveHistory(localStore, next)
      return next
    })
  }

  const sync = useSync(history, (next) => updateHistory(() => next))

  // Propositions et progression, réévaluées à chaque changement de l'historique.
  const progressByExercise = useMemo(() => progress(history, new Date()), [history])
  const pendingProposals = progressByExercise.flatMap((p) => (p.proposal ? [p.proposal] : []))

  function accept(proposal: Proposal) {
    updateHistory((h) => acceptProposal(h, proposal, new Date()))
  }

  function saveLevels(next: Levels) {
    updateHistory((h) => (currentLevels(h) ? changeLevels(h, next, new Date(), 'manual') : chooseStartLevels(h, next, new Date())))
    setScreen('home')
  }

  function updatePreferences(next: DevicePreferences) {
    savePreferences(localStore, next)
    setPreferences(next)
  }

  async function startSession() {
    // Le tap de démarrage déverrouille le son et la voix (obligatoire sur iPhone).
    await signals.unlock()
    setSessionStartedAt(new Date())
    setScreen('session')
  }

  // Premier lancement : choix du niveau de départ de chaque exercice.
  if (!levels) {
    return <LevelsScreen initial={SUGGESTED_START_LEVELS} firstLaunch onSave={saveLevels} />
  }

  if (screen === 'levels') {
    return <LevelsScreen initial={levels} firstLaunch={false} onSave={saveLevels} onBack={() => setScreen('home')} />
  }

  if (screen === 'history') {
    return <HistoryScreen history={history} onBack={() => setScreen('home')} />
  }

  if (screen === 'curl-up' || screen === 'side-plank' || screen === 'bird-dog') {
    return (
      <ExerciseSheet
        exercise={screen}
        level={levels[screen]}
        videoLinks={history.videoLinks}
        onVideoLink={(variantId, link) => updateHistory((h) => setVideoLink(h, variantId, link))}
        onBack={() => setScreen('home')}
      />
    )
  }

  if (screen === 'session') {
    const sessionLevels = levels
    return (
      <SessionScreen
        settings={settings}
        preferences={preferences}
        signals={signals}
        wakeLock={wakeLock}
        onEnded={(view: SessionView) => {
          const id = crypto.randomUUID()
          updateHistory((h) => recordSession(h, { id, startedAt: sessionStartedAt, levels: sessionLevels, view }))
          sync.requestPush()
          return id
        }}
        onRate={(id: string, exercise: ExerciseId, feeling: Feeling) =>
          updateHistory((h) => rateExercise(h, id, exercise, feeling))
        }
        onExit={() => {
          // Renvoie l'historique avec les ressentis notés sur l'écran de fin.
          sync.requestPush()
          setScreen('home')
        }}
      />
    )
  }

  if (screen === 'settings') {
    return (
      <SettingsScreen preferences={preferences} onChange={updatePreferences} onBack={() => setScreen('home')}>
        <SyncCard
          config={sync.config}
          state={sync.state}
          busy={sync.busy}
          onSaveConfig={sync.saveConfig}
          onSyncNow={sync.requestPush}
          onKeepLocal={sync.keepLocal}
          onTakeRemote={sync.takeRemote}
        />
        <BackupCard history={history} onImport={(imported) => updateHistory(() => imported)} />
      </SettingsScreen>
    )
  }

  return (
    <main>
      <header class="with-actions">
        <div>
          <h1>McGill Big Three</h1>
          <p class="subtitle">Curl-up · Side plank · Bird-dog</p>
        </div>
        <button class="link" onClick={() => setScreen('settings')}>
          Réglages
        </button>
      </header>

      <ProposalsCard proposals={pendingProposals} onAccept={accept} />

      <section class="card">
        <h2>Séance du jour</h2>
        <ul class="plan">
          {settings.warmup ? (
            <li>
              <span>Échauffement Cat-camel</span>
              <span class="detail">{settings.warmupMs / 1000} s</span>
            </li>
          ) : null}
          {settings.exercises.map(({ exercise, reps }) => (
            <li key={exercise}>
              <span>
                <button class="link exercise-link" onClick={() => setScreen(exercise)}>
                  {EXERCISE_NAMES[exercise]} ›
                </button>
                <span class="level">
                  Niveau {levels[exercise]} · {levelOf(exercise, levels[exercise]).variant.name}
                </span>
                <ProgressLine progress={progressByExercise.find((p) => p.exercise === exercise)} />
              </span>
              <span class="detail">
                {reps} × {settings.holdMs / 1000} s{HAS_SIDES[exercise] ? ' par côté' : ''}
              </span>
            </li>
          ))}
        </ul>
        <button class="primary" onClick={() => void startSession()}>
          Démarrer
        </button>
        <p class="hint">Pose le téléphone à portée de vue : la séance s'enchaîne toute seule, guidée par la voix.</p>
        <div class="links">
          <button class="link" onClick={() => setScreen('levels')}>
            Changer un niveau
          </button>
          <button class="link" onClick={() => setScreen('history')}>
            Historique ({history.sessions.length})
          </button>
        </div>
      </section>

      <SignalTestCard signals={signals} wakeLock={wakeLock} />
    </main>
  )
}
