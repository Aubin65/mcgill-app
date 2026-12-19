import type { BeepKind, Signals } from '../core/ports.ts'

type AudioSessionNavigator = Navigator & { audioSession?: { type: string } }
type WebkitWindow = Window & { webkitAudioContext?: typeof AudioContext }

/** Ce que le navigateur sait faire, pour l'afficher à l'utilisateur. */
export interface SignalCapabilities {
  webAudio: boolean
  speech: boolean
  frenchVoice: string | null
  vibration: boolean
  audioSession: boolean
}

export interface WebSignals extends Signals {
  /**
   * À appeler dans un geste de l'utilisateur (tap) : sur iPhone, l'audio et la
   * voix ne fonctionnent qu'une fois déverrouillés par un geste.
   */
  unlock(): Promise<void>
  capabilities(): SignalCapabilities
}

const BEEPS: Record<BeepKind, { frequency: number; durationMs: number }> = {
  countdown: { frequency: 660, durationMs: 150 },
  start: { frequency: 880, durationMs: 350 },
  end: { frequency: 440, durationMs: 450 },
}

function frenchVoice(): SpeechSynthesisVoice | null {
  if (!('speechSynthesis' in window)) return null
  const voices = window.speechSynthesis.getVoices()
  return (
    voices.find((v) => v.lang === 'fr-FR' && v.localService) ??
    voices.find((v) => v.lang === 'fr-FR') ??
    voices.find((v) => v.lang.toLowerCase().startsWith('fr')) ??
    null
  )
}

/** Signaux réels : Web Audio pour les bips, synthèse vocale, Vibration API. */
export function createWebSignals(): WebSignals {
  let context: AudioContext | null = null

  function audioContext(): AudioContext | null {
    if (context) return context
    const Ctor = window.AudioContext ?? (window as WebkitWindow).webkitAudioContext
    if (!Ctor) return null
    context = new Ctor()
    return context
  }

  return {
    async unlock() {
      // Safari : demande une session audio de type « lecture », pour tenter de
      // rester audible même avec le bouton silencieux (si le navigateur le permet).
      const nav = navigator as AudioSessionNavigator
      if (nav.audioSession) {
        try {
          nav.audioSession.type = 'playback'
        } catch {
          // Non supporté : on continue sans.
        }
      }
      const ctx = audioContext()
      if (ctx && ctx.state !== 'running') await ctx.resume()
      // Joue un son inaudible pour activer réellement la sortie audio sur iOS.
      if (ctx) {
        const buffer = ctx.createBuffer(1, 1, 22_050)
        const source = ctx.createBufferSource()
        source.buffer = buffer
        source.connect(ctx.destination)
        source.start()
      }
      // Une première annonce vide, dans le geste, déverrouille la voix sur iOS.
      if ('speechSynthesis' in window) {
        const warmup = new SpeechSynthesisUtterance('')
        warmup.volume = 0
        window.speechSynthesis.speak(warmup)
      }
    },

    beep(kind) {
      const ctx = audioContext()
      if (!ctx) return
      const { frequency, durationMs } = BEEPS[kind]
      const start = ctx.currentTime
      const end = start + durationMs / 1000
      const oscillator = ctx.createOscillator()
      const gain = ctx.createGain()
      oscillator.type = 'sine'
      oscillator.frequency.value = frequency
      gain.gain.setValueAtTime(0.0001, start)
      gain.gain.exponentialRampToValueAtTime(0.6, start + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, end)
      oscillator.connect(gain).connect(ctx.destination)
      oscillator.start(start)
      oscillator.stop(end + 0.05)
    },

    say(text) {
      if (!('speechSynthesis' in window)) return
      const utterance = new SpeechSynthesisUtterance(text)
      utterance.lang = 'fr-FR'
      const voice = frenchVoice()
      if (voice) utterance.voice = voice
      window.speechSynthesis.speak(utterance)
    },

    vibrate(pattern) {
      if ('vibrate' in navigator) navigator.vibrate(pattern)
    },

    capabilities() {
      return {
        webAudio: Boolean(window.AudioContext ?? (window as WebkitWindow).webkitAudioContext),
        speech: 'speechSynthesis' in window,
        frenchVoice: frenchVoice()?.name ?? null,
        vibration: 'vibrate' in navigator,
        audioSession: Boolean((navigator as AudioSessionNavigator).audioSession),
      }
    },
  }
}
