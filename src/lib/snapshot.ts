import { MAP_H, MAP_SRC, MAP_W } from './units'
import { mapImageUrl } from './maps'

const images = new Map<string, Promise<HTMLImageElement>>()
function loadImage(key: string, src: () => string | Promise<string>) {
  if (!images.has(key)) {
    const p = (async () => { const url = await src(); return new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('The plan picture could not be loaded')); i.src = url }) })()
    p.catch(() => images.delete(key))
    images.set(key, p)
  }
  return images.get(key)!
}
export const loadMapImage = () => loadImage('builtin', MAP_SRC)

/**
 * A close-up of a plan around one unit, with the unit circled in gold. Used on screen and in the PDF.
 * mapId = an uploaded sheet; without it the built-in master plan is used.
 */
export async function plotSnapshot(x: number, y: number, label: string, w = 760, h = 470, mapId?: string): Promise<string> {
  const img = mapId ? await loadImage(mapId, () => mapImageUrl(mapId)) : await loadMapImage()
  const fullW = mapId ? img.naturalWidth : MAP_W, fullH = mapId ? img.naturalHeight : MAP_H
  // output pixels per plan pixel: the big master plan is shown closer than a single uploaded sheet, where the
  // close-up covers about a third of the sheet so the surroundings stay recognisable
  let scale = mapId ? Math.max(w / (fullW * 0.36), h / (fullH * 0.36)) : 2.2
  scale = Math.max(scale, w / fullW, h / fullH) // never crop past the edges of a small sheet
  const sw = w / scale, sh = h / scale
  const sx = Math.max(0, Math.min(fullW - sw, x - sw / 2)), sy = Math.max(0, Math.min(fullH - sh, y - sh / 2))
  const c = document.createElement('canvas'); c.width = w; c.height = h
  const g = c.getContext('2d')!
  g.imageSmoothingQuality = 'high'
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h)
  g.drawImage(img, sx, sy, sw, sh, 0, 0, w, h)
  g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(0, 0, w, h)
  const px = (x - sx) * scale, py = (y - sy) * scale
  g.beginPath(); g.arc(px, py, 30, 0, Math.PI * 2); g.fillStyle = 'rgba(184,150,62,.35)'; g.fill()
  g.lineWidth = 5; g.strokeStyle = '#1E3A24'; g.stroke()
  g.beginPath(); g.arc(px, py, 44, 0, Math.PI * 2); g.lineWidth = 2.5; g.setLineDash([8, 6]); g.strokeStyle = '#B8963E'; g.stroke(); g.setLineDash([])
  // label tag
  g.font = '700 22px "Plus Jakarta Sans", sans-serif'
  const tw = g.measureText(label).width + 24
  const lx = Math.min(w - tw - 8, Math.max(8, px - tw / 2)), ly = py - 44 - 46 < 8 ? py + 52 : py - 44 - 46
  g.fillStyle = '#1E3A24'; g.beginPath(); (g as any).roundRect ? (g as any).roundRect(lx, ly, tw, 36, 8) : g.rect(lx, ly, tw, 36); g.fill()
  g.fillStyle = '#fff'; g.fillText(label, lx + 12, ly + 25)
  return c.toDataURL('image/jpeg', 0.88)
}
