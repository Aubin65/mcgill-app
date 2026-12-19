import { describe, expect, it } from 'vitest'
import { SUGGESTED_START_LEVELS, type Levels } from './catalog.ts'
import {
  changeLevels,
  chooseStartLevels,
  currentLevels,
  emptyHistory,
  type Feeling,
  type History,
  type SessionRecord,
} from './history.ts'
import { acceptProposal, progress, proposals } from './progression.ts'
import type { ExerciseId } from './session/plan.ts'

const START = Date.UTC(2026, 0, 1, 7)
const DAY = 24 * 60 * 60 * 1000
const at = (day: number) => new Date(START + day * DAY)

let counter = 0

/** Ajoute une séance (le jour `day`) aux niveaux courants, avec le même ressenti partout sauf précision. */
function addSession(
  history: History,
  day: number,
  feeling: Feeling | null,
  options: { status?: SessionRecord['status']; only?: Partial<Record<ExerciseId, Feeling | null>> } = {},
): History {
  const feelings: SessionRecord['feelings'] = {}
  for (const exercise of ['curl-up', 'side-plank', 'bird-dog'] as const) {
    const f = options.only && exercise in options.only ? options.only[exercise] : feeling
    if (f) feelings[exercise] = f
  }
  const record: SessionRecord = {
    id: `s${++counter}`,
    startedAt: at(day).toISOString(),
    durationMs: 615_000,
    status: options.status ?? 'completed',
    reached: options.status === 'abandoned' ? { exercise: 'bird-dog', side: 'left', rep: 1, totalReps: 8 } : null,
    levels: currentLevels(history)!,
    feelings: options.status === 'abandoned' ? {} : feelings,
  }
  return { ...history, sessions: [...history.sessions, record] }
}

/** `count` séances quotidiennes à partir du jour `from`, avec les ressentis donnés (le dernier se répète). */
function addDays(history: History, from: number, feelings: (Feeling | null)[], count = feelings.length): History {
  let h = history
  for (let i = 0; i < count; i++) h = addSession(h, from + i, feelings[Math.min(i, feelings.length - 1)])
  return h
}

const start = (levels: Levels = SUGGESTED_START_LEVELS) => chooseStartLevels(emptyHistory(), levels, at(0))
const proposalFor = (history: History, exercise: ExerciseId, day: number) =>
  proposals(history, at(day)).find((p) => p.exercise === exercise) ?? null

describe('montée de niveau', () => {
  it('proposée à la 14e séance au niveau avec les 3 dernières « facile »', () => {
    const history = addDays(start(), 1, ['ok', ...Array(10).fill('ok'), 'facile', 'facile', 'facile'], 14)

    expect(proposalFor(history, 'side-plank', 15)).toEqual({ exercise: 'side-plank', from: 2, to: 3, reason: 'level-up' })
  })

  it('pas à la 13e séance', () => {
    const history = addDays(start(), 1, [...Array(10).fill('ok'), 'facile', 'facile', 'facile'], 13)
    expect(proposalFor(history, 'side-plank', 14)).toBeNull()
  })

  it("pas si l'une des 3 dernières n'est pas « facile » (ou n'est pas notée)", () => {
    const okInside = addDays(start(), 1, [...Array(11).fill('facile'), 'ok', 'facile', 'facile'], 14)
    expect(proposalFor(okInside, 'curl-up', 15)).toBeNull()

    const unrated = addDays(start(), 1, [...Array(13).fill('facile'), null], 14)
    expect(proposalFor(unrated, 'curl-up', 15)).toBeNull()
  })
})

describe('descente de niveau', () => {
  it('proposée après 2 « dur » consécutifs', () => {
    const history = addDays(start(), 1, ['ok', 'dur', 'dur'])
    expect(proposalFor(history, 'bird-dog', 4)).toEqual({ exercise: 'bird-dog', from: 5, to: 4, reason: 'too-hard' })
  })

  it('pas après un seul « dur », ni quand les deux ne se suivent pas', () => {
    expect(proposalFor(addDays(start(), 1, ['ok', 'dur']), 'bird-dog', 3)).toBeNull()
    expect(proposalFor(addDays(start(), 1, ['dur', 'ok', 'dur']), 'bird-dog', 4)).toBeNull()
  })

  it("proposée sur tous les exercices après 7 jours ou plus d'arrêt, pas après 6", () => {
    const history = addDays(start(), 1, ['ok']) // dernière séance : jour 1

    expect(proposals(history, at(7))).toEqual([]) // 6 jours après
    expect(proposals(history, at(8))).toEqual([
      { exercise: 'curl-up', from: 2, to: 1, reason: 'break' },
      { exercise: 'side-plank', from: 2, to: 1, reason: 'break' },
      { exercise: 'bird-dog', from: 5, to: 4, reason: 'break' },
    ])
  })

  it('jamais sous le niveau 1', () => {
    const history = addDays(start({ 'curl-up': 1, 'side-plank': 1, 'bird-dog': 1 }), 1, ['dur', 'dur'])
    expect(proposals(history, at(3))).toEqual([])
    expect(proposals(history, at(30))).toEqual([])
  })
})

