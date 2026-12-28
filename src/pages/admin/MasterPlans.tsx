import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { TransformComponent, TransformWrapper, type ReactZoomPanPinchContentRef } from 'react-zoom-pan-pinch'
import { Layers, Maximize2, Minus, Plus, Search, X } from 'lucide-react'
import { Badge, StatusBadge, cx } from '../../components/ui'
import UnitDrawer from '../../components/UnitDrawer'
import { MAP_H, MAP_SRC, MAP_W, grid, useAllUnits } from '../../lib/units'
import { PLOT_CATEGORIES, PLOT_COLORS } from '../../data/seed'
import type { Unit, UnitStatus } from '../../data/types'
import { UNIT_STATUS_LABEL } from '../../data/types'
import { n0 } from '../../lib/format'

const STATUS_COLOR: Record<UnitStatus, string> = { available: '#2E9A57', hold: '#E39A1F', booked: '#2F6FB0', sold: '#8A918B' }

export default function MasterPlans() {
  const [params, setParams] = useSearchParams()
  const units = useAllUnits()
  const plots = useMemo(() => units.filter(u => u.projectId === 'fh' && u.x != null), [units]) // plots added by hand have no place on the map
  const [q, setQ] = useState(params.get('q') || '')
  const [sizes, setSizes] = useState<string[]>([])
  const [statuses, setStatuses] = useState<UnitStatus[]>([])
  const [selected, setSelected] = useState<Unit | null>(null)
  const [drawer, setDrawer] = useState<Unit | null>(null)
  const [layerStatus, setLayerStatus] = useState(true)
  const [layers, setLayers] = useState(false)
  const [view, setView] = useState({ x: 0, y: 0, scale: 0.2 })
  const [box, setBox] = useState({ w: 800, h: 600 })
  const wrap = useRef<HTMLDivElement>(null)
  const api = useRef<ReactZoomPanPinchContentRef>(null)
  const fit = Math.min(box.w / MAP_W, box.h / MAP_H)

  useEffect(() => {
    const el = wrap.current; if (!el) return
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight })); ro.observe(el); return () => ro.disconnect()
  }, [])

  const filtered = useMemo(() => {
    const t = q.trim().toUpperCase().replace(/^PLOT\s*/, '')
    const exact = t && plots.some(p => p.number.slice(5) === t)
    return plots.filter(p => (!t || p.number.slice(5) === t || (!exact && t.length >= 2 && p.number.slice(5).startsWith(t))) && (!sizes.length || sizes.includes(p.category)) && (!statuses.length || statuses.includes(p.status)))
  }, [plots, q, sizes, statuses])
  const results = useMemo(() => {
    const t = q.trim().toUpperCase().replace(/^PLOT\s*/, '')
    return [...filtered].sort((a, b) => (a.number.slice(5) === t ? 0 : 1) - (b.number.slice(5) === t ? 0 : 1) || a.number.localeCompare(b.number, undefined, { numeric: true })).slice(0, 60)
  }, [filtered, q])
  const filtering = !!q.trim() || sizes.length > 0 || statuses.length > 0

  const flyTo = useCallback((u: Unit, scale = 1.6) => {
    if (!api.current || u.x == null) return
    api.current.setTransform(box.w / 2 - u.x * scale, box.h / 2 - u.y! * scale, scale, 500, 'easeOut')
    setSelected(u)
  }, [box])

  // open from a link (?q=44 or ?unit=fh:123)
  const initDone = useRef(false)
  useEffect(() => {
    if (initDone.current || !plots.length || !api.current) return
    const key = params.get('unit')
    const target = key ? plots.find(p => p.key === key) : params.get('q') ? results[0] : null
    initDone.current = true
    if (target) setTimeout(() => flyTo(target), 250)
  }, [plots, results, params, flyTo])

  const visible = useMemo(() => {
    if (!plots.length) return []
    const pool = filtering ? filtered : layerStatus ? plots : []
    if (!filtering && view.scale < fit * 2.2) return [] // whole-plan view: show the plan itself
    const x0 = -view.x / view.scale, y0 = -view.y / view.scale, x1 = x0 + box.w / view.scale, y1 = y0 + box.h / view.scale
    return pool.filter(p => p.x! >= x0 - 20 && p.x! <= x1 + 20 && p.y! >= y0 - 20 && p.y! <= y1 + 20).slice(0, 2500)
  }, [plots, filtered, filtering, layerStatus, view, box, fit])
  const r = Math.max(5, Math.min(11, 7 / Math.sqrt(view.scale / 1.2)))
  const counts = useMemo(() => { const c: Record<string, number> = {}; for (const p of plots) c[p.status] = (c[p.status] || 0) + 1; return c }, [plots])

  return (
    <div className="flex h-[calc(100vh-64px)] flex-col lg:flex-row">
      {/* side panel */}
      <aside className="scroll-thin flex max-h-[45vh] w-full flex-none flex-col overflow-y-auto border-b border-line bg-white lg:max-h-none lg:w-[340px] lg:border-b-0 lg:border-r">
        <div className="border-b border-line p-4">
          <div className="mb-3 flex items-center justify-between"><h1 className="text-lg font-extrabold text-brand-700">Master plans</h1><Badge tone="gold">Faisal Hills</Badge></div>
          <div className="flex items-center gap-2 rounded-lg border border-[#DCD8CD] px-3 py-2 focus-within:border-gold-500 focus-within:ring-4 focus-within:ring-gold-500/15">
            <Search size={16} className="text-[#999]" />
            <input value={q} onChange={e => { setQ(e.target.value); setParams({}, { replace: true }) }} placeholder="Plot number, e.g. 44" className="w-full bg-transparent text-sm outline-none" autoFocus={!params.get('unit')} />
            {q && <button onClick={() => setQ('')} aria-label="Clear"><X size={15} className="text-[#999]" /></button>}
          </div>
          <p className="mt-2 text-xs text-[#8b8f88]">{plots.length ? (filtering ? `${n0(filtered.length)} plots match` : `${n0(plots.length)} plots on this plan · type a number to find one`) : 'Loading the master plan…'}</p>
        </div>
        {filtering && (
          <div className="border-b border-line p-3">
            {results.map(p => (
              <button key={p.key} onClick={() => flyTo(p)} className={cx('mb-1.5 w-full rounded-lg border px-3 py-2.5 text-left transition', selected?.key === p.key ? 'border-gold-400 bg-gold-50' : 'border-[#EEE] hover:border-brand-200 hover:bg-[#FAF9F6]')}>
                <div className="flex items-center justify-between"><b className="text-sm text-brand-700">{p.number}</b><StatusBadge status={p.status} /></div>
                <p className="mt-0.5 text-[11px] text-[#7b827c]">{p.category} · {p.area ? `${n0(p.area)} sq ft` : ''} · grid {grid(p.x!, p.y!)}</p>
              </button>
            ))}
            {filtered.length > results.length && <p className="px-1 py-1 text-xs text-[#999]">Showing 60 of {n0(filtered.length)}. Add a filter to narrow down.</p>}
            {!filtered.length && <p className="px-1 py-3 text-sm text-[#999]">No plot matches. Check the number or clear the filters.</p>}
          </div>
        )}
        <div className="space-y-4 p-4">
          <div><p className="label">Plot size</p><div className="flex flex-wrap gap-1.5">{PLOT_CATEGORIES.map((c, i) => <button key={c} onClick={() => setSizes(s => s.includes(c) ? s.filter(x => x !== c) : [...s, c])} className={cx('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold', sizes.includes(c) ? 'border-brand-700 bg-brand-700 text-white' : 'border-[#E2DED4] bg-white text-[#555]')}><i className="h-2.5 w-2.5 rounded-sm border border-black/10" style={{ background: PLOT_COLORS[i] }} />{c}</button>)}</div></div>
          <div><p className="label">Status</p><div className="flex flex-wrap gap-1.5">{(Object.keys(UNIT_STATUS_LABEL) as UnitStatus[]).map(s => <button key={s} onClick={() => setStatuses(x => x.includes(s) ? x.filter(y => y !== s) : [...x, s])} className={cx('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold', statuses.includes(s) ? 'border-brand-700 bg-brand-700 text-white' : 'border-[#E2DED4] bg-white text-[#555]')}><i className="h-2 w-2 rounded-full" style={{ background: STATUS_COLOR[s] }} />{UNIT_STATUS_LABEL[s]} · {n0(counts[s] || 0)}</button>)}</div></div>
          {(sizes.length > 0 || statuses.length > 0) && <button onClick={() => { setSizes([]); setStatuses([]) }} className="text-xs font-semibold text-gold-700 hover:underline">Clear filters</button>}
          <div className="rounded-lg bg-cream p-3 text-xs text-[#6d6550]">Shops and apartments in Faisal Jewel and The Hills Residences are in <Link to="/admin/inventory" className="font-semibold text-gold-700 hover:underline">Inventory</Link>.</div>
        </div>
      </aside>

      {/* map */}
      <div ref={wrap} className="relative min-h-[360px] flex-1 overflow-hidden bg-[#E9E6DE]">
        <TransformWrapper ref={api} initialScale={fit} minScale={fit * 0.9} maxScale={4} limitToBounds={false} centerOnInit wheel={{ step: 0.12 }} doubleClick={{ step: 0.8 }}
          onTransform={(_, s) => setView({ x: s.positionX, y: s.positionY, scale: s.scale })} onInit={ref => { const s = ref.state; setView({ x: s.positionX, y: s.positionY, scale: s.scale }) }} key={Math.round(fit * 1e4)}>
          <TransformComponent wrapperStyle={{ width: '100%', height: '100%' }} contentStyle={{ width: MAP_W, height: MAP_H }}>
            <div style={{ width: MAP_W, height: MAP_H, position: 'relative' }}>
              <img src={MAP_SRC()} alt="Faisal Hills master plan" width={MAP_W} height={MAP_H} draggable={false} style={{ display: 'block', userSelect: 'none' }} />
              <svg width={MAP_W} height={MAP_H} className="absolute inset-0" style={{ pointerEvents: 'none' }}>
                {visible.map(p => <circle key={p.key} cx={p.x} cy={p.y} r={r} fill={STATUS_COLOR[p.status]} fillOpacity={0.55} stroke="#fff" strokeWidth={1.2} style={{ pointerEvents: 'auto', cursor: 'pointer' }} onClick={() => setSelected(p)} />)}
                {selected && <g><circle cx={selected.x} cy={selected.y} r={14} fill="none" stroke="#B8963E" strokeWidth={4} className="pulse-ring" /><circle cx={selected.x} cy={selected.y} r={13} fill="rgba(184,150,62,.45)" stroke="#1E3A24" strokeWidth={3.5} /></g>}
              </svg>
            </div>
          </TransformComponent>
        </TransformWrapper>

        {selected && (
          <div className="animate-pop absolute bottom-4 left-1/2 z-10 w-[300px] -translate-x-1/2 rounded-xl bg-white p-4 shadow-pop sm:bottom-auto sm:left-auto sm:right-16 sm:top-4 sm:translate-x-0">
            <div className="flex items-center justify-between"><b className="text-lg font-extrabold text-brand-700">{selected.number}</b><div className="flex items-center gap-2"><StatusBadge status={selected.status} /><button onClick={() => setSelected(null)} aria-label="Close"><X size={15} className="text-[#999]" /></button></div></div>
            <p className="mt-0.5 text-xs text-[#777]">{selected.category} · {n0(selected.area)} sq ft · grid {grid(selected.x!, selected.y!)}</p>
            <div className="mt-3 flex gap-2"><button onClick={() => setDrawer(selected)} className="flex-1 rounded-lg bg-brand-700 py-2 text-xs font-semibold text-white hover:bg-brand-600">Open details</button><Link to={`/admin/payment-plans/new?unit=${encodeURIComponent(selected.key)}`} className="flex-1 rounded-lg bg-gold-500 py-2 text-center text-xs font-semibold text-white hover:bg-gold-600">Payment plan</Link></div>
          </div>
        )}

        <div className="absolute right-3 top-3 flex flex-col gap-1.5">
          {[[<Plus size={17} />, () => api.current?.zoomIn(0.4), 'Zoom in'], [<Minus size={17} />, () => api.current?.zoomOut(0.4), 'Zoom out'], [<Maximize2 size={15} />, () => api.current?.centerView(fit, 400), 'Whole plan']].map(([i, f, l]: any) => <button key={l} onClick={f} title={l} aria-label={l} className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-brand-700 shadow-card hover:bg-brand-50">{i}</button>)}
        </div>
        <div className="absolute bottom-3 left-3">
          <button onClick={() => setLayers(l => !l)} className="flex items-center gap-1.5 rounded-lg bg-white px-3 py-2 text-xs font-semibold text-brand-700 shadow-card"><Layers size={14} /> Layers</button>
          {layers && <div className="animate-pop absolute bottom-11 left-0 w-60 rounded-xl bg-white p-3 text-xs shadow-pop">
            <label className="flex cursor-pointer items-center gap-2 py-1"><input type="checkbox" checked={layerStatus} onChange={e => setLayerStatus(e.target.checked)} className="accent-[#1E3A24]" /> Plot status dots (when zoomed in)</label>
            <div className="mt-2 grid grid-cols-2 gap-1 border-t border-line pt-2">{(Object.keys(STATUS_COLOR) as UnitStatus[]).map(s => <span key={s} className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full" style={{ background: STATUS_COLOR[s] }} />{UNIT_STATUS_LABEL[s]}</span>)}</div>
          </div>}
        </div>
        {!filtering && view.scale < fit * 2.2 && <div className="pointer-events-none absolute left-1/2 top-3 -translate-x-1/2 rounded-full bg-brand-800/85 px-3 py-1.5 text-[11px] font-semibold text-white">Zoom in or search to see plot status</div>}
        <div className="absolute bottom-3 right-3 rounded-md bg-white/90 px-2 py-1 text-[10px] text-[#666]">Faisal Hills master plan · May 2026</div>
      </div>
      <UnitDrawer unit={drawer} onClose={() => setDrawer(null)} />
    </div>
  )
}
