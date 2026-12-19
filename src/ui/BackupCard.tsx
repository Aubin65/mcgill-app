import { useState } from 'preact/hooks'
import { exportHistory, importHistory, type History } from '../core/history.ts'

interface Props {
  history: History
  onImport: (history: History) => void
}

function plural(n: number, word: string) {
  return `${n} ${word}${n > 1 ? 's' : ''}`
}

/** Exporter l'historique dans un fichier JSON, ou le remplacer par un fichier exporté. */
export function BackupCard({ history, onImport }: Props) {
  const [pending, setPending] = useState<History | null>(null)
  const [message, setMessage] = useState<{ kind: 'error' | 'ok'; text: string } | null>(null)

  function download() {
    const blob = new Blob([exportHistory(history)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `mcgill-historique-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
    setMessage({ kind: 'ok', text: 'Historique exporté.' })
  }

  async function read(file: File) {
    const result = importHistory(await file.text())
    if (result.ok) {
      setPending(result.history)
      setMessage(null)
    } else {
      setPending(null)
      setMessage({ kind: 'error', text: result.error })
    }
  }

  return (
    <section class="card">
      <h2>Sauvegarde</h2>
      <p class="hint">
        Le fichier contient tout l’historique : séances, ressentis, niveaux et liens vidéo. Ni les réglages de ce
        téléphone, ni le jeton GitHub.
      </p>
      <button class="secondary" onClick={download}>
        Exporter l’historique ({plural(history.sessions.length, 'séance')})
      </button>

      <label class="file-button">
        Importer un fichier…
        <input
          type="file"
          accept="application/json,.json"
          onChange={(e) => {
            const input = e.currentTarget as HTMLInputElement
            const file = input.files?.[0]
            input.value = ''
            if (file) void read(file)
          }}
        />
      </label>

      {pending ? (
        <div class="confirm-box">
          <p>
            Remplacer l’historique de ce téléphone ({plural(history.sessions.length, 'séance')}) par celui du fichier (
            {plural(pending.sessions.length, 'séance')}) ? L’historique actuel sera perdu.
          </p>
          <div class="proposal-actions">
            <button
              class="danger"
              onClick={() => {
                onImport(pending)
                setPending(null)
                setMessage({ kind: 'ok', text: 'Historique importé.' })
              }}
            >
              Oui, remplacer
            </button>
            <button class="secondary" onClick={() => setPending(null)}>
              Annuler
            </button>
          </div>
        </div>
      ) : null}

      {message ? <p class={message.kind === 'error' ? 'error' : 'success'}>{message.text}</p> : null}
    </section>
  )
}
