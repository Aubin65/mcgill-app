// Historique : séances, ressentis et changements de niveau.
// C'est le contenu exporté et synchronisé (les préférences de l'appareil n'en font pas partie).

import { EXERCISE_ORDER, type Levels } from './catalog.ts'
import { clampLevel } from './levels.ts'
import type { KeyValueStore } from './ports.ts'
import type { ExerciseId, Position } from './session/plan.ts'
import type { SessionView } from './session/runner.ts'

export const SCHEMA_VERSION = 1

export type Feeling = 'facile' | 'ok' | 'dur'
export const FEELINGS: Feeling[] = ['facile', 'ok', 'dur']

export interface SessionRecord {
  id: string
  /** Date et heure de début (ISO 8601). */
  startedAt: string
  durationMs: number
  status: 'completed' | 'abandoned'
  /** L'étape atteinte, pour une séance abandonnée (null si abandonnée pendant l'échauffement). */
  reached: Position | null
  /** Niveau utilisé pour chaque exercice. */
  levels: Levels
  /** Ressenti par exercice terminé. */
  feelings: Partial<Record<ExerciseId, Feeling>>
}

/** Origine d'un changement de niveau. */
export type LevelChangeOrigin = 'start' | 'accepted' | 'manual' | 'break'

export interface LevelChange {
  exercise: ExerciseId
  /** null pour le choix de départ. */
  from: number | null
  to: number
  at: string
  origin: LevelChangeOrigin
}

export interface History {
  schemaVersion: typeof SCHEMA_VERSION
  startLevels: { levels: Levels; at: string } | null
  sessions: SessionRecord[]
  levelChanges: LevelChange[]
  /** Liens vidéo optionnels, par identifiant de variante. */
  videoLinks: Record<string, string>
}

export function emptyHistory(): History {
  return { schemaVersion: SCHEMA_VERSION, startLevels: null, sessions: [], levelChanges: [], videoLinks: {} }
}

/** Les niveaux courants : ceux de départ, puis chaque changement dans l'ordre. Null avant le choix de départ. */
export function currentLevels(history: History): Levels | null {
  if (!history.startLevels) return null
  const levels = { ...history.startLevels.levels }
  for (const change of history.levelChanges) levels[change.exercise] = change.to
  return levels
}

/** Choix des niveaux de départ (premier lancement), consigné aussi comme changements de niveau. */
export function chooseStartLevels(history: History, levels: Levels, at: Date): History {
  const iso = at.toISOString()
  const clamped = clampAll(levels)
  return {
    ...history,
    startLevels: { levels: clamped, at: iso },
    levelChanges: [
      ...history.levelChanges,
      ...EXERCISE_ORDER.map((exercise): LevelChange => ({
        exercise,
        from: null,
        to: clamped[exercise],
        at: iso,
        origin: 'start',
      })),
    ],
  }
}

/** Change le niveau d'exercices ; seuls les niveaux réellement modifiés sont consignés. */
export function changeLevels(history: History, levels: Levels, at: Date, origin: Exclude<LevelChangeOrigin, 'start'>): History {
  const current = currentLevels(history)
  if (!current) return chooseStartLevels(history, levels, at)
  const changes = EXERCISE_ORDER.flatMap((exercise): LevelChange[] => {
    const to = clampLevel(exercise, levels[exercise])
    return to === current[exercise] ? [] : [{ exercise, from: current[exercise], to, at: at.toISOString(), origin }]
  })
  return changes.length ? { ...history, levelChanges: [...history.levelChanges, ...changes] } : history
}

/**
 * Les exercices terminés d'une séance : tous si elle est terminée ; si elle est abandonnée,
 * ceux qui précèdent l'exercice où elle s'est arrêtée.
 */
export function completedExercises(record: Pick<SessionRecord, 'status' | 'reached'>): ExerciseId[] {
  if (record.status === 'completed') return [...EXERCISE_ORDER]
  if (!record.reached) return []
  return EXERCISE_ORDER.slice(0, EXERCISE_ORDER.indexOf(record.reached.exercise))
}

/** Enregistre une séance terminée ou abandonnée, à partir de la vue finale du déroulement. */
export function recordSession(
  history: History,
  session: { id: string; startedAt: Date; levels: Levels; view: SessionView },
): History {
  const { view } = session
  if (view.status !== 'finished' && view.status !== 'abandoned') {
    throw new Error(`Séance non terminée (statut ${view.status})`)
  }
  const record: SessionRecord = {
    id: session.id,
    startedAt: session.startedAt.toISOString(),
    durationMs: Math.round(view.elapsedMs),
    status: view.status === 'finished' ? 'completed' : 'abandoned',
    reached: view.status === 'abandoned' ? view.position : null,
    levels: { ...session.levels },
    feelings: {},
  }
  return { ...history, sessions: [...history.sessions, record] }
}

/** Note le ressenti d'un exercice terminé ; ignoré pour un exercice non terminé. */
export function rateExercise(history: History, sessionId: string, exercise: ExerciseId, feeling: Feeling): History {
  return {
    ...history,
    sessions: history.sessions.map((s) =>
      s.id === sessionId && completedExercises(s).includes(exercise)
        ? { ...s, feelings: { ...s.feelings, [exercise]: feeling } }
        : s,
    ),
  }
}

/** Les séances, de la plus récente à la plus ancienne. */
export function sessionsNewestFirst(history: History): SessionRecord[] {
  return [...history.sessions].sort((a, b) => b.startedAt.localeCompare(a.startedAt))
}

