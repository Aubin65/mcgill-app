/** Garde l'écran allumé tant qu'il est demandé (Screen Wake Lock API). */
export interface ScreenWakeLock {
  readonly supported: boolean
  /** Demande à garder l'écran allumé. Renvoie `true` si le verrou est pris. */
  acquire(): Promise<boolean>
  release(): Promise<void>
}

export function createScreenWakeLock(): ScreenWakeLock {
  const supported = 'wakeLock' in navigator
  let sentinel: WakeLockSentinel | null = null
  let wanted = false

  async function take(): Promise<boolean> {
    if (!supported) return false
    try {
      sentinel = await navigator.wakeLock.request('screen')
      sentinel.addEventListener('release', () => {
        sentinel = null
      })
      return true
    } catch {
      return false
    }
  }

  // Le navigateur relâche le verrou quand l'app passe en arrière-plan :
  // on le reprend au retour si on en a toujours besoin.
  document.addEventListener('visibilitychange', () => {
    if (wanted && !sentinel && document.visibilityState === 'visible') void take()
  })

  return {
    supported,
    async acquire() {
      wanted = true
      return sentinel ? true : take()
    },
    async release() {
      wanted = false
      const current = sentinel
      sentinel = null
      await current?.release()
    },
  }
}
