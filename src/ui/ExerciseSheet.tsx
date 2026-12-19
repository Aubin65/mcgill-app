import { useState } from 'preact/hooks'
import { ladder, levelOf, VARIANTS, type Variant } from '../core/catalog.ts'
import { normalizeVideoLink } from '../core/history.ts'
import { EXERCISE_NAMES, HAS_SIDES, type ExerciseId } from '../core/session/plan.ts'
import { VariantIllustration } from './VariantIllustration.tsx'

interface Props {
  exercise: ExerciseId
  level: number
  videoLinks: Record<string, string>
  onVideoLink: (variantId: string, link: string | null) => void
  onBack: () => void
}

function VideoLink({ variant, link, onChange }: { variant: Variant; link?: string; onChange: (l: string | null) => void }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(link ?? '')
  const valid = draft.trim() === '' || normalizeVideoLink(draft) !== null

  if (!editing) {
    return (
      <div class="video-link">
        {link ? (
          <a href={link} target="_blank" rel="noopener noreferrer">
            ▶ Voir la vidéo
          </a>
        ) : (
          <span class="detail">Pas de vidéo</span>
        )}
        <button
          class="link"
          onClick={() => {
            setDraft(link ?? '')
            setEditing(true)
          }}
        >
          {link ? 'Modifier' : 'Ajouter un lien vidéo'}
        </button>
      </div>
    )
  }

  return (
    <form
      class="video-form"
      onSubmit={(e) => {
        e.preventDefault()
        if (!valid) return
        onChange(draft.trim() === '' ? null : draft)
        setEditing(false)
      }}
    >
      <label>
        <span class="sr-only">Lien vidéo pour {variant.name}</span>
        <input
          type="url"
          inputMode="url"
          placeholder="https://…"
          value={draft}
          onInput={(e) => setDraft((e.currentTarget as HTMLInputElement).value)}
        />
      </label>
      {!valid ? <p class="error">Colle une adresse qui commence par https://</p> : null}
      <div class="video-actions">
        <button class="primary" type="submit" disabled={!valid}>
          Enregistrer
        </button>
        {link ? (
          <button
            class="secondary"
            type="button"
            onClick={() => {
              onChange(null)
              setEditing(false)
            }}
          >
            Supprimer
          </button>
        ) : null}
        <button class="secondary" type="button" onClick={() => setEditing(false)}>
          Annuler
        </button>
      </div>
    </form>
  )
}

/** Fiche d'un exercice : toutes ses variantes, avec illustration, consignes et lien vidéo. */
export function ExerciseSheet({ exercise, level, videoLinks, onVideoLink, onBack }: Props) {
  const current = levelOf(exercise, level)
  const levels = ladder(exercise)

  return (
    <main>
      <header class="with-back">
        <button class="link" onClick={onBack}>
          ← Accueil
        </button>
        <h1>{EXERCISE_NAMES[exercise]}</h1>
        <p class="subtitle">
          Niveau {current.number} : {current.variant.name}, {current.reps} répétitions
          {HAS_SIDES[exercise] ? ' par côté' : ''}
        </p>
      </header>

      {VARIANTS[exercise].map((variant) => {
        const isCurrent = variant.id === current.variant.id
        const range = levels.filter((l) => l.variant.id === variant.id).map((l) => l.number)
        return (
          <section class={`card variant${isCurrent ? ' current' : ''}`} key={variant.id}>
            <div class="variant-head">
              <h2>{variant.name}</h2>
              <span class="detail">
                {isCurrent ? 'Ta variante · ' : ''}niveaux {range[0]} à {range[range.length - 1]}
              </span>
            </div>
            <VariantIllustration variantId={variant.id} label={`${EXERCISE_NAMES[exercise]}, ${variant.name}`} />
            <ul class="cues">
              {variant.cues.map((cue) => (
                <li key={cue}>{cue}</li>
              ))}
            </ul>
            <VideoLink variant={variant} link={videoLinks[variant.id]} onChange={(l) => onVideoLink(variant.id, l)} />
          </section>
        )
      })}
    </main>
  )
}
