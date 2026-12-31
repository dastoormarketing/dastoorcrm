import { useEffect, useState } from 'react'
import { MapPin, X } from 'lucide-react'
import { Button, Field, Input, Modal, Select, Tabs } from './ui'
import SheetMap, { type Pin } from './SheetMap'
import { useProjects, useStore } from '../store/useStore'
import type { MapSheet, Unit, UnitStatus } from '../data/types'
import { UNIT_STATUS_LABEL, onBuiltinPlan } from '../data/types'
import { uid } from '../lib/format'

export const STATUS_COLOR: Record<UnitStatus, string> = { available: '#2E9A57', hold: '#E39A1F', booked: '#2F6FB0', sold: '#8A918B' }

/**
 * Add or edit a unit by hand: any project, any category (a new category gets its rate here, owner only).
 * If the project has an uploaded plan, the unit can be pinned on it: that spot is the picture payment plans print.
 */
export default function UnitForm({ unit, onClose, onSave, units, isOwner }: {
  unit: Unit | null; onClose: () => void; onSave: (u: Unit, rate?: number) => void; units: Unit[]; isOwner: boolean
}) {
  const projects = useProjects()
  const priceList = useStore(s => s.priceList)
  const [f, setF] = useState<Unit | null>(unit)
  const [num, setNum] = useState(''); const [area, setArea] = useState(''); const [newCat, setNewCat] = useState(''); const [rate, setRate] = useState(''); const [err, setErr] = useState('')
  const [pick, setPick] = useState(false)
  useEffect(() => { setF(unit); setErr(''); setRate(''); setNewCat(''); setPick(false); setNum(unit?.number.replace(/^(plot|shop|apt)\s+/i, '') || ''); setArea(unit?.area ? String(unit.area) : '') }, [unit])
  if (!f) return null
  const project = projects.find(p => p.id === f.projectId)
  const plots = project?.kind === 'plots'
  const sheets = project?.maps || []
  const sheet = sheets.find(s => s.id === f.mapId)
  const projectCats = [...new Set([...priceList.filter(p => p.projectId === f.projectId).map(p => p.category), ...units.filter(u => u.projectId === f.projectId).map(u => u.category)])]
  const category = f.category === '__new' ? newCat.trim() : f.category
  const hasPrice = priceList.some(p => p.projectId === f.projectId && p.category === category)
  const prefix = plots ? 'Plot' : /shop/i.test(category) ? 'Shop' : /apart|bed|flat|studio|pent/i.test(category) ? 'Apt' : ''
  const label = /^[a-z]/i.test(num.trim()) || !prefix ? num.trim() : `${prefix} ${num.trim()}`
  const save = () => {
    if (!project) return setErr('Choose the project.')
    if (!num.trim()) return setErr(plots ? 'Enter the plot number.' : 'Enter the unit number.')
    if (!category) return setErr('Choose or type the category.')
    if (!(+area > 0)) return setErr('Enter the area in square feet.')
    const clash = units.find(u => u.key !== f.key && !onBuiltinPlan(u) && u.projectId === f.projectId && u.number.toLowerCase() === label.toLowerCase() && (u.floor || '').toLowerCase() === (f.floor || '').trim().toLowerCase())
    if (clash) return setErr(`${clash.number}${clash.floor ? ` (${plots ? 'block' : 'floor'} ${clash.floor})` : ''} already exists in this project.`)
    onSave({ ...f, key: f.key || `${f.projectId}:m:${uid('').slice(1)}`, number: label, category, area: Math.round(+area), floor: (f.floor || '').trim() || undefined, manual: f.key ? f.manual : true }, !hasPrice && +rate > 0 ? +rate : undefined)
  }
  return (
    <>
      <Modal open={!!unit} onClose={pick ? () => setPick(false) : onClose} title={f.key ? `Edit ${f.number}` : 'Add a unit to the inventory'} width={520} footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={save}>{f.key ? 'Save changes' : 'Add unit'}</Button></>}>
        <div className="space-y-3">
          <Field label="Town or high-rise"><Select value={f.projectId} disabled={!!f.key} onChange={e => setF({ ...f, projectId: e.target.value, category: '', mapId: undefined, x: undefined, y: undefined })}>{!project && <option value="">Choose…</option>}{projects.map(p => <option key={p.id} value={p.id}>{p.name} · {p.kind === 'tower' ? 'high-rise' : 'plots'}</option>)}</Select></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={plots ? 'Plot number' : 'Unit number'} hint={label && num.trim() ? `Shown as "${label}"` : undefined}><Input value={num} onChange={e => setNum(e.target.value)} placeholder={plots ? 'e.g. 2126' : 'e.g. 237 or G-05'} autoFocus /></Field>
            <Field label={plots ? 'Block (optional)' : 'Floor (optional)'}><Input value={f.floor || ''} onChange={e => setF({ ...f, floor: e.target.value })} placeholder={plots ? 'e.g. A' : 'e.g. Ground, 2nd'} /></Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Category"><Select value={f.category} onChange={e => setF({ ...f, category: e.target.value })}><option value="">Choose…</option>{projectCats.map(c => <option key={c} value={c}>{c}</option>)}<option value="__new">New category…</option></Select></Field>
            <Field label="Area (sq ft)"><Input value={area} onChange={e => setArea(e.target.value.replace(/[^\d.]/g, ''))} inputMode="decimal" placeholder={plots ? 'e.g. 1125 for 5 marla' : 'e.g. 300'} /></Field>
          </div>
          {f.category === '__new' && <Field label="New category name"><Input value={newCat} onChange={e => setNewCat(e.target.value)} placeholder={plots ? "e.g. 25' x 45'" : 'e.g. Studio apartment'} /></Field>}
          {category && !hasPrice && (isOwner
            ? <Field label={`Rate for ${category} (PKR / sq ft)`} hint={plots ? 'Not in the price list yet. You can change it later in Settings → Price list.' : 'Not in the price list yet. Payment plans need a rate; you can change it later in Settings → Price list.'}><Input value={rate} onChange={e => setRate(e.target.value.replace(/\D/g, ''))} inputMode="numeric" placeholder="e.g. 5000" /></Field>
            : <p className="rounded-lg bg-gold-50 px-3 py-2 text-xs text-gold-700">"{category}" has no rate in the price list yet. Ask the owner to add it in Settings → Price list.</p>)}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Status"><Select value={f.status} onChange={e => setF({ ...f, status: e.target.value as UnitStatus })}>{(Object.keys(UNIT_STATUS_LABEL) as UnitStatus[]).map(s => <option key={s} value={s}>{UNIT_STATUS_LABEL[s]}</option>)}</Select></Field>
            <label className="mt-6 flex items-center gap-2 text-sm"><input type="checkbox" checked={!!f.corner} onChange={e => setF({ ...f, corner: e.target.checked })} className="accent-[#1E3A24]" /> Corner unit (adds corner charges on plans)</label>
          </div>
          {project && !project.hasMap && (
            <div className="rounded-lg border border-line p-3">
              <p className="label">Where it is on the plan</p>
              {sheets.length === 0 ? <p className="text-xs text-[#8b8f88]">No map or floor plan has been uploaded for {project.name} yet. Upload one in Master plans, then you can click the exact spot of each unit.</p>
                : <div className="flex flex-wrap items-center gap-2">
                  <span className="flex min-w-0 flex-1 items-center gap-1.5 text-sm">{sheet && f.x != null ? <><MapPin size={15} className="flex-none text-gold-600" /><span className="truncate">Pinned on <b>{sheet.name}</b></span></> : <span className="text-[#8b8f88]">Not pinned yet</span>}</span>
                  <Button type="button" size="sm" variant={sheet ? 'outline' : 'gold'} icon={<MapPin size={13} />} onClick={() => setPick(true)}>{sheet ? 'Move' : 'Click it on the plan'}</Button>
                  {sheet && <button type="button" onClick={() => setF({ ...f, mapId: undefined, x: undefined, y: undefined })} className="rounded-lg p-1.5 text-[#999] hover:bg-[#FDF3F1] hover:text-[#B23B2E]" aria-label="Remove from the plan"><X size={15} /></button>}
                </div>}
              {sheets.length > 0 && <p className="mt-1.5 text-[11px] text-[#8b8f88]">The picture of this spot is printed on the unit's payment plan.</p>}
            </div>
          )}
          {err && <p className="text-sm font-medium text-[#A2271B]">{err}</p>}
        </div>
      </Modal>
      <MapPicker open={pick} onClose={() => setPick(false)} sheets={sheets} value={f.mapId && f.x != null ? { mapId: f.mapId, x: f.x, y: f.y! } : null} title={`Where is ${label || 'this unit'}?`}
        others={units.filter(u => u.projectId === f.projectId && u.key !== f.key && u.mapId && u.x != null)} onPick={v => { setF({ ...f, ...v }); setPick(false) }} />
    </>
  )
}

