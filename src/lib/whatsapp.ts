/**
 * Live mode: sends a chat message through WhatsApp itself. The message is already saved on the lead;
 * this opens WhatsApp (app or WhatsApp Web) with the text filled in, and turns a payment plan or plot
 * picture into a secure download link valid for 30 days.
 */
import type { ChatMessage, Lead } from '../data/types'
import { useStore } from '../store/useStore'
import { normalizePhone, uid } from './format'
import { dataUrlBlob, safeName, signedUrl, uploadFile } from './files'

const THIRTY_DAYS = 60 * 60 * 24 * 30

async function linkFor(att: NonNullable<ChatMessage['attachment']>) {
  if (att.kind === 'pdf' && att.planId) {
    const plan = useStore.getState().plans.find(p => p.id === att.planId)
    if (!plan) return ''
    const { planPdf } = await import('./docs')
    const pdf = await planPdf(plan)
    const path = `shared/${safeName(plan.ref)}-${uid('').slice(1, 7)}.pdf`
    await uploadFile(path, pdf.output('blob'), 'application/pdf')
    return signedUrl(path, THIRTY_DAYS)
  }
  if (att.kind === 'image' && att.x != null && att.y != null) {
    const { plotSnapshot } = await import('./snapshot')
    const img = await plotSnapshot(att.x, att.y, att.name, 1200, 760)
    const path = `shared/${safeName(att.name)}-${uid('').slice(1, 7)}.jpg`
    await uploadFile(path, await dataUrlBlob(img), 'image/jpeg')
    return signedUrl(path, THIRTY_DAYS)
  }
  return ''
}

export async function deliver(win: Window | null, lead: Lead, text: string, att?: ChatMessage['attachment']) {
  const toast = useStore.getState().toast
  let body = text
  try {
    if (att) { const link = await linkFor(att); if (link) body = `${text}\n${link}` }
  } catch (e: any) { toast(`Could not prepare the file: ${e.message}`, 'err') }
  const url = `https://wa.me/${normalizePhone(lead.phone).replace('+', '')}?text=${encodeURIComponent(body)}`
  if (win && !win.closed) { win.location.href = url; return }
  try { await navigator.clipboard.writeText(body) } catch { /* ignore */ }
  toast('Your browser blocked the WhatsApp tab. The message is copied. Allow pop-ups for this site.', 'warn')
}
