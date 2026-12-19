import { useEffect, useRef, useState } from 'preact/hooks'
import { createGithubRemote } from '../adapters/githubRemote.ts'
import { localStore } from '../adapters/localStore.ts'
import type { History } from '../core/history.ts'
import type { RemoteStore } from '../core/ports.ts'
import {
  forcePush,
  INITIAL_SYNC_STATE,
  loadSyncConfig,
  loadSyncState,
  pullHistory,
  pushHistory,
  restoreOnFirstLaunch,
  saveSyncConfig,
  saveSyncState,
  type SyncConfig,
  type SyncState,
} from '../core/sync.ts'

/**
 * Branche le moteur de synchro sur l'app : une file d'opérations (jamais deux à la fois),
 * la récupération au premier lancement et la reprise d'une synchro en attente.
 */
export function useSync(history: History, replaceHistory: (history: History) => void) {
  const [config, setConfig] = useState<SyncConfig | null>(() => loadSyncConfig(localStore))
  const [state, setState] = useState<SyncState>(() => loadSyncState(localStore))
  const [busy, setBusy] = useState(false)
  const [pushRequests, setPushRequests] = useState(0)

  const stateRef = useRef(state)
  const historyRef = useRef(history)
  historyRef.current = history
  const queue = useRef<Promise<void>>(Promise.resolve())

  function update(next: SyncState) {
    stateRef.current = next
    saveSyncState(localStore, next)
    setState(next)
  }

  function run(task: (remote: RemoteStore, state: SyncState) => Promise<SyncState>) {
    if (!config) return
    const remote = createGithubRemote(config)
    queue.current = queue.current.then(async () => {
      setBusy(true)
      try {
        update(await task(remote, stateRef.current))
      } finally {
        setBusy(false)
      }
    })
  }

  // Un envoi demandé part après le rendu, donc avec l'historique à jour.
  useEffect(() => {
    if (pushRequests > 0) run((remote, s) => pushHistory(historyRef.current, s, remote, new Date()))
  }, [pushRequests])

  // Au démarrage (ou quand un jeton est enregistré) : récupération sur un appareil vide,
  // puis nouvelle tentative si une synchro était en attente.
  useEffect(() => {
    if (!config) return
    run(async (remote, s) => {
      const restored = await restoreOnFirstLaunch(historyRef.current, s, remote, new Date())
      if (restored.history !== historyRef.current) replaceHistory(restored.history)
      return restored.state
    })
    if (stateRef.current.status === 'pending' || stateRef.current.status === 'never') requestPush()
  }, [config])

  function requestPush() {
    setPushRequests((n) => n + 1)
  }

  function saveConfig(next: SyncConfig | null) {
    saveSyncConfig(localStore, next)
    update({ ...INITIAL_SYNC_STATE })
    setConfig(next)
  }

  return {
    config,
    state,
    busy,
    /** À appeler à la fin d'une séance (et à la demande). */
    requestPush,
    saveConfig,
    keepLocal: () => run((remote, s) => forcePush(historyRef.current, s, remote, new Date())),
    takeRemote: () =>
      run(async (remote, s) => {
        const pulled = await pullHistory(s, remote, new Date())
        if (pulled.history) replaceHistory(pulled.history)
        return pulled.state
      }),
  }
}