describe('séances abandonnées', () => {
  it('ignorées par toutes les règles', () => {
    // 13 séances terminées « facile » + une abandonnée : pas de 14e séance.
    let history = addDays(start(), 1, ['facile'], 13)
    history = addSession(history, 14, null, { status: 'abandoned' })
    expect(proposalFor(history, 'curl-up', 15)).toBeNull()

    // Une abandonnée ne casse pas une série de « dur ».
    let hard = addSession(start(), 1, 'dur')
    hard = addSession(hard, 2, null, { status: 'abandoned' })
    hard = addSession(hard, 3, 'dur')
    expect(proposalFor(hard, 'curl-up', 4)?.reason).toBe('too-hard')

    // Une abandonnée ne compte pas comme dernière séance pour l'arrêt.
    let pause = addSession(start(), 1, 'ok')
    pause = addSession(pause, 5, null, { status: 'abandoned' })
    expect(proposals(pause, at(8)).map((p) => p.reason)).toEqual(['break', 'break', 'break'])
  })
})

describe('accepter ou refuser', () => {
  it('accepter applique le niveau, le consigne et remet le compteur à zéro', () => {
    const history = addDays(start(), 1, ['facile'], 14)
    const proposal = proposalFor(history, 'side-plank', 15)!
    const accepted = acceptProposal(history, proposal, at(15))

    expect(currentLevels(accepted)?.['side-plank']).toBe(3)
    expect(accepted.levelChanges.at(-1)).toMatchObject({ exercise: 'side-plank', from: 2, to: 3, origin: 'accepted' })
    const sidePlank = progress(accepted, at(15)).find((p) => p.exercise === 'side-plank')!
    expect(sidePlank).toMatchObject({ level: 3, sessionsAtLevel: 0, proposal: null })
  })

  it("accepter une descente après arrêt la consigne comme reprise après arrêt", () => {
    const history = addDays(start(), 1, ['ok'])
    const proposal = proposalFor(history, 'bird-dog', 10)!
    expect(acceptProposal(history, proposal, at(10)).levelChanges.at(-1)).toMatchObject({ origin: 'break', to: 4 })
  })

  it('refuser (ne rien changer) conserve les compteurs : la proposition revient à la séance suivante', () => {
    let history = addDays(start(), 1, ['facile'], 14)
    expect(proposalFor(history, 'curl-up', 15)).not.toBeNull()

    history = addSession(history, 15, 'facile') // séance faite sans accepter
    const curlUp = progress(history, at(16)).find((p) => p.exercise === 'curl-up')!
    expect(curlUp.sessionsAtLevel).toBe(15)
    expect(curlUp.proposal?.reason).toBe('level-up')
  })

  it('un changement manuel remet aussi le compteur à zéro', () => {
    let history = addDays(start(), 1, ['facile'], 14)
    history = changeLevels(history, { ...currentLevels(history)!, 'curl-up': 1 }, at(14.5), 'manual')
    const curlUp = progress(history, at(15)).find((p) => p.exercise === 'curl-up')!
    expect(curlUp).toMatchObject({ level: 1, sessionsAtLevel: 0, proposal: null })
  })
})

describe('mode entretien et progression visible', () => {
  it('pas de montée au dernier niveau : mode entretien', () => {
    const history = addDays(start({ 'curl-up': 9, 'side-plank': 12, 'bird-dog': 9 }), 1, ['facile'], 20)
    const all = progress(history, at(21))

    expect(all.every((p) => p.maintenance && p.proposal === null)).toBe(true)
  })

  it('montre les séances au niveau et les ressentis récents', () => {
    const history = addDays(start(), 1, ['ok', 'facile', 'dur', 'facile', 'facile'])
    const curlUp = progress(history, at(6)).find((p) => p.exercise === 'curl-up')!

    expect(curlUp).toEqual({
      exercise: 'curl-up',
      level: 2,
      sessionsAtLevel: 5,
      sessionsRequired: 14,
      recentFeelings: ['dur', 'facile', 'facile'],
      maintenance: false,
      proposal: null,
    })
  })
})
