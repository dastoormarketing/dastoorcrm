import { useStore } from '../store/useStore'
import type { Doc, PaymentPlan } from '../data/types'
import { asset } from './format'
import { buildPlanPdf } from './pdf'
import { saveFile } from './saveFile'
import { LIVE } from './supabase'
import { dataUrlBlob, downloadStored, removeStored, uploadFile } from './files'

/** Where an uploaded file lives in Supabase Storage (live mode). */
const storedPath = (id: string) => `uploads/${id}`

export function openStoredImage(id: string, name: string) {
  if (LIVE) { downloadStored(storedPath(id), name).catch(e => useStore.getState().toast(`Could not open the receipt: ${e.message}`, 'err')); return }
  const url = readFiles()[id]
  if (!url) { useStore.getState().toast('Receipt not stored in this browser', 'warn'); return }
  fetch(url).then(r => r.blob()).then(b => saveFile(name, b))
}

const FILES_KEY = 'dastoor-files'
const readFiles = (): Record<string, string> => { try { return JSON.parse(localStorage.getItem(FILES_KEY) || '{}') } catch { return {} } }

/** Max upload size: Supabase Storage in live mode, the browser's own storage in the demo. */
export const MAX_UPLOAD = LIVE ? 25_000_000 : 3_000_000

/** Saves an uploaded file: to Supabase Storage (live) or this browser (demo). Resolves false if it failed. */
export async function storeUploadedFile(id: string, file: Blob | string): Promise<boolean> {
  if (LIVE) {
    try { await uploadFile(storedPath(id), typeof file === 'string' ? await dataUrlBlob(file) : file); return true }
    catch (e: any) { useStore.getState().toast(`Upload failed: ${e.message}`, 'err'); return false }
  }
  const dataUrl = typeof file === 'string' ? file : await new Promise<string>(res => { const r = new FileReader(); r.onload = () => res(r.result as string); r.readAsDataURL(file) })
  const all = readFiles(); all[id] = dataUrl
  try { localStorage.setItem(FILES_KEY, JSON.stringify(all)); return true } catch { return false }
}
export function removeUploadedFile(id: string) {
  if (LIVE) { void removeStored(storedPath(id)); return }
  const all = readFiles(); delete all[id]; localStorage.setItem(FILES_KEY, JSON.stringify(all))
}

export async function planPdf(plan: PaymentPlan) {
  const s = useStore.getState()
  // the names saved on the plan win: they still print after the project is renamed or deleted, and cover properties that are not in the inventory
  const proj = s.salesProjects.find(p => p.id === plan.projectId)
  const unit = s.towerUnits.find(u => u.key === plan.unitKey)
  return buildPlanPdf(plan, { projectName: plan.projectName || proj?.name || plan.unitLabel.split(' · ')[1] || '', developer: plan.developer ?? proj?.developer ?? '', agentName: s.users.find(u => u.id === plan.createdBy)?.name || 'Dastoor', floor: unit && proj?.kind !== 'plots' ? unit.floor?.replace(/\s*floor$/i, '') || undefined : undefined }) // a plot's block is already in its label
}

export async function downloadPlan(plan: PaymentPlan) {
  const doc = await planPdf(plan)
  await saveFile(`${plan.ref} ${plan.unitLabel.split(' · ')[0]}.pdf`, doc.output('blob'))
}

/** Opens any document: a real file, an uploaded file, or a payment plan rebuilt from its saved numbers. */
export async function openDoc(d: Doc) {
  const s = useStore.getState()
  if (d.planId) {
    const plan = s.plans.find(p => p.id === d.planId)
    if (plan) return downloadPlan(plan)
  }
  if (LIVE && d.stored && !d.file) {
    try { await downloadStored(storedPath(d.id), d.name) } catch (e: any) { s.toast(`Could not open this file: ${e.message}`, 'err') }
    return
  }
  const url = d.file ? asset(d.file) : readFiles()[d.id]
  if (!url) { s.toast('This file was uploaded on another device and is not stored in this browser', 'warn'); return }
  try { await saveFile(d.name.endsWith('.pdf') || /\.(png|jpe?g)$/i.test(d.name) ? d.name : `${d.name}.pdf`, await (await fetch(url)).blob()) } catch { s.toast('Could not open this file', 'err') }
}
