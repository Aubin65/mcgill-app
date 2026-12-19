import type { Clock } from '../core/ports.ts'

/** Horloge réelle du navigateur. */
export const browserClock: Clock = {
  now: () => performance.now(),
  schedule(delayMs, callback) {
    const id = window.setTimeout(callback, delayMs)
    return () => window.clearTimeout(id)
  },
}