function clampAll(levels: Levels): Levels {
  const clamped = {} as Levels
  for (const exercise of EXERCISE_ORDER) clamped[exercise] = clampLevel(exercise, levels[exercise])
  return clamped
}

// --- Lecture et enregistrement ---

const STORAGE_KEY = 'mcgill.history.v1'

/** Lit un historique ; null si le texte n'en est pas un (JSON invalide, mauvaise version, forme inattendue). */
export function parseHistory(text: string): History | null {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    return null
  }
  if (typeof value !== 'object' || value === null) return null
  const h = value as Partial<History>
  if (h.schemaVersion !== SCHEMA_VERSION) return null
  if (!Array.isArray(h.sessions) || !Array.isArray(h.levelChanges)) return null
  return {
    schemaVersion: SCHEMA_VERSION,
    startLevels: h.startLevels ?? null,
    sessions: h.sessions,
    levelChanges: h.levelChanges,
    videoLinks: h.videoLinks && typeof h.videoLinks === 'object' ? h.videoLinks : {},
  }
}

export function serializeHistory(history: History): string {
  return JSON.stringify(history, null, 2)
}

export function loadHistory(store: KeyValueStore): History {
  const raw = store.get(STORAGE_KEY)
  return (raw && parseHistory(raw)) || emptyHistory()
}

export function saveHistory(store: KeyValueStore, history: History): void {
  store.set(STORAGE_KEY, serializeHistory(history))
}

// --- Liens vidéo ---

/** Un lien vidéo valide : une adresse http(s). Renvoie l'adresse nettoyée, ou null. */
export function normalizeVideoLink(text: string): string | null {
  const trimmed = text.trim()
  if (!trimmed) return null
  try {
    const url = new URL(trimmed)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null
  } catch {
    return null
  }
}

/** Ajoute, modifie (lien valide) ou supprime (null ou texte vide) le lien vidéo d'une variante. */
export function setVideoLink(history: History, variantId: string, link: string | null): History {
  const videoLinks = { ...history.videoLinks }
  const normalized = link === null ? null : normalizeVideoLink(link)
  if (normalized) videoLinks[variantId] = normalized
  else delete videoLinks[variantId]
  return { ...history, videoLinks }
}

// --- Courbe de niveau ---

export interface LevelPoint {
  /** Date (ISO 8601). */
  at: string
  level: number
  /** Origine du changement ; null pour le point final (aujourd'hui). */
  origin: LevelChangeOrigin | null
}

/**
 * La série en escalier du niveau d'un exercice : le départ, chaque changement de niveau,
 * puis un point final aujourd'hui au niveau courant. Vide avant le choix de départ.
 */
export function levelSeries(history: History, exercise: ExerciseId, now: Date): LevelPoint[] {
  if (!history.startLevels) return []
  const points: LevelPoint[] = [
    { at: history.startLevels.at, level: history.startLevels.levels[exercise], origin: 'start' },
  ]
  for (const change of history.levelChanges) {
    if (change.exercise !== exercise || change.origin === 'start') continue
    points.push({ at: change.at, level: change.to, origin: change.origin })
  }
  const last = points[points.length - 1]
  if (now.toISOString() > last.at) points.push({ at: now.toISOString(), level: last.level, origin: null })
  return points
}

// --- Export et import ---

/** Le fichier d'export : exactement l'historique synchronisé (ni préférences de l'appareil, ni jeton). */
export function exportHistory(history: History): string {
  return serializeHistory(history)
}

export type ImportResult = { ok: true; history: History } | { ok: false; error: string }

/** Lit un fichier d'export ; refuse, avec un message clair, un fichier invalide ou d'une autre version. */
export function importHistory(text: string): ImportResult {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    return { ok: false, error: 'Ce fichier n’est pas un fichier JSON lisible.' }
  }
  if (typeof value !== 'object' || value === null || !('schemaVersion' in value)) {
    return { ok: false, error: 'Ce fichier n’est pas un historique McGill Big Three.' }
  }
  const version = (value as { schemaVersion: unknown }).schemaVersion
  if (version !== SCHEMA_VERSION) {
    return { ok: false, error: `Version d’historique inconnue (${String(version)}) : seule la version ${SCHEMA_VERSION} est prise en charge.` }
  }
  const history = parseHistory(text)
  if (!history || !isWellFormed(history)) {
    return { ok: false, error: 'Cet historique est incomplet ou abîmé : rien n’a été importé.' }
  }
  return { ok: true, history }
}

function isWellFormed(history: History): boolean {
  const levelsOk = (levels: unknown) =>
    typeof levels === 'object' &&
    levels !== null &&
    EXERCISE_ORDER.every((e) => typeof (levels as Record<string, unknown>)[e] === 'number')
  if (history.startLevels !== null && (!levelsOk(history.startLevels.levels) || typeof history.startLevels.at !== 'string')) {
    return false
  }
  const sessionsOk = history.sessions.every(
    (s) =>
      typeof s === 'object' &&
      s !== null &&
      typeof s.id === 'string' &&
      typeof s.startedAt === 'string' &&
      typeof s.durationMs === 'number' &&
      (s.status === 'completed' || s.status === 'abandoned') &&
      levelsOk(s.levels) &&
      typeof s.feelings === 'object' &&
      s.feelings !== null,
  )
  const changesOk = history.levelChanges.every(
    (c) =>
      typeof c === 'object' &&
      c !== null &&
      EXERCISE_ORDER.includes(c.exercise) &&
      typeof c.to === 'number' &&
      typeof c.at === 'string',
  )
  return sessionsOk && changesOk
}
