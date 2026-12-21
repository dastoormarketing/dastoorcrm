/**
 * /api/leads · new leads from outside the dashboard.
 *
 * 1) Facebook & Instagram lead ads (Meta webhook, "leadgen" field)
 *    GET  verifies the webhook (hub.verify_token must equal META_VERIFY_TOKEN)
 *    POST receives the lead id, fetches the answers from the Graph API with META_PAGE_ACCESS_TOKEN,
 *         checks the X-Hub-Signature-256 header with META_APP_SECRET (if set)
 *
 * 2) Anything else (website contact form, Zapier / Make, property portals)
 *    POST with header  x-webhook-secret: <LEAD_WEBHOOK_SECRET>  (or ?secret=...)
 *    JSON or form fields: name, phone, source (website | portal | whatsapp | facebook | instagram),
 *    campaign, project (fh | fj | hr or the name), interest, budget, city, message
 *
 * Every lead goes through the assignment rules, exactly like inside the dashboard.
 */
import { createHmac, timingSafeEqual } from 'node:crypto'
import type { LeadSource } from '../src/data/types.js'
import { HttpError, db, handle, hasSecret, ingestLead, json, preflight, projectFrom, type IncomingLead } from './_lib.js'

const GRAPH = 'https://graph.facebook.com/v21.0'
const SOURCES: LeadSource[] = ['facebook', 'instagram', 'whatsapp', 'website', 'portal']

export const OPTIONS = preflight

export const GET = handle(async req => {
  const u = new URL(req.url)
  if (u.searchParams.get('hub.mode') === 'subscribe') {
    if (process.env.META_VERIFY_TOKEN && u.searchParams.get('hub.verify_token') === process.env.META_VERIFY_TOKEN) return new Response(u.searchParams.get('hub.challenge') || '', { status: 200 })
    return new Response('Verify token does not match', { status: 403 })
  }
  return json({ ok: true, message: 'Dastoor lead webhook. POST leads here.' })
})

export const POST = handle(async req => {
  const raw = await req.text()
  const type = req.headers.get('content-type') || ''
  const body: any = type.includes('application/x-www-form-urlencoded') ? Object.fromEntries(new URLSearchParams(raw))
    : type.includes('multipart/form-data') ? Object.fromEntries([...(await new Response(raw, { headers: { 'content-type': type } }).formData()).entries()].filter(([, v]) => typeof v === 'string'))
    : safeJson(raw)

  // ---- Meta lead ads ----
  if (body?.object === 'page' || body?.object === 'instagram') {
    verifyMeta(req, raw)
    const s = db()
    const results = []
    for (const entry of body.entry || []) for (const ch of entry.changes || []) {
      if (ch.field !== 'leadgen' || !ch.value?.leadgen_id) continue
      try { results.push(await ingestLead(s, await fetchMetaLead(ch.value.leadgen_id))) }
      catch (e: any) { console.error('meta lead', ch.value.leadgen_id, e.message); results.push({ error: e.message }) }
    }
    return json({ ok: true, results }) // always 200 so Meta does not keep retrying
  }

  // ---- website / Zapier / portals ----
  if (!hasSecret(req, process.env.LEAD_WEBHOOK_SECRET)) throw new HttpError(401, 'Missing or wrong webhook secret')
  const src = String(body.source || 'website').toLowerCase() as LeadSource
  const known = new Set(['name', 'phone', 'source', 'campaign', 'project', 'projectId', 'interest', 'budget', 'city', 'message', 'secret', 'form'])
  const extra: Record<string, string> = { ...(typeof body.form === 'object' ? body.form : {}) }
  for (const [k, v] of Object.entries(body)) if (!known.has(k) && typeof v !== 'object') extra[k] = String(v)
  if (body.message) extra['Message'] = String(body.message)
  const lead: IncomingLead = {
    name: String(body.name || body.full_name || ''), phone: String(body.phone || body.mobile || body.phone_number || ''),
    source: SOURCES.includes(src) ? src : 'website', campaign: body.campaign ? String(body.campaign) : src === 'website' ? 'dastoor.pk contact form' : '',
    projectId: ['fh', 'fj', 'hr'].includes(body.projectId || body.project) ? (body.projectId || body.project) : projectFrom(body.project, body.campaign, body.interest),
    interest: body.interest ? String(body.interest) : undefined, budget: body.budget ? String(body.budget) : undefined, city: body.city ? String(body.city) : undefined, form: extra,
  }
  return json({ ok: true, ...(await ingestLead(db(), lead)) })
})

function safeJson(raw: string) { try { return JSON.parse(raw || '{}') } catch { throw new HttpError(400, 'Body must be JSON or form fields') } }

function verifyMeta(req: Request, raw: string) {
  const secret = process.env.META_APP_SECRET
  if (!secret) return // optional, but recommended
  const sig = req.headers.get('x-hub-signature-256') || ''
  const want = 'sha256=' + createHmac('sha256', secret).update(raw).digest('hex')
  if (sig.length !== want.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(want))) throw new HttpError(401, 'Bad Meta signature')
}

async function fetchMetaLead(id: string): Promise<IncomingLead> {
  const token = process.env.META_PAGE_ACCESS_TOKEN
  if (!token) throw new HttpError(500, 'META_PAGE_ACCESS_TOKEN is not set')
  const r = await fetch(`${GRAPH}/${encodeURIComponent(id)}?fields=field_data,campaign_name,ad_name,form_id,platform&access_token=${encodeURIComponent(token)}`)
  const d: any = await r.json()
  if (!r.ok || d.error) throw new Error(d.error?.message || `Graph API ${r.status}`)
  const fields: Record<string, string> = {}
  for (const f of d.field_data || []) fields[String(f.name)] = (f.values || []).join(', ')
  const pick = (re: RegExp) => Object.entries(fields).find(([k]) => re.test(k))?.[1]
  const name = fields.full_name || [fields.first_name, fields.last_name].filter(Boolean).join(' ') || pick(/name/i) || 'Facebook lead'
  const phone = fields.phone_number || pick(/phone|mobile|whatsapp/i) || ''
  const form: Record<string, string> = {}
  for (const [k, v] of Object.entries(fields)) if (!/^(full_name|first_name|last_name|phone_number|email)$/.test(k)) form[k.replace(/_/g, ' ').replace(/^\w/, c => c.toUpperCase())] = v
  if (fields.email) form['Email'] = fields.email
  const campaign = d.campaign_name || d.ad_name || ''
  return {
    name, phone, source: d.platform === 'ig' ? 'instagram' : 'facebook', campaign, city: fields.city || pick(/city/i),
    interest: pick(/looking|interest|size|type|plot|property/i), budget: pick(/budget|price/i),
    projectId: projectFrom(campaign, d.ad_name, JSON.stringify(fields)), form,
  }
}
