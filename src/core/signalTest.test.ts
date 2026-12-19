import { describe, expect, it } from 'vitest'
import { playSequence, sequenceDuration, signalTestSequence, TEST_HOLD_MS } from './signalTest.ts'
import { FakeClock, RecordingSignals } from './testing/fakes.ts'

describe('test des signaux', () => {
  it('émet annonce, 3-2-1, bip de début, maintien puis bip de fin, aux bons instants', () => {
    const clock = new FakeClock()
    const signals = new RecordingSignals(clock)

    playSequence(signalTestSequence(), clock, signals)
    clock.advance(60_000)

    const timeline = signals.recorded.map((s) =>
      s.kind === 'beep' ? `${s.at} bip:${s.beep}` : s.kind === 'say' ? `${s.at} voix` : `${s.at} vibration`,
    )
    expect(timeline).toEqual([
      '0 voix',
      '1000 bip:countdown',
      '2000 bip:countdown',
      '3000 bip:countdown',
      '4000 bip:start',
      '4000 vibration',
      `${4000 + TEST_HOLD_MS} bip:end`,
      `${4000 + TEST_HOLD_MS} vibration`,
      `${4500 + TEST_HOLD_MS} voix`,
    ])
  })

  it("annonce l'exercice et le côté en français", () => {
    const clock = new FakeClock()
    const signals = new RecordingSignals(clock)

    playSequence(signalTestSequence(), clock, signals)
    clock.advance(0)

    expect(signals.recorded).toEqual([
      { at: 0, kind: 'say', text: 'Test des signaux. Side plank, côté droit.' },
    ])
  })

  it('prévient quand la séquence est terminée, pas avant', () => {
    const clock = new FakeClock()
    const signals = new RecordingSignals(clock)
    const sequence = signalTestSequence()
    let done = false

    playSequence(sequence, clock, signals, () => {
      done = true
    })

    clock.advance(sequenceDuration(sequence) - 1)
    expect(done).toBe(false)
    clock.advance(1)
    expect(done).toBe(true)
  })

  it("n'émet plus rien une fois arrêtée", () => {
    const clock = new FakeClock()
    const signals = new RecordingSignals(clock)

    const stop = playSequence(signalTestSequence(), clock, signals)
    clock.advance(2_500)
    stop()
    clock.advance(60_000)

    expect(signals.recorded.map((s) => s.at)).toEqual([0, 1000, 2000])
  })
})
