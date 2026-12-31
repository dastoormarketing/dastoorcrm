/**
 * Cloudflare Worker entry: serves the built dashboard (dist/) and runs the same /api functions
 * that Vercel would. The handlers in /api read settings from process.env, which Cloudflare fills
 * from the Worker's variables and secrets (nodejs_compat).
 */
import * as adminUsers from '../api/admin-users.js'
import * as cron from '../api/cron.js'
import * as investors from '../api/investors.js'
import * as leads from '../api/leads.js'

type Handler = (req: Request) => Promise<Response> | Response
type Module = Partial<Record<'GET' | 'POST' | 'OPTIONS', Handler>>

const routes: Record<string, Module> = {
  '/api/admin-users': adminUsers,
  '/api/cron': cron,
  '/api/investors': investors,
  '/api/leads': leads,
}

export default {
  async fetch(req: Request, env: { ASSETS: { fetch: (r: Request) => Promise<Response> } }) {
    const path = new URL(req.url).pathname.replace(/\/+$/, '')
    const mod = routes[path]
    if (!mod) {
      if (path.startsWith('/api/')) return Response.json({ error: 'Not found' }, { status: 404 })
      return env.ASSETS.fetch(req)
    }
    const fn = mod[req.method as keyof Module]
    if (!fn) return Response.json({ error: 'Method not allowed' }, { status: 405 })
    return fn(req)
  },
}
