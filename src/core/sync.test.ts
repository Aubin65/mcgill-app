import { describe, expect, it } from 'vitest'
import { SUGGESTED_START_LEVELS } from './catalog.ts'
import { chooseStartLevels, emptyHistory, exportHistory, parseHistory, serializeHistory, type History } from './history.ts'
import {
  forcePush,
  INITIAL_SYNC_STATE,
  loadSyncConfig,
  pullHistory,
  pushHistory,
  restoreOnFirstLaunch,
  saveSyncConfig,
  type SyncState,
} from './sync.ts'
import { FakeRemote, MemoryStore } from './testing/fakes.ts'

const NOW = new Date(Date.UTC(2026, 11, 19, 7))

function withSession(history: History, id: string): History {
  return {
    ...history,
    sessions: [
      ...history.sessions,
      {
        id,
        startedAt: NOW.toISOString(),
        durationMs: 615_000,
        status: 'completed',
        reached: null,
        levels: SUGGESTED_START_LEVELS,
        feelings: {},
      },
    ],
  }
}

const local = () => withSession(chooseStartLevels(emptyHistory(), SUGGESTED_START_LEVELS, NOW), 's1')

describe('envoi en fin de séance', () => {
  it('réussit et retient la version distante', async () => {
    const remote = new FakeRemote()
    const state = await pushHistory(local(), INITIAL_SYNC_STATE, remote, NOW)

    expect(state).toEqual({ status: 'ok', lastSyncedVersion: 'v1', lastSyncAt: NOW.toISOString(), message: null })
    expect(parseHistory(remote.file!.text)).toEqual(local())
  })

  it('les envois suivants partent de la version connue', async () => {
    const remote = new FakeRemote()
    let state = await pushHistory(local(), INITIAL_SYNC_STATE, remote, NOW)
    state = await pushHistory(withSession(local(), 's2'), state, remote, NOW)

    expect(state.status).toBe('ok')
    expect(remote.writes).toBe(2)
    expect(parseHistory(remote.file!.text)?.sessions).toHaveLength(2)
  })

  it('sans réseau, passe en attente, puis réussit à la séance suivante', async () => {
    const remote = new FakeRemote()
    remote.offline = true
    let state = await pushHistory(local(), INITIAL_SYNC_STATE, remote, NOW)
    expect(state.status).toBe('pending')
    expect(remote.file).toBeNull()

    remote.offline = false
    state = await pushHistory(withSession(local(), 's2'), state, remote, NOW)
    expect(state.status).toBe('ok')
    expect(parseHistory(remote.file!.text)?.sessions.map((s) => s.id)).toEqual(['s1', 's2'])
  })

  it('un jeton refusé est signalé comme erreur', async () => {
    const remote = new FakeRemote()
    remote.rejectToken = true
    expect((await pushHistory(local(), INITIAL_SYNC_STATE, remote, NOW)).status).toBe('error')
  })
})

describe('distant modifié', () => {
  it("n'écrase rien et signale le conflit", async () => {
    const remote = new FakeRemote()
    const state = await pushHistory(local(), INITIAL_SYNC_STATE, remote, NOW)
    const elsewhere = serializeHistory(withSession(emptyHistory(), 'ailleurs'))
    remote.changeElsewhere(elsewhere)

    const after = await pushHistory(withSession(local(), 's2'), state, remote, NOW)
    expect(after.status).toBe('conflict')
    expect(after.lastSyncedVersion).toBe('v1')
    expect(remote.file!.text).toBe(elsewhere)
  })

  it('un fichier distant déjà présent sur un appareil jamais synchronisé est un conflit', async () => {
    const remote = new FakeRemote()
    remote.changeElsewhere(serializeHistory(withSession(emptyHistory(), 'ailleurs')))
    expect((await pushHistory(local(), INITIAL_SYNC_STATE, remote, NOW)).status).toBe('conflict')
  })

  it('pas de conflit si le distant est déjà identique à la copie locale', async () => {
    const remote = new FakeRemote()
    remote.changeElsewhere(serializeHistory(local()))
    const state = await pushHistory(local(), INITIAL_SYNC_STATE, remote, NOW)
    expect(state.status).toBe('ok')
    expect(remote.writes).toBe(0)
  })

  it("après un conflit, l'utilisateur peut garder ce téléphone ou prendre GitHub", async () => {
    const remote = new FakeRemote()
    const conflict: SyncState = { ...INITIAL_SYNC_STATE, status: 'conflict' }
    remote.changeElsewhere(serializeHistory(withSession(emptyHistory(), 'ailleurs')))

    const pulled = await pullHistory(conflict, remote, NOW)
    expect(pulled.history?.sessions.map((s) => s.id)).toEqual(['ailleurs'])
    expect(pulled.state.status).toBe('ok')

    const forced = await forcePush(local(), conflict, remote, NOW)
    expect(forced.status).toBe('ok')
    expect(parseHistory(remote.file!.text)).toEqual(local())
  })
})

describe('premier lancement', () => {
  it('sur un appareil vide, récupère l’historique distant', async () => {
    const remote = new FakeRemote()
    await pushHistory(local(), INITIAL_SYNC_STATE, remote, NOW)

    const restored = await restoreOnFirstLaunch(emptyHistory(), INITIAL_SYNC_STATE, remote, NOW)
    expect(restored.history).toEqual(local())
    expect(restored.state).toMatchObject({ status: 'ok', lastSyncedVersion: 'v1' })
  })

  it('dépôt vide : on garde l’historique vide', async () => {
    const restored = await restoreOnFirstLaunch(emptyHistory(), INITIAL_SYNC_STATE, new FakeRemote(), NOW)
    expect(restored.history).toEqual(emptyHistory())
  })

  it('appareil déjà utilisé : la copie locale fait foi, rien n’est lu', async () => {
    const remote = new FakeRemote()
    remote.offline = true
    const restored = await restoreOnFirstLaunch(local(), INITIAL_SYNC_STATE, remote, NOW)
    expect(restored.history).toEqual(local())
  })
})

describe('jeton', () => {
  it('reste sur l’appareil, hors de l’historique et de l’export', () => {
    const store = new MemoryStore()
    saveSyncConfig(store, { owner: 'moi', repo: 'mcgill-data', token: 'github_pat_secret' })

    expect(loadSyncConfig(store)).toEqual({ owner: 'moi', repo: 'mcgill-data', token: 'github_pat_secret' })
    expect(exportHistory(local())).not.toContain('github_pat_secret')
    saveSyncConfig(store, null)
    expect(loadSyncConfig(store)).toBeNull()
  })
})
