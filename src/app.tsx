import { useMemo, useState } from 'preact/hooks'
import { createScreenWakeLock } from './adapters/wakeLock.ts'
import { createWebSignals } from './adapters/webSignals.ts'
import { DEFAULT_SESSION_SETTINGS, EXERCISE_NAMES, HAS_SIDES } from './core/session/plan.ts'
import { SessionScreen } from './ui/SessionScreen.tsx'
import { SignalTestCard } from './ui/SignalTestCard.tsx'
import './app.css'

type Screen = 'home' | 'session'

export function App() {
  const signals = useMemo(() => createWebSignals(), [])
  const wakeLock = useMemo(() => createScreenWakeLock(), [])
  const [screen, setScreen] = useState<Screen>('home')
  const settings = DEFAULT_SESSION_SETTINGS

  async function startSession() {
    // Le tap de démarrage déverrouille le son et la voix (obligatoire sur iPhone).
    await signals.unlock()
    setScreen('session')
  }

  if (screen === 'session') {
    return (
      <SessionScreen settings={settings} signals={signals} wakeLock={wakeLock} onExit={() => setScreen('home')} />
    )
  }

  return (
    <main>
      <header>
        <h1>McGill Big Three</h1>
        <p class="subtitle">Curl-up · Side plank · Bird-dog</p>
      </header>

      <section class="card">
        <h2>Séance du jour</h2>
        <ul class="plan">
          {settings.exercises.map(({ exercise, reps }) => (
            <li key={exercise}>
              <span>{EXERCISE_NAMES[exercise]}</span>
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
      </section>

      <SignalTestCard signals={signals} wakeLock={wakeLock} />
    </main>
  )
}
