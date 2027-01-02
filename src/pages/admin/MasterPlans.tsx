import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { TransformComponent, TransformWrapper, type ReactZoomPanPinchContentRef } from 'react-zoom-pan-pinch'
import { FileUp, Layers, MapPin, Maximize2, Minus, Pencil, Plus, Search, Trash2, X } from 'lucide-react'
import { Button, Confirm, Empty, Field, Input, Modal, Select, StatusBadge, cx } from '../../components/ui'
import UnitDrawer from '../../components/UnitDrawer'
import UnitForm, { STATUS_COLOR } from '../../components/UnitForm'
import SheetMap, { type Pin } from '../../components/SheetMap'
import { useMe, useProjects, useStore } from '../../store/useStore'
import { MAX_MAP_FILE, MAX_PAGES, importPlanFile, removeMapImage } from '../../lib/maps'
import { MAP_H, MAP_SRC, MAP_W, grid, useAllUnits } from '../../lib/units'
import { PLOT_CATEGORIES, PLOT_COLORS } from '../../data/seed'
import type { MapSheet, SalesProject, Unit, UnitStatus } from '../../data/types'
import { UNIT_STATUS_LABEL, onBuiltinPlan } from '../../data/types'
import { n0 } from '../../lib/format'

/**
 * The plan of one project: the built-in Faisal Hills master plan, or the maps and floor plans uploaded for any
 * other town or high-rise. The project is chosen at the top of the side panel (?p=<project id>).
 */
export default function MasterPlans() {
  const projects = useProjects()
  const me = useMe()!
  const [params, setParams] = useSearchParams()
  const hasPlan = (p: SalesProject) => !!p.hasMap || !!p.maps?.length
  const wanted = params.get('p') || params.get('unit')?.split(':')[0] || ''
  const project = projects.find(p => p.id === wanted) || projects.find(hasPlan) || projects[0]
  if (!project) return <div className="p-8"><Empty icon={<MapPin size={22} />} title="No towns or high-rises yet" sub="Add a project in Inventory first. Then upload its map or floor plan here." action={['owner', 'admin'].includes(me.role) ? <Link to="/admin/inventory"><Button>Open Inventory</Button></Link> : undefined} /></div>
  const picker = <Select value={project.id} onChange={e => setParams({ p: e.target.value })} className="w-auto max-w-[190px] py-1.5 text-xs font-semibold" aria-label="Project">{projects.map(p => <option key={p.id} value={p.id}>{p.name}{hasPlan(p) ? '' : ' (no plan yet)'}</option>)}</Select>
  return project.hasMap ? <BuiltinPlan key={project.id} project={project} picker={picker} /> : <ProjectPlan key={project.id} project={project} picker={picker} />
}

