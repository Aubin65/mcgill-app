import { describe, expect, it } from 'vitest'
import { FakeClock, RecordingSignals } from '../testing/fakes.ts'
import { buildSessionPlan, DEFAULT_SESSION_SETTINGS } from './plan.ts'
import { createSessionRunner, END_ANNOUNCEMENT } from './runner.ts'

const s = (seconds: number) => seconds * 1000

function startSession() {
  const clock = new FakeClock()
  const signals = new RecordingSignals(clock)
  const runner = createSessionRunner(buildSessionPlan(DEFAULT_SESSION_SETTINGS), clock, signals)
  runner.start()
  return { clock, signals, runner }
}

const beepsAfter = (signals: RecordingSignals, from: number) =>
  signals.recorded.flatMap((r) => (r.kind === 'beep' && r.at >= from ? [`${r.at / 1000}s ${r.beep}`] : []))

describe('pause et reprise', () => {
  it('fige le chrono et les signaux pendant la pause', () => {
    const { clock, signals, runner } = startSession()
    clock.advance(s(13)) // 3 s dans le premier maintien
    runner.pause()
    const count = signals.recorded.length

    clock.advance(s(120))
    expect(signals.recorded).toHaveLength(count)
    expect(runner.view()).toMatchObject({ status: 'paused', phase: 'hold', remainingMs: s(7), elapsedMs: s(13) })
  })

  it('reprend au temps restant exact, avec la suite des signaux', () => {
    const { clock, signals, runner } = startSession()
    clock.advance(s(13))
    runner.pause()
    clock.advance(s(100)) // pause jusqu'à 113 s
    runner.resume()

    expect(runner.view()).toMatchObject({ status: 'running', phase: 'hold', remainingMs: s(7) })
    clock.advance(s(13))
    // Fin du maintien 7 s après la reprise, puis 3-2-1 du repos et maintien suivant.
    expect(beepsAfter(signals, s(113))).toEqual([
      '120s end',
      '122s countdown',
      '123s countdown',
      '124s countdown',
      '125s start',
    ])
  })

  it("ne rejoue ni l'annonce ni les bips déjà passés quand on reprend en cours de transition", () => {
    const { clock, signals, runner } = startSession()
    clock.advance(s(8)) // pile au deuxième bip du compte à rebours (7 s, 8 s), qui a déjà sonné
    runner.pause()
    clock.advance(s(30))
    runner.resume()
    clock.advance(s(2))

    expect(signals.recorded.filter((r) => r.kind === 'say')).toHaveLength(1)
    expect(beepsAfter(signals, 0)).toEqual(['7s countdown', '8s countdown', '39s countdown', '40s start'])
  })

  it('ne compte pas le temps de pause dans le temps écoulé', () => {
    const { clock, runner } = startSession()
    clock.advance(s(30))
    runner.pause()
    clock.advance(s(300))
    runner.resume()
    clock.advance(s(615 - 30))

    expect(runner.view()).toMatchObject({ status: 'finished', elapsedMs: s(615) })
  })
})

describe("passer l'étape", () => {
  it("pendant une transition : démarre le maintien tout de suite, avec son bip de début", () => {
    const { clock, signals, runner } = startSession()
    clock.advance(s(2))
    runner.skip()

    expect(runner.view()).toMatchObject({ phase: 'hold', position: { exercise: 'curl-up', rep: 1 }, remainingMs: s(10) })
    expect(beepsAfter(signals, 0)).toEqual(['2s start'])
  })

  it('pendant un maintien : le termine avec son bip de fin, puis passe au repos', () => {
    const { clock, signals, runner } = startSession()
    clock.advance(s(12))
    runner.skip()

    expect(runner.view()).toMatchObject({ phase: 'rest', position: { rep: 2 }, remainingMs: s(5) })
    expect(beepsAfter(signals, s(10))).toEqual(['10s start', '12s end'])
  })

  it("annonce l'exercice suivant quand on passe le dernier maintien d'un exercice", () => {
    const { clock, signals, runner } = startSession()
    clock.advance(s(118)) // dernier maintien du Curl-up (115 s à 125 s)
    runner.skip()

    expect(runner.view()).toMatchObject({ phase: 'transition', position: { exercise: 'side-plank', side: 'left' } })
    expect(signals.recorded.at(-1)).toMatchObject({
      at: s(118),
      kind: 'say',
      text: 'Side plank, côté gauche. 8 répétitions par côté.',
    })
  })

  it('pendant une pause : passe à la suite et reprend la séance', () => {
    const { clock, runner } = startSession()
    clock.advance(s(4))
    runner.pause()
    clock.advance(s(20))
    runner.skip()

    expect(runner.view()).toMatchObject({ status: 'running', phase: 'hold', remainingMs: s(10) })
    clock.advance(s(10))
    expect(runner.view()).toMatchObject({ phase: 'rest' })
  })

  it('termine la séance quand on passe la dernière étape', () => {
    const { clock, signals, runner } = startSession()
    clock.advance(s(610))
    runner.skip()

    expect(runner.view().status).toBe('finished')
    expect(signals.recorded.at(-1)).toMatchObject({ kind: 'say', text: END_ANNOUNCEMENT })
  })
})

describe('abandonner', () => {
  it("arrête la séance et garde l'endroit atteint", () => {
    const { clock, runner } = startSession()
    clock.advance(s(160)) // Side plank gauche, 3e répétition (165 s), pendant le repos qui la précède

    runner.abandon()
    expect(runner.view()).toMatchObject({
      status: 'abandoned',
      position: { exercise: 'side-plank', side: 'left', rep: 3, totalReps: 8 },
      elapsedMs: s(160),
    })
  })

  it("n'émet plus aucun signal, pas même l'annonce de fin", () => {
    const { clock, signals, runner } = startSession()
    clock.advance(s(30))
    runner.abandon()
    const count = signals.recorded.length

    clock.advance(s(700))
    expect(signals.recorded).toHaveLength(count)
    expect(signals.recorded.some((r) => r.kind === 'say' && r.text === END_ANNOUNCEMENT)).toBe(false)
  })

  it('fonctionne aussi pendant une pause, et ignore ensuite pause, reprise et passer', () => {
    const { clock, runner } = startSession()
    clock.advance(s(30))
    runner.pause()
    runner.abandon()
    runner.resume()
    runner.skip()
    runner.pause()

    expect(runner.view().status).toBe('abandoned')
  })
})
