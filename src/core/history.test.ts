import { describe, expect, it } from 'vitest'
import { sessionExercises, SUGGESTED_START_LEVELS, type Levels } from './catalog.ts'
import {
  changeLevels,
  chooseStartLevels,
  completedExercises,
  currentLevels,
  emptyHistory,
  exportHistory,
  importHistory,
  setVideoLink,
  levelSeries,
  loadHistory,
  parseHistory,
  rateExercise,
  recordSession,
  saveHistory,
  serializeHistory,
  sessionsNewestFirst,
  type History,
} from './history.ts'
import { buildSessionPlan, DEFAULT_SESSION_SETTINGS } from './session/plan.ts'
import { createSessionRunner } from './session/runner.ts'
import { FakeClock, MemoryStore, RecordingSignals } from './testing/fakes.ts'

const LEVELS: Levels = SUGGESTED_START_LEVELS
const s = (seconds: number) => seconds * 1000
const day = (d: number, hour = 7) => new Date(Date.UTC(2026, 11, d, hour, 0, 0))

/** Déroule une vraie séance aux niveaux donnés ; `until` arrête par un abandon à cet instant. */
function runSession(levels: Levels, until?: number) {
  const clock = new FakeClock()
  const runner = createSessionRunner(
    buildSessionPlan({ ...DEFAULT_SESSION_SETTINGS, exercises: sessionExercises(levels) }),
    clock,
    new RecordingSignals(clock),
  )
  runner.start()
  if (until === undefined) {
    clock.advance(s(3600))
  } else {
    clock.advance(until)
    runner.abandon()
  }
  return runner.view()
}

function started(): History {
  return chooseStartLevels(emptyHistory(), LEVELS, day(1, 6))
}

describe('enregistrement des séances', () => {
  it('enregistre une séance terminée avec date, durée, niveaux et statut', () => {
    const history = recordSession(started(), { id: 's1', startedAt: day(2), levels: LEVELS, view: runSession(LEVELS) })

    expect(history.sessions).toEqual([
      {
        id: 's1',
        startedAt: '2026-12-02T07:00:00.000Z',
        durationMs: s(615),
        status: 'completed',
        reached: null,
        levels: { 'curl-up': 2, 'side-plank': 2, 'bird-dog': 5 },
        feelings: {},
      },
    ])
  })

  it("enregistre une séance abandonnée avec l'étape atteinte", () => {
    // 160 s : Side plank, côté gauche, 3e répétition.
    const history = recordSession(started(), {
      id: 's1',
      startedAt: day(2),
      levels: LEVELS,
      view: runSession(LEVELS, s(160)),
    })

    expect(history.sessions[0]).toMatchObject({
      status: 'abandoned',
      durationMs: s(160),
      reached: { exercise: 'side-plank', side: 'left', rep: 3, totalReps: 8 },
    })
  })

  it("refuse d'enregistrer une séance encore en cours", () => {
    const clock = new FakeClock()
    const runner = createSessionRunner(buildSessionPlan(DEFAULT_SESSION_SETTINGS), clock, new RecordingSignals(clock))
    runner.start()
    expect(() => recordSession(started(), { id: 's1', startedAt: day(2), levels: LEVELS, view: runner.view() })).toThrow()
  })
})

describe('ressenti', () => {
  it('ne concerne que les exercices terminés', () => {
    const completed = recordSession(started(), { id: 'a', startedAt: day(2), levels: LEVELS, view: runSession(LEVELS) })
    const abandoned = recordSession(completed, {
      id: 'b',
      startedAt: day(3),
      levels: LEVELS,
      view: runSession(LEVELS, s(160)),
    })
    const [a, b] = abandoned.sessions

    expect(completedExercises(a)).toEqual(['curl-up', 'side-plank', 'bird-dog'])
    expect(completedExercises(b)).toEqual(['curl-up'])
  })

  it("abandonnée pendant l'échauffement ou le premier exercice : aucun exercice terminé", () => {
    expect(completedExercises({ status: 'abandoned', reached: null })).toEqual([])
    expect(
      completedExercises({ status: 'abandoned', reached: { exercise: 'curl-up', side: null, rep: 4, totalReps: 8 } }),
    ).toEqual([])
  })

  it("s'enregistre en un tap par exercice et ignore un exercice non terminé", () => {
    let history = recordSession(started(), { id: 'b', startedAt: day(3), levels: LEVELS, view: runSession(LEVELS, s(160)) })
    history = rateExercise(history, 'b', 'curl-up', 'facile')
    history = rateExercise(history, 'b', 'side-plank', 'dur')
    history = rateExercise(history, 'b', 'curl-up', 'ok') // on peut corriger

    expect(history.sessions[0].feelings).toEqual({ 'curl-up': 'ok' })
  })
})

describe('changements de niveau', () => {
  it('le choix de départ est consigné, avec sa date', () => {
    const history = started()

    expect(history.startLevels).toEqual({ levels: LEVELS, at: '2026-12-01T06:00:00.000Z' })
    expect(history.levelChanges.map((c) => `${c.exercise} ${c.from}→${c.to} ${c.origin}`)).toEqual([
      'curl-up null→2 start',
      'side-plank null→2 start',
      'bird-dog null→5 start',
    ])
    expect(currentLevels(history)).toEqual(LEVELS)
  })

  it('un changement manuel ne consigne que les exercices modifiés', () => {
    const history = changeLevels(started(), { ...LEVELS, 'side-plank': 4 }, day(5), 'manual')

    expect(history.levelChanges.at(-1)).toEqual({
      exercise: 'side-plank',
      from: 2,
      to: 4,
      at: '2026-12-05T07:00:00.000Z',
      origin: 'manual',
    })
    expect(history.levelChanges).toHaveLength(4)
    expect(currentLevels(history)).toEqual({ ...LEVELS, 'side-plank': 4 })
    expect(changeLevels(history, currentLevels(history)!, day(6), 'manual')).toBe(history)
  })

  it('aucun niveau courant avant le choix de départ', () => {
    expect(currentLevels(emptyHistory())).toBeNull()
  })
})

