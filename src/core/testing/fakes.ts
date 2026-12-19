import { RemoteError, type BeepKind, type Cancel, type Clock, type KeyValueStore, type RemoteFile, type RemoteStore, type Signals } from '../ports.ts'

/** Stockage local en mémoire. */
export class MemoryStore implements KeyValueStore {
  readonly data = new Map<string, string>()

  get(key: string): string | null {
    return this.data.get(key) ?? null
  }

  set(key: string, value: string): void {
    this.data.set(key, value)
  }
}

/** Horloge contrôlable : le temps n'avance que par `advance`. */
export class FakeClock implements Clock {
  private current = 0
  private nextId = 0
  private timers = new Map<number, { at: number; callback: () => void }>()

  now(): number {
    return this.current
  }

  schedule(delayMs: number, callback: () => void): Cancel {
    const id = this.nextId++
    this.timers.set(id, { at: this.current + Math.max(0, delayMs), callback })
    return () => {
      this.timers.delete(id)
    }
  }

  /** Avance le temps de `ms` et déclenche, dans l'ordre, les minuteries échues. */
  advance(ms: number): void {
    const target = this.current + ms
    for (;;) {
      const due = [...this.timers.entries()]
        .filter(([, t]) => t.at <= target)
        .sort(([idA, a], [idB, b]) => a.at - b.at || idA - idB)[0]
      if (!due) break
      const [id, timer] = due
      this.timers.delete(id)
      this.current = timer.at
      timer.callback()
    }
    this.current = target
  }
}

export type RecordedSignal =
  | { at: number; kind: 'say'; text: string }
  | { at: number; kind: 'beep'; beep: BeepKind }
  | { at: number; kind: 'vibrate'; pattern: number[] }

/** Enregistre les signaux émis, horodatés par l'horloge fournie. */
export class RecordingSignals implements Signals {
  readonly recorded: RecordedSignal[] = []
  private readonly clock: Clock

  constructor(clock: Clock) {
    this.clock = clock
  }

  beep(kind: BeepKind): void {
    this.recorded.push({ at: this.clock.now(), kind: 'beep', beep: kind })
  }

  say(text: string): void {
    this.recorded.push({ at: this.clock.now(), kind: 'say', text })
  }

  vibrate(pattern: number[]): void {
    this.recorded.push({ at: this.clock.now(), kind: 'vibrate', pattern })
  }
}

/** Dépôt distant simulé : un fichier versionné, avec réseau coupable et modifications « d'ailleurs ». */
export class FakeRemote implements RemoteStore {
  file: RemoteFile | null = null
  offline = false
  rejectToken = false
  writes = 0
  private nextVersion = 1

  private check() {
    if (this.offline) throw new RemoteError('network', 'Hors ligne')
    if (this.rejectToken) throw new RemoteError('auth', 'Jeton refusé')
  }

  async read(): Promise<RemoteFile | null> {
    this.check()
    return this.file ? { ...this.file } : null
  }

  async write(text: string, baseVersion: string | null): Promise<string> {
    this.check()
    if ((this.file?.version ?? null) !== baseVersion) throw new RemoteError('conflict', 'Version changée')
    const version = `v${this.nextVersion++}`
    this.file = { text, version }
    this.writes++
    return version
  }

  /** Une modification faite par un autre appareil (ou à la main sur GitHub). */
  changeElsewhere(text: string) {
    this.file = { text, version: `v${this.nextVersion++}` }
  }
}