/** The built-in master plan: thousands of plots read from the developer's drawing, found by number. */
function BuiltinPlan({ project, picker }: { project: SalesProject; picker: React.ReactNode }) {
  const [params, setParams] = useSearchParams()
  const units = useAllUnits()
  const plots = useMemo(() => units.filter(u => u.projectId === project.id && onBuiltinPlan(u)), [units, project.id]) // plots added by hand have no place on the map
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
    <div className="flex h-[calc(100dvh-64px)] flex-col lg:flex-row">
      {/* side panel */}
      <aside className="scroll-thin flex max-h-[45vh] w-full flex-none flex-col overflow-y-auto border-b border-line bg-white lg:max-h-none lg:w-[340px] lg:border-b-0 lg:border-r">
        <div className="border-b border-line p-4">
          <div className="mb-3 flex items-center justify-between"><h1 className="text-lg font-extrabold text-brand-700">Master plans</h1>{picker}</div>
          <div className="flex items-center gap-2 rounded-lg border border-[#DCD8CD] px-3 py-2 focus-within:border-gold-500 focus-within:ring-4 focus-within:ring-gold-500/15">
            <Search size={16} className="text-[#999]" />
            <input value={q} onChange={e => { setQ(e.target.value); setParams({ p: project.id }, { replace: true }) }} placeholder="Plot number, e.g. 44" className="w-full bg-transparent text-sm outline-none" autoFocus={!params.get('unit')} />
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
          <div className="rounded-lg bg-cream p-3 text-xs text-[#6d6550]">Other towns and high-rises: choose the project at the top, or open <Link to="/admin/inventory" className="font-semibold text-gold-700 hover:underline">Inventory</Link>.</div>
        </div>
      </aside>

      {/* map */}
      <div ref={wrap} className="relative min-h-[360px] flex-1 overflow-hidden bg-[#E9E6DE]">
        <TransformWrapper ref={api} initialScale={fit} minScale={fit * 0.9} maxScale={4} limitToBounds={false} centerOnInit wheel={{ step: 0.12 }} doubleClick={{ step: 0.8 }}
          onTransform={(_, s) => setView({ x: s.positionX, y: s.positionY, scale: s.scale })} onInit={ref => { const s = ref.state; setView({ x: s.positionX, y: s.positionY, scale: s.scale }) }} key={Math.round(fit * 1e4)}>
          <TransformComponent wrapperStyle={{ width: '100%', height: '100%' }} contentStyle={{ width: MAP_W, height: MAP_H }}>
            <div style={{ width: MAP_W, height: MAP_H, position: 'relative' }}>
              <img src={MAP_SRC()} alt={`${project.name} master plan`} width={MAP_W} height={MAP_H} draggable={false} style={{ display: 'block', userSelect: 'none' }} />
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
            <div className="mt-3 flex gap-2"><button onClick={() => setDrawer(selected)} className="flex-1 rounded-lg bg-brand-700 py-2 text-xs font-semibold text-white hover:bg-brand-600">Open details</button></div>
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
        <div className="absolute bottom-3 right-3 rounded-md bg-white/90 px-2 py-1 text-[10px] text-[#666]">{project.name} master plan · May 2026</div>
      </div>
      <UnitDrawer unit={drawer} onClose={() => setDrawer(null)} />
    </div>
  )
}

const short = (u: Unit) => u.number.replace(/^(plot|shop|apt)\s+/i, '')

