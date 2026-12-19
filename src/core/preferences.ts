// Préférences de l'appareil : propres à chaque téléphone, jamais synchronisées.

import type { KeyValueStore } from './ports.ts'
import { DEFAULT_SESSION_SETTINGS, type SessionSettings, type SideMode } from './session/plan.ts'
import type { SignalPreferences } from './signalMixer.ts'

export interface DevicePreferences extends SignalPreferences {
  sideMode: SideMode
  warmup: boolean
  /** Durée d'un maintien, en secondes. */
  holdSeconds: number
}

export const DEFAULT_PREFERENCES: DevicePreferences = {
  beeps: true,
  voice: true,
  vibrations: true,
  sideMode: 'blocks',
  warmup: true,
  holdSeconds: 10,
}

export const HOLD_SECONDS_MIN = 5
export const HOLD_SECONDS_MAX = 30

const STORAGE_KEY = 'mcgill.preferences.v1'

function clampHold(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_PREFERENCES.holdSeconds
  return Math.min(HOLD_SECONDS_MAX, Math.max(HOLD_SECONDS_MIN, Math.round(value)))
}

/** Lit les préférences ; toute valeur absente ou invalide reprend sa valeur par défaut. */
export function loadPreferences(store: KeyValueStore): DevicePreferences {
  const raw = store.get(STORAGE_KEY)
  if (!raw) return { ...DEFAULT_PREFERENCES }
  let parsed: Record<string, unknown>
  try {
    const value: unknown = JSON.parse(raw)
    if (typeof value !== 'object' || value === null) return { ...DEFAULT_PREFERENCES }
    parsed = value as Record<string, unknown>
  } catch {
    return { ...DEFAULT_PREFERENCES }
  }
  const bool = (key: keyof DevicePreferences) =>
    typeof parsed[key] === 'boolean' ? (parsed[key] as boolean) : (DEFAULT_PREFERENCES[key] as boolean)
  return {
    beeps: bool('beeps'),
    voice: bool('voice'),
    vibrations: bool('vibrations'),
    warmup: bool('warmup'),
    sideMode: parsed.sideMode === 'alternate' ? 'alternate' : 'blocks',
    holdSeconds: clampHold(parsed.holdSeconds),
  }
}

export function savePreferences(store: KeyValueStore, preferences: DevicePreferences): void {
  store.set(STORAGE_KEY, JSON.stringify({ ...preferences, holdSeconds: clampHold(preferences.holdSeconds) }))
}

/** Réglages de séance qui découlent des préférences de l'appareil. */
export function sessionSettingsFrom(
  preferences: DevicePreferences,
  base: SessionSettings = DEFAULT_SESSION_SETTINGS,
): SessionSettings {
  return {
    ...base,
    holdMs: clampHold(preferences.holdSeconds) * 1000,
    sideMode: preferences.sideMode,
    warmup: preferences.warmup,
  }
}
