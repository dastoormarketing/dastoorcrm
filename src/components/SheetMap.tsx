import { useEffect, useRef, useState } from 'react'
import { TransformComponent, TransformWrapper, type ReactZoomPanPinchContentRef } from 'react-zoom-pan-pinch'
import { Maximize2, Minus, Plus } from 'lucide-react'
import { useMapUrl } from '../lib/maps'
import { cx } from './ui'
import type { MapSheet } from '../data/types'

export type Pin = { key: string; x: number; y: number; color: string; label?: string }

/**
 * One uploaded plan (a PDF page or a picture) that can be zoomed and dragged, with the units pinned on it.
 * With onPick, a click on the plan reports that spot in the plan's own pixels: this is how a unit is placed.
 */
export default function SheetMap({ sheet, pins = [], selectedKey, onPin, onPick, mark, focus, className }: {
  sheet: MapSheet; pins?: Pin[]; selectedKey?: string; onPin?: (key: string) => void
  onPick?: (x: number, y: number) => void
  /** the spot being chosen right now */
  mark?: { x: number; y: number } | null
  /** move the view to this spot (changes when a unit is picked from a list) */
  focus?: { x: number; y: number; at: number } | null
  className?: string
}) {
  const { url, error } = useMapUrl(sheet.id)
  const wrap = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const api = useRef<ReactZoomPanPinchContentRef>(null)
  const [box, setBox] = useState({ w: 800, h: 500 })
  const [scale, setScale] = useState(0.2)
  const down = useRef({ x: 0, y: 0 })
  useEffect(() => {
    const el = wrap.current; if (!el) return
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth || 800, h: el.clientHeight || 500 })); ro.observe(el); return () => ro.disconnect()
  }, [])
  const fit = Math.min(box.w / sheet.w, box.h / sheet.h)
  useEffect(() => {
    if (!focus || !api.current) return
    const s = Math.max(fit * 2.4, Math.min(1.2, fit * 4))
    api.current.setTransform(box.w / 2 - focus.x * s, box.h / 2 - focus.y * s, s, 450, 'easeOut')
  }, [focus?.at]) // eslint-disable-line
  // pins and labels keep the same size on screen whatever the zoom
  const r = 9 / scale, font = 11.5 / scale
  const showLabels = pins.length <= 40 || scale > fit * 1.7
  const click = (e: React.MouseEvent) => {
    if (!onPick || !content.current) return
    if (Math.abs(e.clientX - down.current.x) + Math.abs(e.clientY - down.current.y) > 6) return // that was a drag
    const b = content.current.getBoundingClientRect()
    const x = (e.clientX - b.left) / b.width * sheet.w, y = (e.clientY - b.top) / b.height * sheet.h
    if (x >= 0 && y >= 0 && x <= sheet.w && y <= sheet.h) onPick(Math.round(x), Math.round(y))
  }
  return (
    <div ref={wrap} className={cx('relative overflow-hidden bg-[#E9E6DE]', onPick && 'cursor-crosshair', className)}>
      {error ? <div className="flex h-full items-center justify-center p-6 text-center text-sm text-[#A2271B]">{error}</div>
        : !url ? <div className="flex h-full items-center justify-center text-sm text-[#8b8f88]"><span className="mr-2 h-5 w-5 animate-spin rounded-full border-2 border-brand-100 border-t-brand-600" />Loading the plan…</div>
        : <TransformWrapper ref={api} initialScale={fit} minScale={fit * 0.8} maxScale={Math.max(3, fit * 12)} limitToBounds={false} centerOnInit wheel={{ step: 0.12 }} doubleClick={{ disabled: !!onPick, step: 0.8 }}
          onTransform={(_, s) => setScale(s.scale)} onInit={ref => setScale(ref.state.scale)} key={`${sheet.id}:${Math.round(fit * 1e4)}`}>
          <TransformComponent wrapperStyle={{ width: '100%', height: '100%' }} contentStyle={{ width: sheet.w, height: sheet.h }}>
            <div ref={content} style={{ width: sheet.w, height: sheet.h, position: 'relative' }} onPointerDown={e => { down.current = { x: e.clientX, y: e.clientY } }} onClick={click}>
              <img src={url} alt={sheet.name} width={sheet.w} height={sheet.h} draggable={false} style={{ display: 'block', userSelect: 'none' }} />
              <svg width={sheet.w} height={sheet.h} className="absolute inset-0" style={{ pointerEvents: 'none' }}>
                {pins.map(p => {
                  const sel = p.key === selectedKey
                  return (
                    <g key={p.key} style={{ pointerEvents: onPin ? 'auto' : 'none', cursor: onPin ? 'pointer' : undefined }} onClick={e => { if (!onPin) return; e.stopPropagation(); onPin(p.key) }}>
                      {sel && <circle cx={p.x} cy={p.y} r={r * 2.1} fill="rgba(184,150,62,.3)" stroke="#B8963E" strokeWidth={2.5 / scale} />}
                      <circle cx={p.x} cy={p.y} r={r} fill={p.color} fillOpacity={0.88} stroke="#fff" strokeWidth={2 / scale} />
                      {p.label && (showLabels || sel) && <text x={p.x} y={p.y - r * 1.5} textAnchor="middle" fontSize={font} fontWeight={700} fill="#1E3A24" stroke="#fff" strokeWidth={3.2 / scale} paintOrder="stroke" style={{ fontFamily: '"Plus Jakarta Sans", sans-serif' }}>{p.label}</text>}
                    </g>
                  )
                })}
                {mark && <g><circle cx={mark.x} cy={mark.y} r={r * 2.4} fill="rgba(184,150,62,.35)" stroke="#B8963E" strokeWidth={2.5 / scale} strokeDasharray={`${6 / scale} ${4 / scale}`} /><circle cx={mark.x} cy={mark.y} r={r * 0.9} fill="#B8963E" stroke="#1E3A24" strokeWidth={2.5 / scale} /></g>}
              </svg>
            </div>
          </TransformComponent>
        </TransformWrapper>}
      {url && <div className="absolute right-3 top-3 flex flex-col gap-1.5">
        {[[<Plus size={17} />, () => api.current?.zoomIn(0.4), 'Zoom in'], [<Minus size={17} />, () => api.current?.zoomOut(0.4), 'Zoom out'], [<Maximize2 size={15} />, () => api.current?.centerView(fit, 400), 'Whole plan']].map(([i, f, l]: any) => <button type="button" key={l} onClick={f} title={l} aria-label={l} className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-brand-700 shadow-card hover:bg-brand-50">{i}</button>)}
      </div>}
    </div>
  )
}
