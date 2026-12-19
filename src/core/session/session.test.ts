import { describe, expect, it } from 'vitest'
import { FakeClock, RecordingSignals, type RecordedSignal } from '../testing/fakes.ts'
import {
  buildSessionPlan,
  DEFAULT_SESSION_SETTINGS,
  LEG_SWITCH_ANNOUNCEMENT,
  type SessionSettings,
} from './plan.ts'
import { createSessionRunner, END_ANNOUNCEMENT } from './runner.ts'

const s = (seconds: number) => seconds * 1000

function startSession(settings: SessionSettings = DEFAULT_SESSION_SETTINGS) {
  const clock = new FakeClock()
  const signals = new RecordingSignals(clock)
  const runner = createSessionRunner(buildSessionPlan(settings), clock, signals)
  runner.start()
  return { clock, signals, runner }
}

const says = (recorded: RecordedSignal[]) =>
  recorded.flatMap((r) => (r.kind === 'say' ? [`${r.at / 1000}s ${r.text}`] : []))

const beepsBetween = (recorded: RecordedSignal[], from: number, to: number) =>
  recorded.flatMap((r) => (r.kind === 'beep' && r.at >= from && r.at <= to ? [`${r.at / 1000}s ${r.beep}`] : []))

describe('séance guidée par défaut', () => {
  it('dure 10 min 15 s : 40 maintiens de 10 s, repos et transitions compris', () => {
    const { clock, runner } = startSession()
    expect(runner.view().totalMs).toBe(s(615))

    clock.advance(s(614))
    expect(runner.view().status).toBe('running')
    clock.advance(s(1))
    expect(runner.view().status).toBe('finished')
  })

  it("annonce chaque exercice, chaque côté, le changement de jambe et la fin, dans l'ordre", () => {
    const { clock, signals } = startSession()
    clock.advance(s(700))

    expect(says(signals.recorded)).toEqual([
      '0s Curl-up. 8 répétitions.',
      `65s ${LEG_SWITCH_ANNOUNCEMENT}`,
      '125s Side plank, côté gauche. 8 répétitions par côté.',
      '250s Côté droit.',
      '370s Bird-dog, côté gauche. 8 répétitions par côté.',
      '495s Côté droit.',
      `615s ${END_ANNOUNCEMENT}`,
    ])
  })

  it('fait précéder chaque maintien du 3-2-1, et le borne par un bip de début et de fin', () => {
    const { clock, signals } = startSession()
    clock.advance(s(26))

    expect(beepsBetween(signals.recorded, 0, s(26))).toEqual([
      '7s countdown',
      '8s countdown',
      '9s countdown',
      '10s start',
      '20s end',
      '22s countdown',
      '23s countdown',
      '24s countdown',
      '25s start',
    ])
  })

  it('annonce le changement de jambe du Curl-up une seule fois, après la 4e répétition sur 8', () => {
    const { clock, signals, runner } = startSession()

    clock.advance(s(65))
    expect(runner.view()).toMatchObject({ phase: 'rest', position: { exercise: 'curl-up', rep: 5 } })

    clock.advance(s(700))
    const legSwitches = signals.recorded.filter((r) => r.kind === 'say' && r.text === LEG_SWITCH_ANNOUNCEMENT)
    expect(legSwitches.map((r) => r.at)).toEqual([s(65)])
  })

  it('place le changement de jambe à la moitié du nombre de répétitions', () => {
    const { clock, signals } = startSession({
      ...DEFAULT_SESSION_SETTINGS,
      exercises: [{ exercise: 'curl-up', reps: 6 }],
    })
    clock.advance(s(200))

    // Transition 10 s, puis répétitions toutes les 15 s : la 4e commence à 10 + 3 × 15 = 55 s.
    expect(says(signals.recorded)).toContain(`50s ${LEG_SWITCH_ANNOUNCEMENT}`)
  })

  it("enchaîne les côtés par blocs : 8 à gauche, puis 8 à droite", () => {
    const { clock, runner } = startSession()
    const sides: string[] = []
    runner.onChange(() => {
      const view = runner.view()
      if (view.phase === 'hold' && view.position?.exercise === 'side-plank') {
        sides.push(`${view.position.side}${view.position.rep}`)
      }
    })
    clock.advance(s(700))

    expect(sides).toEqual([
      ...Array.from({ length: 8 }, (_, i) => `left${i + 1}`),
      ...Array.from({ length: 8 }, (_, i) => `right${i + 1}`),
    ])
  })

  it("donne à l'écran l'exercice, le côté, le chrono et « n / total »", () => {
    const { clock, runner } = startSession()

    clock.advance(s(3))
    expect(runner.view()).toMatchObject({
      status: 'running',
      phase: 'transition',
      position: { exercise: 'curl-up', side: null, rep: 1, totalReps: 8 },
      next: { exercise: 'curl-up', rep: 1 },
      remainingMs: s(7),
    })

    clock.advance(s(9))
    expect(runner.view()).toMatchObject({
      phase: 'hold',
      position: { exercise: 'curl-up', rep: 1, totalReps: 8 },
      next: { exercise: 'curl-up', rep: 2 },
      remainingMs: s(8),
      elapsedMs: s(12),
    })

    clock.advance(s(240 - 12))
    expect(runner.view()).toMatchObject({
      phase: 'hold',
      position: { exercise: 'side-plank', side: 'left', rep: 8, totalReps: 8 },
      next: { exercise: 'side-plank', side: 'right', rep: 1 },
    })
  })

  it('accompagne chaque début et chaque fin de maintien d’une vibration', () => {
    const { clock, signals } = startSession()
    clock.advance(s(700))

    const vibrations = signals.recorded.filter((r) => r.kind === 'vibrate')
    expect(vibrations).toHaveLength(80)
    expect(vibrations[0]).toMatchObject({ at: s(10), pattern: [200] })
    expect(vibrations[1]).toMatchObject({ at: s(20), pattern: [100, 100, 100] })
  })

  it("n'émet plus rien une fois la séance terminée", () => {
    const { clock, signals } = startSession()
    clock.advance(s(615))
    const count = signals.recorded.length

    clock.advance(s(600))
    expect(signals.recorded).toHaveLength(count)
    expect(signals.recorded.at(-1)).toMatchObject({ kind: 'say', text: END_ANNOUNCEMENT })
  })

  it("s'arrête net quand l'écran est quitté", () => {
    const { clock, signals, runner } = startSession()
    clock.advance(s(30))
    const count = signals.recorded.length

    runner.dispose()
    clock.advance(s(700))
    expect(signals.recorded).toHaveLength(count)
  })
})
