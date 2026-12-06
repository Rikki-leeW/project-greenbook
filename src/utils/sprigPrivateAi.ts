import { parseSprigAdvice, sprigAdviceMessages } from './sprigModel'
import type { SprigAdviceTurn } from './sprigModel'

export interface SprigPrivateConnection {
  endpoint: string
  accessCode: string
}

export const defaultSprigEndpoint = import.meta.env.VITE_SPRIG_PRIVATE_ENDPOINT ?? ''
const connectionKey = 'sprig-private-ai-session'

export function privateSprigConnection(endpoint: string, accessCode: string): SprigPrivateConnection {
  const parsed = new URL(endpoint.trim())
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.search || parsed.hash ||
    !['/', '/ask', '/ask/'].includes(parsed.pathname)) throw new Error('Enter the HTTPS address for your Sprig connection.')
  const code = accessCode.trim()
  if (!/^[A-Za-z0-9_-]{32,128}$/.test(code)) throw new Error('Enter the private Sprig access code.')
  return { endpoint: `${parsed.origin}/ask`, accessCode: code }
}

export function readSprigPrivateConnection(): SprigPrivateConnection | undefined {
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(connectionKey) ?? 'null')
    if (!saved || typeof saved !== 'object') return undefined
    const { endpoint, accessCode } = saved as Partial<SprigPrivateConnection>
    if (typeof endpoint === 'string' && typeof accessCode === 'string') return privateSprigConnection(endpoint, accessCode)
  } catch { /* An inaccessible store leaves the connection unset. */ }
}

export function storeSprigPrivateConnection(connection?: SprigPrivateConnection) {
  try {
    if (connection) sessionStorage.setItem(connectionKey, JSON.stringify(connection))
    else sessionStorage.removeItem(connectionKey)
  } catch { /* The connection still works in the open page. */ }
}

async function encodeJpeg(blob: Blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  const chunks: string[] = []
  for (let start = 0; start < bytes.length; start += 8192) {
    chunks.push(String.fromCharCode(...bytes.subarray(start, start + 8192)))
  }
  return btoa(chunks.join(''))
}

export async function askPrivateSprig(connection: SprigPrivateConnection, turns: readonly SprigAdviceTurn[], signal: AbortSignal) {
  const messages = await Promise.all(sprigAdviceMessages(turns).map(async ({ role, content }) => ({
    role,
    content: await Promise.all(content.map(async item => item.type === 'text' ? item
      : { type: 'image', value: await encodeJpeg(item.value) })),
  })))
  signal.throwIfAborted()
  const response = await fetch(connection.endpoint, {
    method: 'POST', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', signal,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${connection.accessCode}` },
    body: JSON.stringify({ messages }),
  })
  if (response.status === 401) throw new Error('The private access code was declined. Check the connection settings.')
  if (response.status === 429) {
    const result = await response.json().catch(() => null)
    throw new Error(result?.error === 'This trial link has used all its AI requests.' ? result.error
      : 'Sprig is at its request limit. Try again shortly.')
  }
  if (!response.ok) throw new Error('Private AI couldn’t finish this reply. Try again shortly.')
  return parseSprigAdvice(await response.json())
}
