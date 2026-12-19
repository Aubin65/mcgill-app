import { useState } from 'preact/hooks'
import type { Proposal } from '../core/progression.ts'
import { EXERCISE_NAMES } from '../core/session/plan.ts'

const REASON_TEXT: Record<Proposal['reason'], string> = {
  'level-up': '14 séances ou plus à ce niveau, les 3 dernières faciles.',
  'too-hard': '2 séances de suite notées « dur ».',
  break: 'Reprise après 7 jours ou plus sans séance.',
}

interface Props {
  proposals: Proposal[]
  onAccept: (proposal: Proposal) => void
}

/**
 * Les propositions de niveau, avant la séance. « Pas encore » les masque jusqu'à la prochaine
 * ouverture de l'accueil, sans rien changer aux compteurs.
 */
export function ProposalsCard({ proposals, onAccept }: Props) {
  const [dismissed, setDismissed] = useState<string[]>([])
  const key = (p: Proposal) => `${p.exercise}:${p.from}:${p.to}`
  const visible = proposals.filter((p) => !dismissed.includes(key(p)))
  if (visible.length === 0) return null

  return (
    <section class="card proposals">
      <h2>Proposition{visible.length > 1 ? 's' : ''}</h2>
      {visible.map((proposal) => (
        <div class="proposal" key={key(proposal)}>
          <p>
            <strong>
              {EXERCISE_NAMES[proposal.exercise]} : {proposal.to > proposal.from ? 'passer' : 'revenir'} au niveau{' '}
              {proposal.to} ?
            </strong>
            <span class="detail">{REASON_TEXT[proposal.reason]}</span>
          </p>
          <div class="proposal-actions">
            <button class="primary" onClick={() => onAccept(proposal)}>
              Oui
            </button>
            <button class="secondary" onClick={() => setDismissed([...dismissed, key(proposal)])}>
              Pas encore
            </button>
          </div>
        </div>
      ))}
    </section>
  )
}
