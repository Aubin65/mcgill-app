import { describe, expect, it } from 'vitest'
import { ladder, levelOf, sessionExercises, SUGGESTED_START_LEVELS, topLevel } from './catalog.ts'
import { loadLevels, saveLevels } from './levels.ts'
import { DEFAULT_SESSION_SETTINGS, buildSessionPlan } from './session/plan.ts'
import { createSessionRunner } from './session/runner.ts'
import { FakeClock, MemoryStore, RecordingSignals } from './testing/fakes.ts'

const describeLevel = (exercise: Parameters<typeof ladder>[0]) =>
  ladder(exercise).map((l) => `${l.number}:${l.variant.name}×${l.reps}`)

describe('échelles de niveaux', () => {
  it('génère 6, 8, 10 répétitions par variante, dans l’ordre du catalogue', () => {
    expect(describeLevel('side-plank')).toEqual([
      '1:sur les genoux×6',
      '2:sur les genoux×8',
      '3:sur les genoux×10',
      "4:pieds l'un devant l'autre×6",
      "5:pieds l'un devant l'autre×8",
      "6:pieds l'un devant l'autre×10",
      '7:pieds empilés×6',
      '8:pieds empilés×8',
      '9:pieds empilés×10',
      '10:avec rotation×6',
      '11:avec rotation×8',
      '12:avec rotation×10',
    ])
    expect(topLevel('curl-up')).toBe(9)
    expect(topLevel('bird-dog')).toBe(9)
  })

  it('les niveaux de départ proposés donnent 8 répétitions aux variantes actuelles', () => {
    expect(SUGGESTED_START_LEVELS).toEqual({ 'curl-up': 2, 'side-plank': 2, 'bird-dog': 5 })
    expect(sessionExercises(SUGGESTED_START_LEVELS)).toEqual([
      { exercise: 'curl-up', reps: 8, variant: 'coudes au sol' },
      { exercise: 'side-plank', reps: 8, variant: 'sur les genoux' },
      { exercise: 'bird-dog', reps: 8, variant: 'poing serré, pied fléchi' },
    ])
  })

  it('borne un niveau hors échelle', () => {
    expect(levelOf('curl-up', 0).number).toBe(1)
    expect(levelOf('curl-up', 42).number).toBe(9)
  })
})

describe('séance construite à partir des niveaux', () => {
  it('utilise les répétitions de chaque niveau, annonce la variante et change de jambe à la moitié', () => {
    const settings = {
      ...DEFAULT_SESSION_SETTINGS,
      exercises: sessionExercises({ 'curl-up': 3, 'side-plank': 4, 'bird-dog': 1 }),
    }
    const clock = new FakeClock()
    const signals = new RecordingSignals(clock)
    const runner = createSessionRunner(buildSessionPlan(settings), clock, signals)
    runner.start()
    clock.advance(2_000_000)

    const says = signals.recorded.flatMap((r) => (r.kind === 'say' ? [r.text] : []))
    expect(says).toEqual([
      'Curl-up, coudes au sol. 10 répétitions.',
      'Change de jambe.',
      "Side plank, pieds l'un devant l'autre, côté gauche. 6 répétitions par côté.",
      'Côté droit.',
      'Bird-dog, bras et jambe tendus, côté gauche. 6 répétitions par côté.',
      'Côté droit.',
      'Séance terminée. Bravo !',
    ])
    const starts = signals.recorded.filter((r) => r.kind === 'beep' && r.beep === 'start')
    expect(starts).toHaveLength(10 + 6 * 2 + 6 * 2)

    // Le changement de jambe tombe après la 5e répétition sur 10.
    const holdEnds = signals.recorded.filter((r) => r.kind === 'beep' && r.beep === 'end').map((r) => r.at)
    const legSwitch = signals.recorded.find((r) => r.kind === 'say' && r.text === 'Change de jambe.')!
    expect(holdEnds.filter((at) => at <= legSwitch.at)).toHaveLength(5)
  })
})

describe('enregistrement des niveaux', () => {
  it('rien d’enregistré au premier lancement', () => {
    expect(loadLevels(new MemoryStore())).toBeNull()
  })

  it('retrouve les niveaux choisis, bornés à l’échelle', () => {
    const store = new MemoryStore()
    saveLevels(store, { 'curl-up': 2, 'side-plank': 99, 'bird-dog': 5 })
    expect(loadLevels(store)).toEqual({ 'curl-up': 2, 'side-plank': 12, 'bird-dog': 5 })
  })

  it('ignore un enregistrement incomplet ou illisible', () => {
    const store = new MemoryStore()
    store.set('mcgill.levels.v1', JSON.stringify({ 'curl-up': 2 }))
    expect(loadLevels(store)).toBeNull()
    store.set('mcgill.levels.v1', '{oups')
    expect(loadLevels(store)).toBeNull()
  })
})
