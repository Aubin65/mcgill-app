import type { ExerciseProgress } from '../core/progression.ts'
import { FEELING_LABELS } from './FeelingsPanel.tsx'

/** Où en est l'exercice vers sa prochaine proposition : séances au niveau et ressentis récents. */
export function ProgressLine({ progress }: { progress: ExerciseProgress | undefined }) {
  if (!progress) return null
  if (progress.maintenance) return <span class="progress-line">Mode entretien : dernier niveau atteint</span>

  const sessions = Math.min(progress.sessionsAtLevel, progress.sessionsRequired)
  const feelings = progress.recentFeelings.map((f) => (f ? FEELING_LABELS[f].toLowerCase() : '—'))
  return (
    <span class="progress-line">
      {sessions} / {progress.sessionsRequired} séances au niveau
      {feelings.length ? ` · ${feelings.join(', ')}` : ''}
    </span>
  )
}
