const MAX_BYTES = 48 * 1024 * 1024
const CHUNK_BYTES = 1024 * 1024
const MAX_PARTS = 256
const UPLOAD_IDLE_LIMIT = 90 * 1000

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
      'Access-Control-Allow-Methods': 'GET, PUT, POST, OPTIONS',
      'Access-Control-Expose-Headers': 'ETag, X-Garden-Chunks',
      'Cache-Control': 'no-store',
      Vary: 'Origin',
    }
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
    if (url.pathname !== '/garden' || !['GET', 'PUT', 'POST'].includes(request.method)) {
      return new Response(null, { status: 404, headers: cors })
    }
    const token = request.headers.get('Authorization')?.match(/^Bearer ([0-9a-f]{64})$/)?.[1]
    if (!token) return new Response(null, { status: 401, headers: cors })
    if (request.method !== 'GET' && request.headers.get('If-Match') === '"0"'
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
    this.sql.exec('CREATE TABLE IF NOT EXISTS segmented (id INTEGER PRIMARY KEY, parts INTEGER NOT NULL)')
    this.sql.exec('CREATE TABLE IF NOT EXISTS uploads (id INTEGER PRIMARY KEY, token TEXT NOT NULL, revision INTEGER NOT NULL, touched INTEGER NOT NULL)')
    this.sql.exec('CREATE TABLE IF NOT EXISTS staged (id INTEGER PRIMARY KEY, data BLOB NOT NULL)')
  }

  revision() {
    return this.sql.exec('SELECT revision FROM version WHERE id = 1').toArray()[0]?.revision ?? 0
  }

  async fetch(request) {
    const params = new URL(request.url).searchParams
    if (request.method === 'GET') {
      const revision = this.revision()
      if (!revision) return new Response(null, { status: 404 })
      const headers = { ETag: '"' + revision + '"', 'Content-Type': 'application/octet-stream' }
      if (request.headers.get('If-None-Match') === headers.ETag) return new Response(null, { status: 304, headers })
      const segmented = this.sql.exec('SELECT parts FROM segmented WHERE id = 1').toArray()[0]
      if (segmented) {
        if (params.get('format') !== '2') return new Response(null, { status: 426 })
        const part = params.get('part')
        if (part === null) return new Response(null, { status: 200, headers: { ...headers, 'X-Garden-Chunks': String(segmented.parts) } })
        if (request.headers.get('If-Match') !== headers.ETag) return new Response(null, { status: 412 })
        if (!/^\d+$/.test(part) || Number(part) >= segmented.parts) return new Response(null, { status: 404 })
        const row = this.sql.exec('SELECT data FROM chunks WHERE id = ?', Number(part)).toArray()[0]
        return new Response(row?.data ?? null, { status: row ? 200 : 404, headers })
      }
      if (params.has('part')) return new Response(null, { status: 412 })
      const chunks = this.sql.exec('SELECT data FROM chunks ORDER BY id').toArray()
      return new Response(new Blob(chunks.map(chunk => chunk.data)), { headers })
    }

    const expected = request.headers.get('If-Match')
    if (!expected || !/^"\d+"$/.test(expected)) return new Response(null, { status: 428 })
    if (expected !== '"' + this.revision() + '"') return new Response(null, { status: 412 })
    if (params.get('format') === '2') return this.uploadPart(request, params, expected)
    if (request.method !== 'PUT') return new Response(null, { status: 400 })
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
      this.sql.exec('DELETE FROM segmented')
      chunks.forEach((chunk, index) => this.sql.exec('INSERT INTO chunks VALUES (?, ?)', index, chunk))
      this.sql.exec('INSERT OR REPLACE INTO version VALUES (1, ?)', revision + 1)
      return new Response(null, { status: 204, headers: { ETag: '"' + (revision + 1) + '"' } })
    })
  }

  async uploadPart(request, params, expected) {
    const upload = params.get('upload')
    if (!upload || !/^[0-9a-f-]{36}$/.test(upload)) return new Response(null, { status: 400 })
    const value = params.get(request.method === 'POST' ? 'count' : 'part')
    if (!value || !/^\d{1,3}$/.test(value)) return new Response(null, { status: 400 })
    const index = Number(value)
    if (request.method === 'PUT' && index >= MAX_PARTS) return new Response(null, { status: 413 })
    if (request.method === 'POST' && (index < 1 || index > MAX_PARTS)) return new Response(null, { status: 400 })

    let data
    if (request.method === 'PUT') {
      if (!request.body || request.headers.get('Content-Type') !== 'application/octet-stream') return new Response(null, { status: 400 })
      const reader = request.body.getReader()
      const buffer = new Uint8Array(CHUNK_BYTES + 28)
      let length = 0
      for (;;) {
        const { value: bytes, done } = await reader.read()
        if (done) break
        if (length + bytes.byteLength > buffer.byteLength) {
          await reader.cancel()
          return new Response(null, { status: 413 })
        }
        buffer.set(bytes, length)
        length += bytes.byteLength
      }
      if (length < 29) return new Response(null, { status: 400 })
      data = buffer.slice(0, length).buffer
    }
    return this.storage.transactionSync(() => {
      const revision = this.revision()
      if (expected !== '"' + revision + '"') return new Response(null, { status: 412 })
      const pending = this.sql.exec('SELECT token, revision, touched FROM uploads WHERE id = 1').toArray()[0]
      if (request.method === 'PUT' && index === 0 && pending?.token !== upload) {
        if (pending?.revision === revision && pending.touched > Date.now() - UPLOAD_IDLE_LIMIT) {
          return new Response(null, { status: 409 })
        }
        this.sql.exec('DELETE FROM staged')
        this.sql.exec('INSERT OR REPLACE INTO uploads VALUES (1, ?, ?, ?)', upload, revision, Date.now())
      } else if (!pending || pending.token !== upload) return new Response(null, { status: 409 })
      if (request.method === 'PUT') {
        this.sql.exec('INSERT OR REPLACE INTO staged VALUES (?, ?)', index, data)
        this.sql.exec('UPDATE uploads SET touched = ? WHERE id = 1', Date.now())
        return new Response(null, { status: 204 })
      }
      const stage = this.sql.exec('SELECT COUNT(*) AS count, MIN(id) AS first, MAX(id) AS last FROM staged').toArray()[0]
      if (stage.count !== index || stage.first !== 0 || stage.last !== index - 1) return new Response(null, { status: 409 })
      this.sql.exec('DELETE FROM chunks')
      this.sql.exec('INSERT INTO chunks SELECT id, data FROM staged')
      this.sql.exec('DELETE FROM staged')
      this.sql.exec('DELETE FROM uploads')
      this.sql.exec('INSERT OR REPLACE INTO segmented VALUES (1, ?)', index)
      this.sql.exec('INSERT OR REPLACE INTO version VALUES (1, ?)', revision + 1)
      return new Response(null, { status: 204, headers: { ETag: '"' + (revision + 1) + '"' } })
    })
  }
}
