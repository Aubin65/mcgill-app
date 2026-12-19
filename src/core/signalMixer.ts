import type { BeepKind, Signals } from './ports.ts'

/** Quels signaux l'utilisateur veut recevoir (préférences de l'appareil). */
export interface SignalPreferences {
  beeps: boolean
  voice: boolean
  vibrations: boolean
}

/**
 * Filtre les signaux selon les préférences et la sourdine de séance.
 * La sourdine coupe les bips et la voix, mais garde les vibrations.
 */
export interface SignalMixer extends Signals {
  setMuted(muted: boolean): void
  isMuted(): boolean
}

export function createSignalMixer(output: Signals, preferences: SignalPreferences): SignalMixer {
  let muted = false
  return {
    beep(kind: BeepKind) {
      if (preferences.beeps && !muted) output.beep(kind)
    },
    say(text: string) {
      if (preferences.voice && !muted) output.say(text)
    },
    vibrate(pattern: number[]) {
      if (preferences.vibrations) output.vibrate(pattern)
    },
    setMuted(value) {
      muted = value
    },
    isMuted: () => muted,
  }
}
