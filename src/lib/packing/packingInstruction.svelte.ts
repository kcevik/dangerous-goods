import { PACKING_CODE } from './code'

export interface PackingCurrent {
  code: string
  title: string
  /** sanitised on the server (renderSlice); `null` = text not available */
  html: string | null
  verified: boolean
  bookSection: string | null
}
export type PackingStatus = 'idle' | 'loading' | 'ready' | 'notAvailable' | 'error'
type Outcome = { status: 'ready' | 'notAvailable', current: PackingCurrent | null }
type Fetch = (url: string) => Promise<Response>

// Module-level, like specialProvisions: only successful outcomes are cached, a failure may be retried.
const cache = new Map<string, Outcome>()
const pending = new Map<string, Promise<Outcome | null>>()

/** Test-only: reset module state between cases */
export function clearPackingCache(): void {
  cache.clear()
  pending.clear()
}

async function load(code: string, doFetch: Fetch): Promise<Outcome | null> {
  const hit = cache.get(code)
  if (hit) return hit
  const inFlight = pending.get(code)
  if (inFlight) return inFlight

  const request = (async (): Promise<Outcome | null> => {
    try {
      const res = await doFetch(`/verpackungsanweisung/${code}`)
      if (res.status === 404) return remember(code, { status: 'notAvailable', current: null })
      if (!res.ok) return null
      const data = await res.json() as PackingCurrent
      if (typeof data.html === 'string' && data.html.trim() && data.verified === true) return remember(code, { status: 'ready', current: data })
      if (data.html === null || typeof data.html === 'string') return remember(code, { status: 'notAvailable', current: data })
      return null
    }
    catch {
      return null
    }
    finally {
      pending.delete(code)
    }
  })()
  pending.set(code, request)
  return request
}

function remember(code: string, outcome: Outcome): Outcome {
  cache.set(code, outcome)
  return outcome
}

export class PackingInstructionState {
  code = $state<string | null>(null)
  status = $state<PackingStatus>('idle')
  current = $state<PackingCurrent | null>(null)
  isOpen = $derived(this.code !== null)
  #fetch: Fetch

  constructor(doFetch: Fetch = (url: string) => fetch(url)) {
    this.#fetch = doFetch
  }

  async open(code: string): Promise<void> {
    if (!PACKING_CODE.test(code)) return
    this.code = code
    this.current = null
    this.status = 'loading'
    const outcome = await load(code, this.#fetch)
    if (this.code !== code) return // closed or switched meanwhile
    this.current = outcome?.current ?? null
    this.status = outcome?.status ?? 'error'
  }

  retry(): Promise<void> {
    return this.code ? this.open(this.code) : Promise.resolve()
  }

  close(): void {
    this.code = null
    this.current = null
    this.status = 'idle'
  }
}
