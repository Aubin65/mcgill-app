import type { ComponentChildren } from 'preact'
import { HOLD_SECONDS_MAX, HOLD_SECONDS_MIN, type DevicePreferences } from '../core/preferences.ts'

interface Props {
  preferences: DevicePreferences
  onChange: (preferences: DevicePreferences) => void
  onBack: () => void
  /** Cartes supplémentaires (sauvegarde, synchronisation). */
  children?: ComponentChildren
}

function Toggle({ label, detail, checked, onToggle }: { label: string; detail?: string; checked: boolean; onToggle: (v: boolean) => void }) {
  return (
    <label class="toggle">
      <span>
        {label}
        {detail ? <span class="detail"> — {detail}</span> : null}
      </span>
      <input type="checkbox" checked={checked} onChange={(e) => onToggle((e.currentTarget as HTMLInputElement).checked)} />
    </label>
  )
}

/** Préférences propres à ce téléphone. */
export function SettingsScreen({ preferences, onChange, onBack, children }: Props) {
  const set = <K extends keyof DevicePreferences>(key: K, value: DevicePreferences[K]) =>
    onChange({ ...preferences, [key]: value })

  return (
    <main>
      <header class="with-back">
        <button class="link" onClick={onBack}>
          ← Accueil
        </button>
        <h1>Réglages</h1>
        <p class="subtitle">Propres à ce téléphone.</p>
      </header>

      <section class="card">
        <h2>Signaux</h2>
        <Toggle label="Bips" checked={preferences.beeps} onToggle={(v) => set('beeps', v)} />
        <Toggle label="Voix" checked={preferences.voice} onToggle={(v) => set('voice', v)} />
        <Toggle
          label="Vibrations"
          detail="sans effet sur iPhone"
          checked={preferences.vibrations}
          onToggle={(v) => set('vibrations', v)}
        />
      </section>

      <section class="card">
        <h2>Séance</h2>
        <Toggle
          label="Échauffement Cat-camel"
          detail="environ 30 s au début"
          checked={preferences.warmup}
          onToggle={(v) => set('warmup', v)}
        />
        <fieldset class="choice">
          <legend>Côtés (Side plank, Bird-dog)</legend>
          <label>
            <input
              type="radio"
              name="sideMode"
              checked={preferences.sideMode === 'blocks'}
              onChange={() => set('sideMode', 'blocks')}
            />
            Par blocs : tout à gauche, puis tout à droite
          </label>
          <label>
            <input
              type="radio"
              name="sideMode"
              checked={preferences.sideMode === 'alternate'}
              onChange={() => set('sideMode', 'alternate')}
            />
            En alternance : gauche, droite, gauche…
          </label>
        </fieldset>
        <div class="stepper">
          <span>Durée d'un maintien</span>
          <div>
            <button
              aria-label="Diminuer la durée"
              disabled={preferences.holdSeconds <= HOLD_SECONDS_MIN}
              onClick={() => set('holdSeconds', preferences.holdSeconds - 1)}
            >
              −
            </button>
            <strong>{preferences.holdSeconds} s</strong>
            <button
              aria-label="Augmenter la durée"
              disabled={preferences.holdSeconds >= HOLD_SECONDS_MAX}
              onClick={() => set('holdSeconds', preferences.holdSeconds + 1)}
            >
              +
            </button>
          </div>
        </div>
        <p class="hint">McGill recommande des maintiens courts, autour de 10 s. Le plan d'évolution ne change jamais cette durée.</p>
      </section>
      {children}
    </main>
  )
}