/** A large view of the project's plans: click a spot, then confirm it. */
export function MapPicker({ open, onClose, sheets, value, others, onPick, title }: {
  open: boolean; onClose: () => void; sheets: MapSheet[]; value: { mapId: string; x: number; y: number } | null
  others: Unit[]; onPick: (v: { mapId: string; x: number; y: number }) => void; title: string
}) {
  const [sheetId, setSheetId] = useState(''); const [spot, setSpot] = useState<{ x: number; y: number } | null>(null)
  useEffect(() => { if (open) { setSheetId(value?.mapId && sheets.some(s => s.id === value.mapId) ? value.mapId : sheets[0]?.id || ''); setSpot(value ? { x: value.x, y: value.y } : null) } }, [open]) // eslint-disable-line
  const sheet = sheets.find(s => s.id === sheetId)
  const pins: Pin[] = others.filter(u => u.mapId === sheetId).map(u => ({ key: u.key, x: u.x!, y: u.y!, color: '#8A918B', label: u.number.replace(/^(plot|shop|apt)\s+/i, '') }))
  return (
    <Modal open={open} onClose={onClose} title={title} width={980} footer={<><span className="mr-auto self-center text-xs text-[#8b8f88]">{spot ? 'Click again to move the pin. Scroll to zoom, drag to move the plan.' : 'Click the unit on the plan. Scroll to zoom, drag to move the plan.'}</span><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!spot || !sheet} onClick={() => sheet && spot && onPick({ mapId: sheet.id, x: spot.x, y: spot.y })}>Use this spot</Button></>}>
      {sheets.length > 1 && <div className="mb-3"><Tabs value={sheetId} onChange={v => { setSheetId(v); setSpot(null) }} tabs={sheets.map(s => ({ id: s.id, label: s.name }))} /></div>}
      {sheet ? <SheetMap sheet={sheet} pins={pins} mark={spot} onPick={(x, y) => setSpot({ x, y })} className="h-[58vh] rounded-lg border border-line" /> : <p className="py-10 text-center text-sm text-[#8b8f88]">No plan uploaded for this project yet.</p>}
    </Modal>
  )
}
