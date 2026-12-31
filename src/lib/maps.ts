/**
 * Maps and floor plans uploaded for a project. A PDF is read in the browser (pdf.js) and every page becomes
 * a picture ("sheet"); a photo or scan is used as it is. Units are then pinned on a sheet, and that spot is
 * what payment plans print.
 *
 * The pictures live in Supabase Storage (live mode) or in this browser's own database (demo).
 */
import { useEffect, useState } from 'react'
import { BUCKET, LIVE, supabase } from './supabase'
import { uid } from './format'
import type { MapSheet } from '../data/types'

/** Longest side of a stored sheet in pixels: sharp enough to zoom into, small enough to load quickly. */
const MAX_SIDE = LIVE ? 4200 : 2800
export const MAX_PAGES = 30
export const MAX_MAP_FILE = 60_000_000

const path = (id: string) => `maps/${id}.jpg`

// ---- demo storage: IndexedDB (pictures are too big for localStorage) ----
function idb(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open('dastoor-maps', 1)
    r.onupgradeneeded = () => r.result.createObjectStore('maps')
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error)
  })
}
async function idbDo<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await idb()
  return new Promise((res, rej) => { const q = fn(d.transaction('maps', mode).objectStore('maps')); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error) })
}

async function store(id: string, blob: Blob) {
  if (LIVE) {
    const { error } = await supabase.storage.from(BUCKET).upload(path(id), blob, { contentType: 'image/jpeg', upsert: true })
    if (error) throw new Error(error.message)
  } else await idbDo('readwrite', s => s.put(blob, id))
  urls.set(id, Promise.resolve(URL.createObjectURL(blob)))
}

export async function removeMapImage(id: string) {
  urls.delete(id)
  try { if (LIVE) await supabase.storage.from(BUCKET).remove([path(id)]); else await idbDo('readwrite', s => s.delete(id)) } catch { /* the sheet is gone from the project either way */ }
}

const urls = new Map<string, Promise<string>>()
/** A URL the browser can draw for a stored sheet (downloaded once, then kept for this visit). */
export function mapImageUrl(id: string): Promise<string> {
  if (!urls.has(id)) {
    const p = (async () => {
      const blob = LIVE
        ? await supabase.storage.from(BUCKET).download(path(id)).then(r => { if (r.error || !r.data) throw new Error(r.error?.message || 'Plan picture not found'); return r.data })
        : await idbDo<Blob | undefined>('readonly', s => s.get(id))
      if (!blob) throw new Error('This plan picture is stored in another browser')
      return URL.createObjectURL(blob)
    })()
    p.catch(() => urls.delete(id))
    urls.set(id, p)
  }
  return urls.get(id)!
}

export function useMapUrl(id?: string) {
  const [state, setState] = useState<{ id?: string; url?: string; error?: string }>({})
  useEffect(() => {
    if (!id) return
    let on = true
    mapImageUrl(id).then(url => on && setState({ id, url }), e => on && setState({ id, error: e?.message || 'Could not load the plan' }))
    return () => { on = false }
  }, [id])
  return state.id === id ? state : {}
}

const toJpeg = (c: HTMLCanvasElement) => new Promise<Blob>((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('Could not save the picture')), 'image/jpeg', 0.86))

async function pictureSheet(file: Blob): Promise<{ blob: Blob; w: number; h: number }> {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('This picture could not be read')); i.src = url })
    const k = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight))
    const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k)
    const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height)
    return { blob: await toJpeg(c), w: c.width, h: c.height }
  } finally { URL.revokeObjectURL(url) }
}

/**
 * Turns an uploaded PDF or picture into stored sheets. `name` is used for a single sheet; PDF pages are
 * named "<name> · page 2" and so on (they can be renamed afterwards, e.g. "Ground floor").
 */
export async function importPlanFile(file: File, name: string, onProgress?: (done: number, total: number) => void): Promise<MapSheet[]> {
  if (file.size > MAX_MAP_FILE) throw new Error(`Files up to ${MAX_MAP_FILE / 1e6} MB only`)
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
  if (!isPdf && !/^image\//.test(file.type) && !/\.(png|jpe?g|webp)$/i.test(file.name)) throw new Error('Choose a PDF or a picture (JPG, PNG)')
  const out: MapSheet[] = []
  if (!isPdf) {
    onProgress?.(0, 1)
    const s = await pictureSheet(file); const id = uid('map')
    await store(id, s.blob); out.push({ id, name, w: s.w, h: s.h }); onProgress?.(1, 1)
    return out
  }
  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
  let doc
  try { doc = await task.promise }
  catch (e: any) { throw new Error(/password/i.test(e?.message || '') ? 'This PDF is locked with a password. Remove the password and upload it again.' : 'This PDF could not be read. Try exporting it again or upload a picture of the plan.') }
  try {
    const total = Math.min(doc.numPages, MAX_PAGES)
    for (let n = 1; n <= total; n++) {
      onProgress?.(n - 1, total)
      const page = await doc.getPage(n)
      const base = page.getViewport({ scale: 1 })
      const viewport = page.getViewport({ scale: MAX_SIDE / Math.max(base.width, base.height) })
      const c = document.createElement('canvas'); c.width = Math.round(viewport.width); c.height = Math.round(viewport.height)
      const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height)
      await page.render({ canvas: c, canvasContext: g, viewport }).promise
      const id = uid('map')
      await store(id, await toJpeg(c))
      out.push({ id, name: total > 1 ? `${name} · page ${n}` : name, w: c.width, h: c.height })
      page.cleanup(); c.width = c.height = 0
    }
    onProgress?.(total, total)
  } catch (e) {
    await Promise.all(out.map(s => removeMapImage(s.id))) // nothing half-uploaded is left behind
    throw e
  } finally { void task.destroy() }
  return out
}
