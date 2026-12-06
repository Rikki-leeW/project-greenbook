import { defaultSprigEndpoint, type SprigPrivateConnection } from './sprigPrivateAi'

const trialKey = 'sprig-trial-ai'
const trialHash = '#sprig-trial='
const tokenPattern = /^sprig1\.[a-f0-9-]{36}\.(\d{13})\.[a-f0-9]{64}$/

export function readSprigTrialLink(hash = window.location.hash) {
  return hash.startsWith(trialHash) ? hash.slice(trialHash.length) || null : null
}

export function clearSprigTrialLink() {
  if (window.location.hash.startsWith(trialHash)) {
    const url = new URL(window.location.href)
    url.searchParams.delete('sprig')
    url.hash = ''
    window.history.replaceState(window.history.state, '', url)
  }
}

function trialConnection(token: string): SprigPrivateConnection {
  const tokenMatch = tokenPattern.exec(token)
  if (!tokenMatch || Number(tokenMatch[1]) <= Date.now()) throw new Error('This Sprig trial link is invalid or has expired.')
  if (!defaultSprigEndpoint) throw new Error('Trial chat is unavailable in this version of Garden of Mine.')
  return { endpoint: new URL('/ask', defaultSprigEndpoint).href, accessCode: token }
}

export function readSprigTrialConnection() {
  try {
    const token = localStorage.getItem(trialKey)
    if (token) return trialConnection(token)
  } catch { /* A missing, expired or inaccessible invite leaves trial chat disabled. */ }
}

export function storeSprigTrialConnection(connection?: SprigPrivateConnection) {
  try {
    if (connection) localStorage.setItem(trialKey, connection.accessCode)
    else localStorage.removeItem(trialKey)
  } catch { /* The active page can still use the approved connection. */ }
}

async function requestTrial(endpoint: string, token: string, path: string) {
  return fetch(new URL(path, endpoint), {
    method: 'POST', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
    headers: { Authorization: `Bearer ${token}` },
  })
}

export async function activateSprigTrial(invite: string) {
  const value = invite.trim()
  const token = value.startsWith('https://') ? readSprigTrialLink(new URL(value).hash) : value
  const connection = trialConnection(token ?? '')
  const response = await requestTrial(connection.endpoint, connection.accessCode, '/trial/check')
  if (response.status === 401) throw new Error('This Sprig trial link is invalid or has expired.')
  if (!response.ok) throw new Error('Sprig couldn’t verify this trial link. Try again shortly.')
  return connection
}

export async function createSprigTrialLink(connection: SprigPrivateConnection) {
  const response = await requestTrial(connection.endpoint, connection.accessCode, '/trial/invite')
  if (!response.ok) throw new Error('Sprig couldn’t create a trial link. Check your private connection and try again.')
  const { token, days, requests } = await response.json()
  trialConnection(token)
  if (!Number.isSafeInteger(days) || days < 1 || !Number.isSafeInteger(requests) || requests < 1) {
    throw new Error('Sprig couldn’t read the trial link limits. Try again shortly.')
  }
  const url = new URL(import.meta.env.BASE_URL, window.location.origin)
  url.searchParams.set('sprig', 'trial')
  url.hash = trialHash + token
  return { url: url.href, days: Number(days), requests: Number(requests) }
}
