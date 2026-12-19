import type { KeyValueStore } from '../core/ports.ts'

/** Stockage local du navigateur. Sans effet (et sans erreur) si le stockage est indisponible. */
export const localStore: KeyValueStore = {
  get(key) {
    try {
      return window.localStorage.getItem(key)
    } catch {
      return null
    }
  },
  set(key, value) {
    try {
      window.localStorage.setItem(key, value)
    } catch {
      // Stockage plein ou interdit : la préférence ne survivra pas à la fermeture.
    }
  },
}
