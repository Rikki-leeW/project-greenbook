const MAX_BYTES = 48 * 1024 * 1024
const CHUNK_BYTES = 1024 * 1024

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const origin = request.headers.get('Origin') ?? url.origin
    if (!env.GARDEN_SYNC_ORIGINS.split(',').includes(origin)) {
      return new Response(null, { status: 403 })
    }
    const cors = {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Headers': 'Authorization, Content-Type, If-Match, If-None-Match, X-Pilot-Code',
      'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS',
      'Access-Control-Expose-Headers': 'ETag',
      'Cache-Control': 'no-store',
      Vary: 'Origin',
    }
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
    if (url.pathname !== '/garden' || !['GET', 'PUT'].includes(request.method)) {
      return new Response(null, { status: 404, headers: cors })
    }
    const token = request.headers.get('Authorization')?.match(/^Bearer ([0-9a-f]{64})$/)?.[1]
    if (!token) return new Response(null, { status: 401, headers: cors })
    if (request.method === 'PUT' && request.headers.get('If-Match') === '"0"'
      && (!env.GARDEN_SYNC_PILOT || request.headers.get('X-Pilot-Code') !== env.GARDEN_SYNC_PILOT)) {
      return new Response(null, { status: 403, headers: cors })
    }
    const garden = env.GARDENS.get(env.GARDENS.idFromName(token))
    const result = await garden.fetch(request)
    const headers = new Headers(result.headers)
    for (const [key, value] of Object.entries(cors)) headers.set(key, value)
    return new Response(result.body, { status: result.status, headers })
  },
}

export class LinkedGarden {
  constructor(ctx) {
    this.storage = ctx.storage
    this.sql = ctx.storage.sql
    this.sql.exec('CREATE TABLE IF NOT EXISTS version (id INTEGER PRIMARY KEY, revision INTEGER NOT NULL)')
    this.sql.exec('CREATE TABLE IF NOT EXISTS chunks (id INTEGER PRIMARY KEY, data BLOB NOT NULL)')
  }

  revision() {
    return this.sql.exec('SELECT revision FROM version WHERE id = 1').toArray()[0]?.revision ?? 0
  }

  async fetch(request) {
    if (request.method === 'GET') {
      const revision = this.revision()
      if (!revision) return new Response(null, { status: 404 })
      const headers = { ETag: '"' + revision + '"', 'Content-Type': 'application/octet-stream' }
      if (request.headers.get('If-None-Match') === headers.ETag) return new Response(null, { status: 304, headers })
      const chunks = this.sql.exec('SELECT data FROM chunks ORDER BY id').toArray()
      return new Response(new Blob(chunks.map(chunk => chunk.data)), { headers })
    }

    const expected = request.headers.get('If-Match')
    if (!expected || !/^"\d+"$/.test(expected)) return new Response(null, { status: 428 })
    if (expected !== '"' + this.revision() + '"') return new Response(null, { status: 412 })
    if (request.headers.get('Content-Type') !== 'application/octet-stream' || !request.body) {
      return new Response(null, { status: 400 })
    }
    const reader = request.body.getReader()
    const chunks = []
    let bytes = 0
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      bytes += value.byteLength
      if (bytes > MAX_BYTES) {
        await reader.cancel()
        return new Response(null, { status: 413 })
      }
      for (let start = 0; start < value.byteLength; start += CHUNK_BYTES) {
        chunks.push(value.slice(start, start + CHUNK_BYTES).buffer)
      }
    }
    if (bytes < 29) return new Response(null, { status: 400 })
    return this.storage.transactionSync(() => {
      const revision = this.revision()
      if (expected !== '"' + revision + '"') return new Response(null, { status: 412 })
      this.sql.exec('DELETE FROM chunks')
      chunks.forEach((chunk, index) => this.sql.exec('INSERT INTO chunks VALUES (?, ?)', index, chunk))
      this.sql.exec('INSERT OR REPLACE INTO version VALUES (1, ?)', revision + 1)
      return new Response(null, { status: 204, headers: { ETag: '"' + (revision + 1) + '"' } })
    })
  }
}
