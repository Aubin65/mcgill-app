// Prises (ports) du cœur d'app. Le cœur ne touche jamais directement au
// navigateur : il passe par ces interfaces, que les tests remplacent par des faux.

/** Annule une minuterie programmée. */
export type Cancel = () => void

/** Horloge : temps courant et minuteries. */
export interface Clock {
  /** Temps courant en millisecondes (origine arbitraire mais monotone). */
  now(): number
  /** Programme `callback` dans `delayMs` millisecondes. */
  schedule(delayMs: number, callback: () => void): Cancel
}

/** Stockage local de l'appareil (clé → texte). */
export interface KeyValueStore {
  get(key: string): string | null
  set(key: string, value: string): void
}

/** Les bips distincts émis pendant une séance. */
export type BeepKind = 'countdown' | 'start' | 'end'

/** Signaux : bips, annonces vocales et vibrations. */
export interface Signals {
  beep(kind: BeepKind): void
  /** Annonce vocale en français. */
  say(text: string): void
  /** Motif de vibration en millisecondes (vibration, pause, vibration…). Sans effet si non supporté. */
  vibrate(pattern: number[]): void
}