describe('liste et persistance', () => {
  it('liste les séances de la plus récente à la plus ancienne', () => {
    let history = started()
    for (const [id, d] of [['b', 3], ['a', 2], ['c', 4]] as const) {
      history = recordSession(history, { id, startedAt: day(d), levels: LEVELS, view: runSession(LEVELS) })
    }
    expect(sessionsNewestFirst(history).map((r) => r.id)).toEqual(['c', 'b', 'a'])
  })

  it("survit à la fermeture de l'app", () => {
    const store = new MemoryStore()
    let history = recordSession(started(), { id: 's1', startedAt: day(2), levels: LEVELS, view: runSession(LEVELS) })
    history = rateExercise(history, 's1', 'bird-dog', 'dur')
    saveHistory(store, history)

    expect(loadHistory(store)).toEqual(history)
  })

  it('suit le format de la spec : version de schéma, niveaux de départ, séances, changements, liens vidéo', () => {
    const parsed = JSON.parse(serializeHistory(started()))
    expect(Object.keys(parsed)).toEqual(['schemaVersion', 'startLevels', 'sessions', 'levelChanges', 'videoLinks'])
    expect(parsed.schemaVersion).toBe(1)
  })

  it('rejette un texte qui n’est pas un historique', () => {
    expect(parseHistory('pas du JSON')).toBeNull()
    expect(parseHistory(JSON.stringify({ schemaVersion: 2, sessions: [], levelChanges: [] }))).toBeNull()
    expect(parseHistory(JSON.stringify({ schemaVersion: 1 }))).toBeNull()
    expect(loadHistory(new MemoryStore())).toEqual(emptyHistory())
  })
})

describe('courbe de niveau', () => {
  it('part du niveau de départ, suit chaque changement et finit aujourd’hui', () => {
    let history = started()
    history = changeLevels(history, { ...LEVELS, 'side-plank': 3 }, day(10), 'accepted')
    history = changeLevels(history, { ...LEVELS, 'side-plank': 2 }, day(20), 'break')
    history = changeLevels(history, { ...LEVELS, 'side-plank': 4, 'curl-up': 1 }, day(25), 'manual')

    expect(levelSeries(history, 'side-plank', day(30))).toEqual([
      { at: '2026-12-01T06:00:00.000Z', level: 2, origin: 'start' },
      { at: '2026-12-10T07:00:00.000Z', level: 3, origin: 'accepted' },
      { at: '2026-12-20T07:00:00.000Z', level: 2, origin: 'break' },
      { at: '2026-12-25T07:00:00.000Z', level: 4, origin: 'manual' },
      { at: '2026-12-30T07:00:00.000Z', level: 4, origin: null },
    ])
    expect(levelSeries(history, 'bird-dog', day(30))).toEqual([
      { at: '2026-12-01T06:00:00.000Z', level: 5, origin: 'start' },
      { at: '2026-12-30T07:00:00.000Z', level: 5, origin: null },
    ])
  })

  it('vide avant le choix de départ', () => {
    expect(levelSeries(emptyHistory(), 'curl-up', day(1))).toEqual([])
  })
})

describe('export et import', () => {
  function fullHistory(): History {
    let history = recordSession(started(), { id: 'a', startedAt: day(2), levels: LEVELS, view: runSession(LEVELS) })
    history = rateExercise(history, 'a', 'curl-up', 'facile')
    history = recordSession(history, { id: 'b', startedAt: day(3), levels: LEVELS, view: runSession(LEVELS, s(160)) })
    history = changeLevels(history, { ...LEVELS, 'bird-dog': 6 }, day(4), 'manual')
    return setVideoLink(history, 'genoux', 'https://example.com/v')
  }

  it('exporter puis importer restitue un historique identique', () => {
    const history = fullHistory()
    expect(importHistory(exportHistory(history))).toEqual({ ok: true, history })
  })

  it('le fichier ne contient ni préférences de l’appareil ni jeton', () => {
    const text = exportHistory(fullHistory())
    expect(Object.keys(JSON.parse(text))).toEqual(['schemaVersion', 'startLevels', 'sessions', 'levelChanges', 'videoLinks'])
    expect(text).not.toMatch(/beeps|voice|vibrations|sideMode|holdSeconds|token|jeton/)
  })

  it('refuse un fichier invalide avec un message clair', () => {
    const results = [
      importHistory('{ pas du json'),
      importHistory('[1, 2, 3]'),
      importHistory(JSON.stringify({ schemaVersion: 2, sessions: [], levelChanges: [] })),
      importHistory(JSON.stringify({ schemaVersion: 1, sessions: [{ id: 3 }], levelChanges: [], startLevels: null })),
    ]
    expect(results.map((r) => r.ok)).toEqual([false, false, false, false])
    expect(results.map((r) => (r.ok ? '' : r.error))).toEqual([
      'Ce fichier n’est pas un fichier JSON lisible.',
      'Ce fichier n’est pas un historique McGill Big Three.',
      'Version d’historique inconnue (2) : seule la version 1 est prise en charge.',
      'Cet historique est incomplet ou abîmé : rien n’a été importé.',
    ])
  })
})
