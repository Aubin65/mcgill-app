import type { BeepKind, Cancel, Clock, Signals } from './ports.ts'

/** Un signal émis par le test, à un instant donné depuis le début du test. */
export type TimedSignal =
  | { at: number; kind: 'say'; text: string }
  | { at: number; kind: 'beep'; beep: BeepKind }
  | { at: number; kind: 'vibrate'; pattern: number[] }

/** Durée du maintien simulé pendant le test des signaux. */
export const TEST_HOLD_MS = 5_000

/**
 * Séquence du test des signaux : reproduit en miniature un maintien de séance
 * (annonce, compte à rebours 3-2-1, bip de début, maintien, bip de fin).
 */
export function signalTestSequence(): TimedSignal[] {
  const holdStart = 4_000
  const holdEnd = holdStart + TEST_HOLD_MS
  return [
    { at: 0, kind: 'say', text: 'Test des signaux. Side plank, côté droit.' },
    { at: 1_000, kind: 'beep', beep: 'countdown' },
    { at: 2_000, kind: 'beep', beep: 'countdown' },
    { at: 3_000, kind: 'beep', beep: 'countdown' },
    { at: holdStart, kind: 'beep', beep: 'start' },
    { at: holdStart, kind: 'vibrate', pattern: [200] },
    { at: holdEnd, kind: 'beep', beep: 'end' },
    { at: holdEnd, kind: 'vibrate', pattern: [100, 100, 100] },
    { at: holdEnd + 500, kind: 'say', text: 'Repos. Test terminé.' },
  ]
}

/** Durée totale de la séquence, en millisecondes. */
export function sequenceDuration(sequence: TimedSignal[]): number {
  return sequence.reduce((max, s) => Math.max(max, s.at), 0)
}

function emit(signals: Signals, signal: TimedSignal): void {
  switch (signal.kind) {
    case 'say':
      signals.say(signal.text)
      break
    case 'beep':
      signals.beep(signal.beep)
      break
    case 'vibrate':
      signals.vibrate(signal.pattern)
      break
  }
}

/**
 * Joue une séquence de signaux au rythme de l'horloge.
 * Appelle `onDone` après le dernier signal. Renvoie une fonction d'arrêt.
 */
export function playSequence(
  sequence: TimedSignal[],
  clock: Clock,
  signals: Signals,
  onDone: () => void = () => {},
): Cancel {
  const cancels = sequence.map((signal) => clock.schedule(signal.at, () => emit(signals, signal)))
  cancels.push(clock.schedule(sequenceDuration(sequence), onDone))
  return () => cancels.forEach((cancel) => cancel())
}