/** Plans uploaded for a project (PDF pages or pictures) with its units pinned on them. */
function ProjectPlan({ project, picker }: { project: SalesProject; picker: React.ReactNode }) {
  const me = useMe()!
  const nav = useNavigate()
  const [params] = useSearchParams()
  const all = useAllUnits()
  const priceList = useStore(s => s.priceList)
  const { addMapSheets, renameMapSheet, removeMapSheet, saveUnit, placeUnit, addPriceRow, toast } = useStore()
  const canEdit = me.role === 'owner' || me.role === 'admin'
  const units = useMemo(() => all.filter(u => u.projectId === project.id), [all, project.id])
  const sheets = project.maps || []
  const linked = params.get('unit') ? units.find(u => u.key === params.get('unit')) : undefined
  const [sheetId, setSheetId] = useState(linked?.mapId || sheets[0]?.id || '')
  const sheet = sheets.find(s => s.id === sheetId) || sheets[0]
  const [q, setQ] = useState('')
  const [selectedKey, setSelectedKey] = useState(linked?.mapId ? linked.key : '')
  const [focus, setFocus] = useState<{ x: number; y: number; at: number } | null>(linked?.mapId && linked.x != null ? { x: linked.x, y: linked.y!, at: 1 } : null)
  const [drawer, setDrawer] = useState<Unit | null>(null)
  /** what the next click on the plan does: place this unit, or start a new one */
  const [placing, setPlacing] = useState<Unit | 'new' | null>(null)
  const [unitForm, setUnitForm] = useState<Unit | null>(null)
  const [busy, setBusy] = useState(''); const [uploadErr, setUploadErr] = useState('')
  const [rename, setRename] = useState<MapSheet | null>(null); const [newName, setNewName] = useState('')
  const [del, setDel] = useState<MapSheet | null>(null)
  const fileIn = useRef<HTMLInputElement>(null)

  const onSheet = units.filter(u => sheet && u.mapId === sheet.id && u.x != null)
  const unplaced = units.filter(u => !u.mapId || u.x == null || !sheets.some(s => s.id === u.mapId))
  const t = q.trim().toLowerCase()
  const match = (u: Unit) => !t || u.number.toLowerCase().includes(t) || u.category.toLowerCase().includes(t) || (u.floor || '').toLowerCase().includes(t)
  const pins: Pin[] = onSheet.filter(match).map(u => ({ key: u.key, x: u.x!, y: u.y!, color: STATUS_COLOR[u.status], label: short(u) }))
  const selected = units.find(u => u.key === selectedKey)
  const sort = (a: Unit, b: Unit) => a.number.localeCompare(b.number, undefined, { numeric: true })

  const show = (u: Unit) => {
    if (u.mapId && u.x != null) { setSheetId(u.mapId); setSelectedKey(u.key); setTimeout(() => setFocus({ x: u.x!, y: u.y!, at: Date.now() }), u.mapId === sheet?.id ? 0 : 350) }
  }
  const upload = async (file?: File) => {
    if (fileIn.current) fileIn.current.value = ''
    if (!file) return
    setUploadErr(''); setBusy('Reading the file…')
    try {
      const name = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim().slice(0, 60) || 'Plan'
      const made = await importPlanFile(file, name, (done, total) => setBusy(total > 1 ? `Reading page ${Math.min(done + 1, total)} of ${total}…` : 'Reading the plan…'))
      addMapSheets(project.id, made, me.id)
      setSheetId(made[0].id)
      toast(made.length === 1 ? 'Plan uploaded. Now pin the units on it.' : `${made.length} pages uploaded. Rename them (e.g. "Ground floor") and pin the units.`)
    } catch (e: any) { setUploadErr(e?.message || 'The file could not be read.') }
    setBusy('')
  }
  const pick = (x: number, y: number) => {
    if (!sheet || !placing) return
    if (placing === 'new') setUnitForm({ key: '', projectId: project.id, number: '', category: '', area: 0, floor: '', corner: false, status: 'available', manual: true, mapId: sheet.id, x, y })
    else { placeUnit(placing.key, { mapId: sheet.id, x, y }); setSelectedKey(placing.key); toast(`${placing.number} pinned on ${sheet.name}`) }
    setPlacing(null)
  }

  const uploadBtn = canEdit && <Button size="sm" variant={sheets.length ? 'outline' : 'gold'} icon={<FileUp size={14} />} disabled={!!busy} onClick={() => fileIn.current?.click()}>{busy || (sheets.length ? 'Upload another plan' : 'Upload map or floor plan')}</Button>

  return (
    <div className="flex h-[calc(100dvh-64px)] flex-col lg:flex-row">
      <input ref={fileIn} type="file" accept="application/pdf,.pdf,image/*" className="hidden" onChange={e => upload(e.target.files?.[0])} />
      <aside className="scroll-thin flex max-h-[45vh] w-full flex-none flex-col overflow-y-auto border-b border-line bg-white lg:max-h-none lg:w-[340px] lg:border-b-0 lg:border-r">
        <div className="border-b border-line p-4">
          <div className="mb-3 flex items-center justify-between"><h1 className="text-lg font-extrabold text-brand-700">Master plans</h1>{picker}</div>
          <p className="text-xs text-[#8b8f88]">{project.kind === 'tower' ? 'High-rise' : 'Town with plots'}{project.location ? ` · ${project.location}` : ''} · {n0(units.length)} units, {n0(units.length - unplaced.length)} pinned</p>
          {sheets.length > 0 && <div className="mt-3 flex items-center gap-2 rounded-lg border border-[#DCD8CD] px-3 py-2 focus-within:border-gold-500 focus-within:ring-4 focus-within:ring-gold-500/15">
            <Search size={16} className="text-[#999]" />
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="Unit number or category" className="w-full bg-transparent text-sm outline-none" />
            {q && <button onClick={() => setQ('')} aria-label="Clear"><X size={15} className="text-[#999]" /></button>}
          </div>}
        </div>
        {sheets.length > 0 && (
          <div className="border-b border-line p-4">
            <p className="label">Plans</p>
            {sheets.map(s => (
              <div key={s.id} className={cx('mb-1.5 flex items-center gap-1 rounded-lg border px-2.5 py-2 text-sm transition', s.id === sheet?.id ? 'border-gold-400 bg-gold-50' : 'border-[#EEE] hover:border-brand-200')}>
                <button onClick={() => setSheetId(s.id)} className="min-w-0 flex-1 truncate text-left font-semibold text-brand-700">{s.name}</button>
                <span className="text-[11px] text-[#8b8f88]">{units.filter(u => u.mapId === s.id).length}</span>
                {canEdit && <><button onClick={() => { setRename(s); setNewName(s.name) }} className="rounded p-1 text-[#888] hover:bg-brand-50" aria-label="Rename plan"><Pencil size={13} /></button><button onClick={() => setDel(s)} className="rounded p-1 text-[#888] hover:bg-[#FDF3F1] hover:text-[#B23B2E]" aria-label="Delete plan"><Trash2 size={13} /></button></>}
              </div>
            ))}
            <div className="mt-2">{uploadBtn}</div>
            {uploadErr && <p className="mt-2 text-xs font-medium text-[#A2271B]">{uploadErr}</p>}
          </div>
        )}
        {sheet && (
          <div className="space-y-4 p-4">
            <div>
              <p className="label">On this plan · {onSheet.length}</p>
              {onSheet.filter(match).sort(sort).slice(0, 80).map(u => (
                <button key={u.key} onClick={() => show(u)} className={cx('mb-1.5 flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition', selectedKey === u.key ? 'border-gold-400 bg-gold-50' : 'border-[#EEE] hover:border-brand-200 hover:bg-[#FAF9F6]')}>
                  <span className="min-w-0"><b className="text-sm text-brand-700">{u.number}</b><span className="block truncate text-[11px] text-[#7b827c]">{u.category}{u.floor ? ` · ${u.floor}` : ''} · {n0(u.area)} sq ft</span></span><StatusBadge status={u.status} />
                </button>
              ))}
              {!onSheet.length && <p className="text-xs text-[#8b8f88]">No unit is pinned on this plan yet.{canEdit ? ' Use "Add unit here", or pin a unit from the list below.' : ''}</p>}
              {onSheet.length > 0 && !onSheet.some(match) && <p className="text-xs text-[#8b8f88]">No unit on this plan matches.</p>}
            </div>
            {unplaced.filter(match).length > 0 && (
              <div>
                <p className="label">Not pinned yet · {unplaced.length}</p>
                {unplaced.filter(match).sort(sort).slice(0, 60).map(u => (
                  <div key={u.key} className={cx('mb-1.5 flex items-center justify-between gap-2 rounded-lg border px-3 py-2', placing !== 'new' && placing?.key === u.key ? 'border-gold-400 bg-gold-50' : 'border-[#EEE]')}>
                    <button onClick={() => setDrawer(u)} className="min-w-0 text-left"><b className="text-sm text-brand-700">{u.number}</b><span className="block truncate text-[11px] text-[#7b827c]">{u.category}{u.floor ? ` · ${u.floor}` : ''}</span></button>
                    {canEdit && <Button size="sm" variant="outline" icon={<MapPin size={13} />} onClick={() => setPlacing(u)}>Pin</Button>}
                  </div>
                ))}
                {unplaced.filter(match).length > 60 && <p className="text-xs text-[#999]">Showing 60. Search to find a unit.</p>}
              </div>
            )}
            <div className="rounded-lg bg-cream p-3 text-xs text-[#6d6550]">The spot where a unit is pinned is the picture printed on its payment plan.</div>
          </div>
        )}
      </aside>

      <div className="relative min-h-[360px] flex-1 overflow-hidden bg-[#E9E6DE]">
        {!sheet ? (
          <div className="flex h-full items-center justify-center">
            <div>
              <Empty icon={<FileUp size={22} />} title={`No plan uploaded for ${project.name} yet`} sub={canEdit ? `Upload the map or floor plans as a PDF (up to ${MAX_PAGES} pages, every page becomes one plan) or as a picture, up to ${MAX_MAP_FILE / 1e6} MB. Then click each unit's spot on it.` : 'The owner or admin can upload the map or floor plans here.'} action={uploadBtn || undefined} />
              {uploadErr && <p className="-mt-8 px-6 text-center text-sm font-medium text-[#A2271B]">{uploadErr}</p>}
            </div>
          </div>
        ) : (
          <>
            <SheetMap key={sheet.id} sheet={sheet} pins={pins} selectedKey={selectedKey} onPin={placing ? undefined : k => setSelectedKey(k)} onPick={placing ? pick : undefined} focus={focus} className="h-full w-full" />
            {placing ? (
              <div className="absolute left-1/2 top-3 z-10 flex -translate-x-1/2 items-center gap-3 rounded-full bg-brand-800/90 py-1.5 pl-4 pr-1.5 text-xs font-semibold text-white">
                {placing === 'new' ? 'Click the spot of the new unit on the plan' : `Click where ${placing.number} is on the plan`}
                <button onClick={() => setPlacing(null)} className="rounded-full bg-white/15 px-3 py-1 hover:bg-white/25">Cancel</button>
              </div>
            ) : canEdit && <div className="absolute left-3 top-3 z-10"><Button variant="gold" size="sm" icon={<Plus size={14} />} onClick={() => setPlacing('new')}>Add unit here</Button></div>}
            {selected && selected.mapId === sheet.id && !placing && (
              <div className="animate-pop absolute bottom-4 left-1/2 z-10 w-[300px] -translate-x-1/2 rounded-xl bg-white p-4 shadow-pop sm:bottom-auto sm:left-auto sm:right-16 sm:top-4 sm:translate-x-0">
                <div className="flex items-center justify-between"><b className="text-lg font-extrabold text-brand-700">{selected.number}</b><div className="flex items-center gap-2"><StatusBadge status={selected.status} /><button onClick={() => setSelectedKey('')} aria-label="Close"><X size={15} className="text-[#999]" /></button></div></div>
                <p className="mt-0.5 text-xs text-[#777]">{selected.category}{selected.floor ? ` · ${selected.floor}` : ''} · {n0(selected.area)} sq ft</p>
                <div className="mt-3 flex gap-2">
                  <button onClick={() => setDrawer(selected)} className="flex-1 rounded-lg bg-brand-700 py-2 text-xs font-semibold text-white hover:bg-brand-600">Open details</button>
                  {project.kind === 'tower' && <button onClick={() => nav(`/admin/payment-plans/new?unit=${encodeURIComponent(selected.key)}`)} className="flex-1 rounded-lg bg-gold-500 py-2 text-xs font-semibold text-white hover:bg-gold-600">Payment plan</button>}
                </div>
                {canEdit && <div className="mt-2 flex gap-3 text-[11px] font-semibold"><button onClick={() => setPlacing(selected)} className="text-gold-700 hover:underline">Move the pin</button><button onClick={() => { placeUnit(selected.key, null); setSelectedKey('') }} className="text-[#8b8f88] hover:underline">Take off the plan</button></div>}
              </div>
            )}
            <div className="absolute bottom-3 left-3 flex flex-wrap gap-x-3 gap-y-1 rounded-lg bg-white/95 px-3 py-2 text-[11px] shadow-card">{(Object.keys(STATUS_COLOR) as UnitStatus[]).map(s => <span key={s} className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full" style={{ background: STATUS_COLOR[s] }} />{UNIT_STATUS_LABEL[s]}</span>)}</div>
          </>
        )}
        {busy && <div className="absolute inset-0 z-20 flex items-center justify-center bg-white/70 text-sm font-semibold text-brand-700"><span className="mr-2 h-5 w-5 animate-spin rounded-full border-2 border-brand-100 border-t-brand-600" />{busy}</div>}
      </div>

      <UnitDrawer unit={drawer} onClose={() => setDrawer(null)} />
      <UnitForm unit={unitForm} onClose={() => setUnitForm(null)} units={all} isOwner={me.role === 'owner'}
        onSave={(u, rate) => {
          if (rate && !priceList.some(p => p.projectId === u.projectId && p.category === u.category)) addPriceRow({ projectId: u.projectId, category: u.category, rate, discount: 0, downPct: 25, months: project.kind === 'plots' ? 36 : 42, possessionPct: 0 }, me.id)
          saveUnit(u, me.id); setSelectedKey(u.key); toast(`${u.number} added to the inventory`); setUnitForm(null)
        }} />
      <Modal open={!!rename} onClose={() => setRename(null)} title="Rename this plan" width={420} footer={<><Button variant="outline" onClick={() => setRename(null)}>Cancel</Button><Button disabled={!newName.trim()} onClick={() => { renameMapSheet(project.id, rename!.id, newName.trim()); setRename(null) }}>Save</Button></>}>
        <Field label="Name" hint="For example: Ground floor, 2nd floor, Block A."><Input value={newName} onChange={e => setNewName(e.target.value)} autoFocus /></Field>
      </Modal>
      <Confirm open={!!del} onClose={() => setDel(null)} danger title="Delete this plan?" confirmLabel="Delete plan" body={del && <>Delete <b>{del.name}</b>? The {units.filter(u => u.mapId === del.id).length} units pinned on it stay in the inventory but lose their place on the plan.</>} onConfirm={() => { const id = del!.id; removeMapSheet(project.id, id, me.id); void removeMapImage(id); toast('Plan deleted') }} />
    </div>
  )
}
