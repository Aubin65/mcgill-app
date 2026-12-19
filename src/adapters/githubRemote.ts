// Dépôt distant réel : un fichier d'un dépôt GitHub privé, via l'API Contents.
// Le jeton (granularité fine, Contents en lecture/écriture sur ce seul dépôt) ne quitte que vers api.github.com.

import { RemoteError, type RemoteFile, type RemoteStore } from '../core/ports.ts'
import type { SyncConfig } from '../core/sync.ts'

const FILE_PATH = 'history.json'

function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(binary)
}

function fromBase64(base64: string): string {
  const binary = atob(base64.replace(/\s/g, ''))
  return new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)))
}

export function createGithubRemote(config: SyncConfig): RemoteStore {
  const url = `https://api.github.com/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}/contents/${FILE_PATH}`
  const headers = {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${config.token}`,
    'X-GitHub-Api-Version': '2022-11-28',
  }

  async function call(init: RequestInit): Promise<Response> {
    let response: Response
    try {
      response = await fetch(url, { ...init, headers: { ...headers, ...(init.headers ?? {}) }, cache: 'no-store' })
    } catch {
      throw new RemoteError('network', 'GitHub injoignable')
    }
    if (response.status === 401 || response.status === 403) throw new RemoteError('auth', 'Jeton refusé')
    return response
  }

  return {
    async read(): Promise<RemoteFile | null> {
      const response = await call({ method: 'GET' })
      if (response.status === 404) return null
      if (!response.ok) throw new RemoteError('other', `GitHub a répondu ${response.status}`)
      const body = (await response.json()) as { content?: string; sha: string }
      return { text: body.content ? fromBase64(body.content) : '', version: body.sha }
    },

    async write(text: string, baseVersion: string | null): Promise<string> {
      const response = await call({
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: `Historique du ${new Date().toISOString().slice(0, 10)}`,
          content: toBase64(text),
          ...(baseVersion ? { sha: baseVersion } : {}),
        }),
      })
      // 409 : le sha ne correspond plus ; 422 : le fichier existe déjà alors qu'aucun sha n'a été donné.
      if (response.status === 409 || response.status === 422) throw new RemoteError('conflict', 'Version changée')
      if (response.status === 404) throw new RemoteError('other', 'Dépôt introuvable : vérifie son nom et le jeton.')
      if (!response.ok) throw new RemoteError('other', `GitHub a répondu ${response.status}`)
      const body = (await response.json()) as { content: { sha: string } }
      return body.content.sha
    },
  }
}
