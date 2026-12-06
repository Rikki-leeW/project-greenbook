import { parseSprigAdvice, sprigAdviceConstraint, sprigAdviceInstructions } from '../src/utils/sprigModel.ts'
import { createTrialInvite, readTrialInvite } from './trial.mjs'
export { SprigTrialQuota } from './trial.mjs'

const maxBodyBytes = 1_600_000
const maxImageCharacters = 750_000
const accessCodePattern = /^[A-Za-z0-9_-]{32,128}$/
const encoder = new TextEncoder()

async function codesMatch(supplied, expected) {
  if (!accessCodePattern.test(supplied)) return false
  const [left, right] = await Promise.all([supplied, expected].map(code => crypto.subtle.digest('SHA-256', encoder.encode(code))))
  const rightBytes = new Uint8Array(right)
  return new Uint8Array(left).reduce((difference, byte, index) => difference | (byte ^ rightBytes[index]), 0) === 0
}

async function readBoundedJson(request) {
  if (Number(request.headers.get('Content-Length')) > maxBodyBytes || !request.body) return undefined
  const reader = request.body.getReader()
  const decoder = new TextDecoder()
  let text = ''
  let size = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) return JSON.parse(text + decoder.decode())
      size += value.byteLength
      if (size > maxBodyBytes) {
        await reader.cancel()
        return undefined
      }
      text += decoder.decode(value, { stream: true })
    }
  } catch {
    return undefined
  } finally {
    reader.releaseLock()
  }
}

function geminiContents(body) {
  const messages = body?.messages
  if (!Array.isArray(messages) || messages.length < 1 || messages.length > 9 ||
    messages[0]?.role !== 'user' || messages.at(-1)?.role !== 'user') return undefined
  let imageCount = 0
  const contents = []
  for (const [index, message] of messages.entries()) {
    if (!message || !['user', 'assistant'].includes(message.role) || message.role === messages[index - 1]?.role ||
      !Array.isArray(message.content) || message.content.length < 1 || message.content.length > 12) return undefined
    const parts = []
    for (const item of message.content) {
      if (item?.type === 'text' && typeof item.value === 'string' && item.value.trim() &&
        item.value.length <= (message.role === 'user' ? 910 : 3200)) {
        parts.push({ text: item.value })
      } else if (message.role === 'user' && item?.type === 'image' && typeof item.value === 'string' &&
        item.value.length <= maxImageCharacters && item.value.startsWith('/9j/') && /^[A-Za-z0-9+/]+={0,2}$/.test(item.value) && imageCount < 2) {
        parts.push({ inlineData: { mimeType: 'image/jpeg', data: item.value } })
        imageCount += 1
      } else return undefined
    }
    contents.push({ role: message.role === 'assistant' ? 'model' : 'user', parts })
  }
  return contents
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin')
    const allowed = (env.SPRIG_ALLOWED_ORIGINS ?? '').split(',').map(value => value.trim())
    if (!origin || !allowed.includes(origin)) return new Response(null, { status: 403 })
    const headers = {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Cache-Control': 'no-store',
      Vary: 'Origin',
    }
    const reply = (status, data) => Response.json(data, { status, headers })
    const path = new URL(request.url).pathname
    if (!['/ask', '/trial/invite', '/trial/check'].includes(path)) return reply(404, { error: 'Address not found.' })
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })
    if (request.method !== 'POST') return reply(405, { error: 'Unsupported request.' })
    if (!env.GEMINI_API_KEY || !accessCodePattern.test(env.SPRIG_ACCESS_CODE ?? '') || !env.SPRIG_RATE_LIMITER) {
      return reply(503, { error: 'Private AI is not configured.' })
    }
    const suppliedCode = (request.headers.get('Authorization') ?? '').match(/^Bearer (.+)$/)?.[1] ?? ''
    const owner = await codesMatch(suppliedCode, env.SPRIG_ACCESS_CODE)
    try {
      if (path === '/trial/invite') {
        if (!owner) return reply(401, { error: 'Owner access required.' })
        if (!env.SPRIG_TRIAL_QUOTA) return reply(503, { error: 'Trial access is not configured.' })
        const { success } = await env.SPRIG_RATE_LIMITER.limit({ key: 'trial-invites' })
        return success ? reply(200, await createTrialInvite(env.SPRIG_ACCESS_CODE))
          : reply(429, { error: 'Try making another invite in a minute.' })
      }
      const trial = owner ? undefined : await readTrialInvite(suppliedCode, env.SPRIG_ACCESS_CODE)
      if (!owner && !trial) return reply(401, { error: 'Access code declined or trial link expired.' })
      if (trial && !env.SPRIG_TRIAL_QUOTA) return reply(503, { error: 'Trial access is not configured.' })
      if (path === '/trial/check') return trial ? new Response(null, { status: 204, headers })
        : reply(401, { error: 'A trial link is required.' })
      const { success } = await env.SPRIG_RATE_LIMITER.limit({ key: trial ? `trial:${trial.id}` : 'owner' })
      if (!success) return reply(429, { error: 'Request limit reached.' })
      const contents = geminiContents(await readBoundedJson(request))
      if (!contents) return reply(400, { error: 'This question or photo could not be read.' })
      if (trial) {
        const quota = env.SPRIG_TRIAL_QUOTA.get(env.SPRIG_TRIAL_QUOTA.idFromName(trial.id))
        const quotaResponse = await quota.fetch(`https://quota/consume?expires=${trial.expires}`, { method: 'POST' })
        if (quotaResponse.status === 429) return reply(429, { error: 'This trial link has used all its AI requests.' })
        if (!quotaResponse.ok) return reply(503, { error: 'Trial access could not be checked.' })
      }
      const model = env.GEMINI_MODEL || 'gemini-3.1-flash-lite'
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(30_000),
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: sprigAdviceInstructions }] }, contents,
          generationConfig: { responseMimeType: 'application/json', responseJsonSchema: sprigAdviceConstraint, maxOutputTokens: 1200 },
        }),
      })
      if (response.status === 429) return reply(429, { error: 'Gemini request limit reached.' })
      if (!response.ok) return reply(502, { error: 'Gemini is unavailable.' })
      const result = await response.json()
      const answer = result.candidates?.[0]?.content?.parts?.filter(part => !part.thought).map(part => part.text ?? '').join('')
      return reply(200, parseSprigAdvice(JSON.parse(answer ?? '')))
    } catch {
      return reply(502, { error: 'Private AI couldn’t finish this reply.' })
    }
  },
}
