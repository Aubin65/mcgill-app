// Synchronisation de l'historique avec le dépôt distant. La copie locale fait foi ;
// un seul appareil à la fois : pas de fusion, et jamais d'écrasement d'un distant modifié.

import { parseHistory, serializeHistory, type History } from './history.ts'
import { RemoteError, type KeyValueStore, type RemoteStore } from './ports.ts'

export type SyncStatus = 'never' | 'ok' | 'pending' | 'conflict' | 'error'

export interface SyncState {
  status: SyncStatus
  /** Version distante écrite ou lue lors de la dernière synchro réussie. */
  lastSyncedVersion: string | null
  /** Date de la dernière synchro réussie (ISO 8601). */
  lastSyncAt: string | null
  /** Explication en cas d'attente, de conflit ou d'erreur. */
  message: string | null
}

export const INITIAL_SYNC_STATE: SyncState = { status: 'never', lastSyncedVersion: null, lastSyncAt: null, message: null }

function failure(state: SyncState, error: unknown): SyncState {
  if (error instanceof RemoteError && error.kind === 'network') {
    return { ...state, status: 'pending', message: 'Pas de réseau : la synchro sera retentée à la prochaine séance.' }
  }
  if (error instanceof RemoteError && error.kind === 'conflict') {
    return conflict(state)
  }
  if (error instanceof RemoteError && error.kind === 'auth') {
    return { ...state, status: 'error', message: 'Jeton refusé par GitHub : vérifie-le dans les réglages.' }
  }
  return { ...state, status: 'error', message: error instanceof Error ? error.message : 'Erreur inconnue.' }
}

function conflict(state: SyncState): SyncState {
  return {
    ...state,
    status: 'conflict',
    message: 'Le fichier sur GitHub a changé depuis la dernière synchro : rien n’a été écrasé.',
  }
}

/** L'historique est-il vide (appareil neuf) ? */
export function isEmptyHistory(history: History): boolean {
  return history.startLevels === null && history.sessions.length === 0 && history.levelChanges.length === 0
}

/**
 * Envoie l'historique complet. N'écrase jamais un fichier distant qui a changé depuis la dernière
 * synchro connue (sauf s'il est déjà identique à la copie locale).
 */
export async function pushHistory(history: History, state: SyncState, remote: RemoteStore, now: Date): Promise<SyncState> {
  const text = serializeHistory(history)
  try {
    const current = await remote.read()
    if (current && current.version !== state.lastSyncedVersion) {
      if (current.text.trim() !== text.trim()) return conflict(state)
    }
    const version = current && current.text.trim() === text.trim() ? current.version : await remote.write(text, current?.version ?? null)
    return { status: 'ok', lastSyncedVersion: version, lastSyncAt: now.toISOString(), message: null }
  } catch (error) {
    return failure(state, error)
  }
}

/** Écrase le distant avec la copie locale : choix explicite de l'utilisateur après un conflit. */
export async function forcePush(history: History, state: SyncState, remote: RemoteStore, now: Date): Promise<SyncState> {
  try {
    const current = await remote.read()
    const version = await remote.write(serializeHistory(history), current?.version ?? null)
    return { status: 'ok', lastSyncedVersion: version, lastSyncAt: now.toISOString(), message: null }
  } catch (error) {
    return failure(state, error)
  }
}

export type PullResult = { history: History | null; state: SyncState }

/**
 * Récupère l'historique distant (premier lancement sur un appareil vide, ou choix après un conflit).
 * `history` est null si le dépôt est vide ou injoignable.
 */
export async function pullHistory(state: SyncState, remote: RemoteStore, now: Date): Promise<PullResult> {
  try {
    const current = await remote.read()
    if (!current) return { history: null, state: { ...state, status: 'never', message: 'Aucun historique sur GitHub pour l’instant.' } }
    const history = parseHistory(current.text)
    if (!history) {
      return { history: null, state: { ...state, status: 'error', message: 'Le fichier sur GitHub n’est pas un historique lisible.' } }
    }
    return {
      history,
      state: { status: 'ok', lastSyncedVersion: current.version, lastSyncAt: now.toISOString(), message: null },
    }
  } catch (error) {
    return { history: null, state: failure(state, error) }
  }
}

/** Au démarrage : sur un appareil vide, récupère l'historique distant ; sinon, renvoie l'historique local. */
export async function restoreOnFirstLaunch(
  local: History,
  state: SyncState,
  remote: RemoteStore,
  now: Date,
): Promise<{ history: History; state: SyncState }> {
  if (!isEmptyHistory(local)) return { history: local, state }
  const pulled = await pullHistory(state, remote, now)
  return { history: pulled.history ?? local, state: pulled.state }
}

// --- État de synchro et jeton, propres à l'appareil (jamais dans l'historique ni l'export) ---

const STATE_KEY = 'mcgill.sync.v1'
const CONFIG_KEY = 'mcgill.sync.config.v1'

export interface SyncConfig {
  owner: string
  repo: string
  token: string
}

export const DEFAULT_REPO = 'mcgill-data'

export function loadSyncState(store: KeyValueStore): SyncState {
  try {
    const raw = store.get(STATE_KEY)
    return raw ? { ...INITIAL_SYNC_STATE, ...(JSON.parse(raw) as Partial<SyncState>) } : { ...INITIAL_SYNC_STATE }
  } catch {
    return { ...INITIAL_SYNC_STATE }
  }
}

export function saveSyncState(store: KeyValueStore, state: SyncState): void {
  store.set(STATE_KEY, JSON.stringify(state))
}

/** La configuration de synchro, ou null si aucun jeton n'est enregistré. */
export function loadSyncConfig(store: KeyValueStore): SyncConfig | null {
  try {
    const raw = store.get(CONFIG_KEY)
    if (!raw) return null
    const value = JSON.parse(raw) as Partial<SyncConfig>
    if (!value.token || !value.owner) return null
    return { owner: value.owner, repo: value.repo || DEFAULT_REPO, token: value.token }
  } catch {
    return null
  }
}

export function saveSyncConfig(store: KeyValueStore, config: SyncConfig | null): void {
  store.set(CONFIG_KEY, config ? JSON.stringify(config) : '')
}
