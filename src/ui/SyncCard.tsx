import { useState } from 'preact/hooks'
import { DEFAULT_REPO, type SyncConfig, type SyncState } from '../core/sync.ts'

const DATE_FORMAT = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })

const STATUS_TEXT: Record<SyncState['status'], string> = {
  never: 'Jamais synchronisé',
  ok: 'À jour',
  pending: 'En attente',
  conflict: 'Conflit',
  error: 'Erreur',
}

interface Props {
  config: SyncConfig | null
  state: SyncState
  busy: boolean
  onSaveConfig: (config: SyncConfig | null) => void
  onSyncNow: () => void
  onKeepLocal: () => void
  onTakeRemote: () => void
}

/** Jeton GitHub, état de la synchro et résolution d'un conflit. */
export function SyncCard({ config, state, busy, onSaveConfig, onSyncNow, onKeepLocal, onTakeRemote }: Props) {
  const [owner, setOwner] = useState(config?.owner ?? '')
  const [repo, setRepo] = useState(config?.repo ?? DEFAULT_REPO)
  const [token, setToken] = useState('')
  const [choice, setChoice] = useState<'local' | 'remote' | null>(null)
  const value = (e: Event) => (e.currentTarget as HTMLInputElement).value

  return (
    <section class="card sync">
      <h2>Synchronisation GitHub</h2>

      {config ? (
        <>
          <p class={`sync-status status-${state.status}`}>
            <strong>{STATUS_TEXT[state.status]}</strong>
            {state.lastSyncAt ? <span class="detail"> · dernière synchro le {DATE_FORMAT.format(new Date(state.lastSyncAt))}</span> : null}
          </p>
          {state.message ? <p class="detail">{state.message}</p> : null}
          <p class="detail">
            Dépôt : {config.owner}/{config.repo} · jeton enregistré sur ce téléphone
          </p>

          {state.status === 'conflict' ? (
            <div class="confirm-box">
              {choice === null ? (
                <>
                  <p>Que veux-tu garder ?</p>
                  <div class="proposal-actions">
                    <button class="secondary" onClick={() => setChoice('local')}>
                      Ce téléphone
                    </button>
                    <button class="secondary" onClick={() => setChoice('remote')}>
                      GitHub
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p>
                    {choice === 'local'
                      ? 'Remplacer le fichier sur GitHub par l’historique de ce téléphone ?'
                      : 'Remplacer l’historique de ce téléphone par le fichier sur GitHub ?'}
                  </p>
                  <div class="proposal-actions">
                    <button
                      class="danger"
                      onClick={() => {
                        if (choice === 'local') onKeepLocal()
                        else onTakeRemote()
                        setChoice(null)
                      }}
                    >
                      Oui, remplacer
                    </button>
                    <button class="secondary" onClick={() => setChoice(null)}>
                      Annuler
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : (
            <button class="secondary" disabled={busy} onClick={onSyncNow}>
              {busy ? 'Synchronisation…' : 'Synchroniser maintenant'}
            </button>
          )}
          <button class="link" onClick={() => onSaveConfig(null)}>
            Oublier le jeton
          </button>
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (owner.trim() && token.trim()) {
              onSaveConfig({ owner: owner.trim(), repo: repo.trim() || DEFAULT_REPO, token: token.trim() })
              setToken('')
            }
          }}
        >
          <p class="hint">
            Sauvegarde l’historique dans un dépôt GitHub <strong>privé</strong>. Crée un jeton « fine-grained » limité à ce
            seul dépôt, avec la permission Contents en lecture et écriture, puis colle-le ici. Il reste sur ce téléphone.
          </p>
          <label class="field">
            <span>Propriétaire du dépôt</span>
            <input value={owner} autocomplete="off" autocapitalize="off" spellcheck={false} onInput={(e) => setOwner(value(e))} />
          </label>
          <label class="field">
            <span>Nom du dépôt</span>
            <input value={repo} autocomplete="off" autocapitalize="off" spellcheck={false} onInput={(e) => setRepo(value(e))} />
          </label>
          <label class="field">
            <span>Jeton</span>
            <input
              type="password"
              value={token}
              autocomplete="off"
              placeholder="github_pat_…"
              onInput={(e) => setToken(value(e))}
            />
          </label>
          <button class="primary" type="submit" disabled={!owner.trim() || !token.trim()}>
            Enregistrer et synchroniser
          </button>
        </form>
      )}
    </section>
  )
}
