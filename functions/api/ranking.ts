// Cloudflare Pages Function: ranking API.
// Works with a D1 binding named DB (see schema.sql). Without D1 it returns
// seed data so the site still works immediately after deploy.
interface Env { DB?: D1Database }
interface D1Database {
  prepare(q: string): { bind(...v: unknown[]): { run(): Promise<unknown>; all<T>(): Promise<{ results: T[] }> }; all<T>(): Promise<{ results: T[] }> }
}

const SEED = [
  { name: 'メダル王', score: 18420 },
  { name: 'プッシャー職人', score: 15230 },
  { name: '777ハンター', score: 13980 },
  { name: '倉庫の主', score: 11240 },
  { name: 'コインコレクター', score: 9870 },
]

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8' } })

export const onRequestGet = async ({ env }: { env: Env }) => {
  if (!env.DB) return json({ ranking: SEED, source: 'seed' })
  try {
    const { results } = await env.DB.prepare('SELECT name, score FROM ranking ORDER BY score DESC LIMIT 50').all<{ name: string; score: number }>()
    return json({ ranking: results.length ? results : SEED, source: 'd1' })
  } catch {
    return json({ ranking: SEED, source: 'seed-fallback' })
  }
}

export const onRequestPost = async ({ request, env }: { request: Request; env: Env }) => {
  let body: { name?: string; score?: number }
  try { body = await request.json() } catch { return json({ error: 'invalid json' }, 400) }
  const name = String(body.name ?? 'プレイヤー').slice(0, 24)
  const score = Math.max(0, Math.floor(Number(body.score ?? 0)))
  if (!env.DB) return json({ ok: true, stored: false })
  try {
    await env.DB.prepare(
      'INSERT INTO ranking (name, score, updated_at) VALUES (?, ?, datetime(\'now\')) ON CONFLICT(name) DO UPDATE SET score = MAX(score, excluded.score), updated_at = excluded.updated_at',
    ).bind(name, score).run()
    return json({ ok: true, stored: true })
  } catch {
    return json({ ok: false, stored: false }, 500)
  }
}
