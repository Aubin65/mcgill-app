import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { browserClock } from './adapters/browserClock.ts'
import { createScreenWakeLock } from './adapters/wakeLock.ts'
import { createWebSignals, type SignalCapabilities } from './adapters/webSignals.ts'
import type { Cancel } from './core/ports.ts'
import { playSequence, signalTestSequence } from './core/signalTest.ts'
import './app.css'

type TestState = 'idle' | 'running' | 'done'

function isStandalone(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean }
  return window.matchMedia('(display-mode: standalone)').matches || nav.standalone === true
}

function Check({ ok, label, detail }: { ok: boolean; label: string; detail?: string }) {
  return (
    <li class={ok ? 'ok' : 'ko'}>
      <span aria-hidden="true">{ok ? '✓' : '✗'}</span> {label}
      {detail ? <span class="detail"> — {detail}</span> : null}
    </li>
  )
}

export function App() {
  const signals = useMemo(() => createWebSignals(), [])
  const wakeLock = useMemo(() => createScreenWakeLock(), [])
  const stopRef = useRef<Cancel | null>(null)
  const [state, setState] = useState<TestState>('idle')
  const [screenKeptOn, setScreenKeptOn] = useState<boolean | null>(null)
  const [capabilities, setCapabilities] = useState<SignalCapabilities>(() => signals.capabilities())

  // Les voix de synthèse se chargent parfois après le démarrage.
  useEffect(() => {
    if (!('speechSynthesis' in window)) return
    const refresh = () => setCapabilities(signals.capabilities())
    window.speechSynthesis.addEventListener('voiceschanged', refresh)
    return () => window.speechSynthesis.removeEventListener('voiceschanged', refresh)
  }, [signals])

  useEffect(() => () => stopRef.current?.(), [])

  async function startTest() {
    await signals.unlock()
    setScreenKeptOn(await wakeLock.acquire())
    setCapabilities(signals.capabilities())
    setState('running')
    stopRef.current = playSequence(signalTestSequence(), browserClock, signals, () => {
      stopRef.current = null
      setState('done')
      void wakeLock.release()
    })
  }

  function stopTest() {
    stopRef.current?.()
    stopRef.current = null
    window.speechSynthesis?.cancel()
    void wakeLock.release()
    setState('idle')
  }

  return (
    <main>
      <header>
        <h1>McGill Big Three</h1>
        <p class="subtitle">Curl-up · Side plank · Bird-dog</p>
      </header>

      <section class="card">
        <h2>Tester les signaux</h2>
        <p>
          Le test joue une annonce vocale, un compte à rebours 3-2-1, un bip de début, un maintien de 5 s et un bip
          de fin, en gardant l'écran allumé.
        </p>
        {state === 'running' ? (
          <button class="primary" onClick={stopTest}>
            Arrêter le test
          </button>
        ) : (
          <button class="primary" onClick={() => void startTest()}>
            {state === 'done' ? 'Relancer le test' : 'Tester les signaux'}
          </button>
        )}
        {state === 'running' ? <p class="status">Test en cours…</p> : null}
        {state === 'done' ? <p class="status">Test terminé.</p> : null}
        <p class="hint">
          Fais le test deux fois : avec le bouton silencieux de l'iPhone désactivé, puis activé. Note si les bips et
          la voix restent audibles.
        </p>
      </section>

      <section class="card">
        <h2>Ce que ce téléphone sait faire</h2>
        <ul class="checks">
          <Check ok={isStandalone()} label="App installée sur l'écran d'accueil" />
          <Check ok={capabilities.webAudio} label="Bips (Web Audio)" />
          <Check
            ok={capabilities.speech && capabilities.frenchVoice !== null}
            label="Voix française"
            detail={capabilities.frenchVoice ?? (capabilities.speech ? 'aucune voix française trouvée' : undefined)}
          />
          <Check
            ok={wakeLock.supported && screenKeptOn !== false}
            label="Écran maintenu allumé"
            detail={
              !wakeLock.supported
                ? 'non supporté par ce navigateur'
                : screenKeptOn === false
                  ? 'refusé par le navigateur'
                  : screenKeptOn === null
                    ? 'vérifié au lancement du test'
                    : undefined
            }
          />
          <Check ok={capabilities.vibration} label="Vibrations" detail={capabilities.vibration ? undefined : 'non disponibles (normal sur iPhone)'} />
          <Check ok={capabilities.audioSession} label="Session audio « lecture »" detail="peut aider avec le bouton silencieux" />
        </ul>
      </section>
    </main>
  )
}
