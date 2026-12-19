import { describe, expect, it } from 'vitest'
import {
  DEFAULT_PREFERENCES,
  HOLD_SECONDS_MAX,
  loadPreferences,
  savePreferences,
  sessionSettingsFrom,
  type DevicePreferences,
} from './preferences.ts'
import { buildSessionPlan, WARMUP_ANNOUNCEMENT } from './session/plan.ts'
import { createSessionRunner } from './session/runner.ts'
import { createSignalMixer } from './signalMixer.ts'
import { FakeClock, MemoryStore, RecordingSignals } from './testing/fakes.ts'

const s = (seconds: number) => seconds * 1000

function startSession(preferences: Partial<DevicePreferences> = {}) {
  const prefs = { ...DEFAULT_PREFERENCES, warmup: false, ...preferences }
  const clock = new FakeClock()
  const output = new RecordingSignals(clock)
  const mixer = createSignalMixer(output, prefs)
  const runner = createSessionRunner(buildSessionPlan(sessionSettingsFrom(prefs)), clock, mixer)
  runner.start()
  return { clock, output, mixer, runner }
}

const kinds = (output: RecordingSignals) => new Set(output.recorded.map((r) => r.kind))

describe('sourdine et réglages des signaux', () => {
  it('la sourdine coupe les bips et la voix, mais garde les vibrations', () => {
    const { clock, output, mixer } = startSession()
    clock.advance(s(1)) // l'annonce de départ est déjà partie
    mixer.setMuted(true)
    const before = output.recorded.length
    clock.advance(s(60))

    expect(new Set(output.recorded.slice(before).map((r) => r.kind))).toEqual(new Set(['vibrate']))
  })

  it('remettre le son rétablit bips et voix', () => {
    const { clock, output, mixer } = startSession()
    mixer.setMuted(true)
    clock.advance(s(30))
    mixer.setMuted(false)
    clock.advance(s(30))

    expect(output.recorded.some((r) => r.kind === 'beep' && r.at > s(30))).toBe(true)
  })

  it('applique séparément les réglages bips, voix et vibrations', () => {
    const noBeeps = startSession({ beeps: false })
    noBeeps.clock.advance(s(130))
    expect(kinds(noBeeps.output)).toEqual(new Set(['say', 'vibrate']))

    const noVoice = startSession({ voice: false })
    noVoice.clock.advance(s(130))
    expect(kinds(noVoice.output)).toEqual(new Set(['beep', 'vibrate']))

    const noVibrations = startSession({ vibrations: false })
    noVibrations.clock.advance(s(130))
    expect(kinds(noVibrations.output)).toEqual(new Set(['beep', 'say']))
  })
})

describe('mode des côtés', () => {
  function sidesOf(sideMode: DevicePreferences['sideMode']) {
    const { clock, runner } = startSession({ sideMode })
    const order: string[] = []
    runner.onChange(() => {
      const view = runner.view()
      if (view.phase === 'hold' && view.position?.exercise === 'side-plank') {
        order.push(`${view.position.side === 'left' ? 'G' : 'D'}${view.position.rep}`)
      }
    })
    clock.advance(s(1000))
    return order
  }

  it('par blocs : 8 à gauche, puis 8 à droite', () => {
    expect(sidesOf('blocks').join(' ')).toBe('G1 G2 G3 G4 G5 G6 G7 G8 D1 D2 D3 D4 D5 D6 D7 D8')
  })

  it('en alternance : G, D, G, D…', () => {
    expect(sidesOf('alternate').join(' ')).toBe('G1 D1 G2 D2 G3 D3 G4 D4 G5 D5 G6 D6 G7 D7 G8 D8')
  })

  it("en alternance, annonce le côté à chaque changement et ne touche pas au Curl-up", () => {
    const { clock, output } = startSession({ sideMode: 'alternate' })
    clock.advance(s(150))
    const says = output.recorded.flatMap((r) => (r.kind === 'say' ? [`${r.at / 1000}s ${r.text}`] : []))

    expect(says).toEqual([
      '0s Curl-up. 8 répétitions.',
      '65s Change de jambe.',
      '125s Side plank, côté gauche. 8 répétitions par côté.',
      '145s Côté droit.',
    ])
  })
})

describe('échauffement Cat-camel', () => {
  it("s'ajoute en début de séance quand il est activé", () => {
    const { clock, output, runner } = startSession({ warmup: true })

    expect(runner.view()).toMatchObject({ phase: 'warmup', position: null, next: { exercise: 'curl-up', rep: 1 } })
    expect(output.recorded[0]).toMatchObject({ at: 0, kind: 'say', text: WARMUP_ANNOUNCEMENT })

    clock.advance(s(30))
    expect(runner.view()).toMatchObject({ phase: 'transition', position: { exercise: 'curl-up' } })
    expect(runner.view().totalMs).toBe(s(615 + 30))
  })

  it("disparaît quand il est désactivé", () => {
    const { runner } = startSession({ warmup: false })
    expect(runner.view()).toMatchObject({ phase: 'transition', totalMs: s(615) })
  })
})

describe('durée de maintien personnalisée', () => {
  it("s'applique à tous les maintiens", () => {
    const { clock, output } = startSession({ holdSeconds: 15 })
    clock.advance(s(2000))
    const starts = output.recorded.filter((r) => r.kind === 'beep' && r.beep === 'start').map((r) => r.at)
    const ends = output.recorded.filter((r) => r.kind === 'beep' && r.beep === 'end').map((r) => r.at)

    expect(starts).toHaveLength(40)
    expect(ends.map((end, i) => end - starts[i])).toEqual(Array(40).fill(s(15)))
  })
})

describe('enregistrement des préférences', () => {
  it('reprend les valeurs par défaut au premier lancement', () => {
    expect(loadPreferences(new MemoryStore())).toEqual(DEFAULT_PREFERENCES)
    expect(DEFAULT_PREFERENCES).toMatchObject({ warmup: true, sideMode: 'blocks', holdSeconds: 10 })
  })

  it('retrouve les préférences enregistrées, comme après une fermeture de l’app', () => {
    const store = new MemoryStore()
    const prefs: DevicePreferences = {
      beeps: false,
      voice: true,
      vibrations: false,
      sideMode: 'alternate',
      warmup: false,
      holdSeconds: 12,
    }
    savePreferences(store, prefs)

    expect(loadPreferences(store)).toEqual(prefs)
  })

  it('ignore les valeurs invalides et borne la durée de maintien', () => {
    const store = new MemoryStore()
    store.set('mcgill.preferences.v1', JSON.stringify({ beeps: 'oui', sideMode: 'zigzag', holdSeconds: 500 }))
    expect(loadPreferences(store)).toEqual({ ...DEFAULT_PREFERENCES, holdSeconds: HOLD_SECONDS_MAX })

    store.set('mcgill.preferences.v1', 'pas du JSON')
    expect(loadPreferences(store)).toEqual(DEFAULT_PREFERENCES)
  })
})
