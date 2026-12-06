const encoder = new TextEncoder()
const inviteDays = 120
const requestsPerInvite = 150
const invitePattern = /^sprig1\.([a-f0-9-]{36})\.(\d{13})\.([a-f0-9]{64})$/

async function signingKey(secret) {
  return crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])
}

export async function createTrialInvite(secret) {
  const expires = Date.now() + inviteDays * 24 * 60 * 60 * 1000
  const payload = `sprig1.${crypto.randomUUID()}.${expires}`
  const signature = await crypto.subtle.sign('HMAC', await signingKey(secret), encoder.encode(payload))
  const hex = Array.from(new Uint8Array(signature), byte => byte.toString(16).padStart(2, '0')).join('')
  return { token: `${payload}.${hex}`, days: inviteDays, requests: requestsPerInvite }
}

export async function readTrialInvite(token, secret) {
  const match = invitePattern.exec(token)
  if (!match) return
  const [, id, timestamp, hex] = match
  const expires = Number(timestamp)
  if (expires <= Date.now()) return
  const signature = Uint8Array.from(hex.match(/../g), pair => parseInt(pair, 16))
  const verified = await crypto.subtle.verify('HMAC', await signingKey(secret), signature, encoder.encode(`sprig1.${id}.${timestamp}`))
  if (verified) return { id, expires }
}

export class SprigTrialQuota {
  constructor(state) {
    this.storage = state.storage
  }

  async fetch(request) {
    const expires = Number(new URL(request.url).searchParams.get('expires'))
    if (expires <= Date.now()) return new Response(null, { status: 410 })
    await this.storage.setAlarm(expires)
    const allowed = await this.storage.transaction(async transaction => {
      const count = await transaction.get('requests') ?? 0
      if (count >= requestsPerInvite) return false
      await transaction.put('requests', count + 1)
      return true
    })
    return new Response(null, { status: allowed ? 204 : 429 })
  }

  async alarm() {
    await this.storage.deleteAll()
  }
}
