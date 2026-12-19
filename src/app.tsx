import { useMemo, useState } from 'preact/hooks'
import { localStore } from './adapters/localStore.ts'
import { createScreenWakeLock } from './adapters/wakeLock.ts'
import { createWebSignals } from './adapters/webSignals.ts'
import { loadPreferences, savePreferences, sessionSettingsFrom, type DevicePreferences } from './core/preferences.ts'
import { levelOf, sessionExercises, SUGGESTED_START_LEVELS, type Levels } from './core/catalog.ts'
import { loadLevels, saveLevels } from './core/levels.ts'
import { EXERCISE_NAMES, HAS_SIDES } from './core/session/plan.ts'
import { LevelsScreen } from './ui/LevelsScreen.tsx'
import { SessionScreen } from './ui/SessionScreen.tsx'
import { SettingsScreen } from './ui/SettingsScreen.tsx'
import { SignalTestCard } from './ui/SignalTestCard.tsx'
import './app.css'

type Screen = 'home' | 'session' | 'settings' | 'levels'| 'session' | 'settings'

export function App() {
  const signals = useMemo(() => createWebSignals(), [])
  const wakeLock = useMemo(() => createScreenWakeLock(), [])
  const [screen, setScreen] = useState<Screen>('home')
  const [preferences, setPreferences] = useState<DevicePreferences>(() => loadPreferences(localStore))
  const [levels, setLevels] = useState<Levels | null>(() => loadLevels(localStore))
  const settings = useMemo(
    () => ({ ...sessionSettingsFrom(preferences), exercises: sessionExercises(levels ?? SUGGESTED_START_LEVELS) }),
    [preferences, levels],
  )

  function updateLevels(next: Levels) {
    saveLevels(localStore, next)
    setLevels(loadLevels(localStore) ?? next)
    setScreen('home')
  }

  function updatePreferences(next: DevicePreferences) {
    savePreferences(localStore, next)
    setPreferences(next)
  }

  async function startSession() {
    // Le tap de démarrage déverrouille le son et la voix (obligatoire sur iPhone).
    await signals.unlock()
    setScreen('session')
  }

  // Premier lancement : choix du niveau de départ de chaque exercice.
  if (!levels) {
    return <LevelsScreen initial={SUGGESTED_START_LEVELS} firstLaunch onSave={updateLevels} />
  }

  if (screen === 'levels') {
    return <LevelsScreen initial={levels} firstLaunch={false} onSave={updateLevels} onBack={() => setScreen('home')} />
  }

  if (screen === 'session') {
    return (
      <SessionScreen
        settings={settings}
        preferences={preferences}
        signals={signals}
        wakeLock={wakeLock}
        onExit={() => setScreen('home')}
      />
    )
  }

  if (screen === 'settings') {
    return <SettingsScreen preferences={preferences} onChange={updatePreferences} onBack={() => setScreen('home')} />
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
                {EXERCISE_NAMES[exercise]}
                <span class="level">
                  Niveau {levels[exercise]} · {levelOf(exercise, levels[exercise]).variant.name}
                </span>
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
        <button class="link" onClick={() => setScreen('levels')}>
          Changer un niveau
        </button>
      </section>

      <SignalTestCard signals={signals} wakeLock={wakeLock} />
    </main>
  )
}
