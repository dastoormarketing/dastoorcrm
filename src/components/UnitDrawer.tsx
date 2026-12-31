import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Clock, Copy, Download, FileText, Lock, MapPin, Share2 } from 'lucide-react'
import { Badge, Button, Drawer, Field, Modal, Select, StatusBadge } from './ui'
import { useMe, useProjects, useStore, useUserName } from '../store/useStore'
import type { Unit, UnitStatus } from '../data/types'
import { UNIT_STATUS_LABEL, onBuiltinPlan } from '../data/types'
import { plotSnapshot } from '../lib/snapshot'
import { ago, dayLabel, n0, pkr } from '../lib/format'
import { grid, useAllUnits } from '../lib/units'
import { openDoc } from '../lib/docs'
import { saveFile } from '../lib/saveFile'

export function priceFor(priceList: ReturnType<typeof useStore.getState>['priceList'], u: Unit) {
  return priceList.find(p => p.projectId === u.projectId && p.category === u.category)
}

export default function UnitDrawer({ unit: given, onClose }: { unit: Unit | null; onClose: () => void }) {
  const me = useMe()!
  const all = useAllUnits()
  const unit = given ? all.find(u => u.key === given.key) || given : null
  const nav = useNavigate()
  const salesProjects = useProjects()
  const { priceList, unitOverrides, leads, docs, activities, setUnitStatus, toast } = useStore()
  const name = useUserName()
  const [snap, setSnap] = useState<string>('')
  const [holdOpen, setHoldOpen] = useState(false); const [holdLead, setHoldLead] = useState('')
  const [statusOpen, setStatusOpen] = useState(false); const [newStatus, setNewStatus] = useState<UnitStatus>('available')
  useEffect(() => { setSnap(''); if (unit?.x != null) plotSnapshot(unit.x, unit.y!, unit.number, 760, 470, unit.mapId).then(setSnap, () => setSnap('')) }, [unit?.key, unit?.x, unit?.y, unit?.mapId])
  const project = salesProjects.find(p => p.id === unit?.projectId)
  const sheet = project?.maps?.find(m => m.id === unit?.mapId)
  // a unit pinned on a sheet that has since been removed has no picture any more
  const onPlan = !!unit && unit.x != null && (onBuiltinPlan(unit) ? !!project?.hasMap : !!sheet)
  const price = unit ? priceFor(priceList, unit) : undefined
  const ov = unit ? unitOverrides[unit.key] : undefined
  const label = unit ? `${unit.number} · ${project?.name}` : ''
  const history = useMemo(() => activities.filter(a => a.target === label || (unit && a.text.includes(unit.number) && a.text.includes(project?.name || '¤'))).slice(0, 6), [activities, label])
  const myLeads = leads.filter(l => (me.role === 'agent' ? l.assignedTo === me.id : true) && !['booked', 'lost'].includes(l.stage))
  if (!unit) return null
  const canStatus = me.role === 'owner' || me.role === 'manager' || me.role === 'admin'
  // payment plans are made for high-rise units only; plots in a town do not get one
  const canSell = ['owner', 'manager', 'agent'].includes(me.role)
  const canPlan = canSell && project?.kind === 'tower'
  const unitDocs = docs.filter(d => d.projectId === unit.projectId && (!d.unitKey || d.unitKey === unit.key)).slice(0, 6)
  const share = async () => {
    const text = `${label}\n${unit.category}${unit.area ? ` · ${n0(unit.area)} sq ft` : ''}\nStatus: ${UNIT_STATUS_LABEL[unit.status]}${price ? `\nRate: PKR ${n0(price.rate - price.discount)}/sq ft · approx. PKR ${n0(unit.area * (price.rate - price.discount))}` : ''}\nDastoor Marketing & Builders`
    try { await navigator.clipboard.writeText(text); toast('Plot details copied. Paste them into WhatsApp.') } catch { toast('Could not copy on this browser', 'warn') }
  }
  const downloadSnap = async () => { if (!snap) return; await saveFile(`${unit.number.replace(/\s/g, '-')}-location.jpg`, await (await fetch(snap)).blob()) }
  return (
    <Drawer open={!!unit} onClose={onClose} width={460} title={<div className="flex items-center gap-2">{unit.number}<StatusBadge status={unit.status} /></div>}>
      {onPlan ? (
        <div className="relative bg-[#eee]">{snap ? <img src={snap} alt={`${unit.number} on the master plan`} className="h-56 w-full object-cover" /> : <div className="h-56 animate-pulse bg-[#E8E4DA]" />}
          <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-md bg-white/95 px-2 py-1 text-[11px] font-bold text-brand-700"><MapPin size={12} /> {sheet ? `${sheet.name} · used on payment plans` : 'From the master plan'}</span>
          {snap && <button onClick={downloadSnap} className="absolute right-3 top-3 rounded-md bg-white/95 p-1.5 text-brand-700 hover:bg-white" aria-label="Download picture"><Download size={14} /></button>}
        </div>
      ) : (
        <div className="flex h-36 items-center justify-center bg-gradient-to-br from-brand-700 to-brand-500 text-white"><div className="text-center"><p className="text-xs font-semibold text-gold-200">{project?.name}</p><p className="text-3xl font-extrabold">{unit.number}</p><p className="text-sm text-[#cfdcd2]">{unit.floor} floor{unit.corner ? ' · corner' : ''}</p></div></div>
      )}
      <div className="space-y-5 p-5">
        <div className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
          {[['Project', project?.name], ['Category', unit.category], ['Area', unit.area ? `${n0(unit.area)} sq ft` : '—'], [onBuiltinPlan(unit) ? 'Map grid' : project?.kind === 'plots' ? 'Block' : 'Floor', onBuiltinPlan(unit) ? grid(unit.x!, unit.y!) : unit.floor || '—'], ['Corner', unit.corner ? 'Yes' : 'No'], ['Rate (price list)', price ? `PKR ${n0(price.rate)}/sq ft${price.discount ? ` − ${n0(price.discount)}` : ''}` : '—'], ['Estimated price', price && unit.area ? pkr(unit.area * (price.rate - price.discount)) : '—'], ['Status', UNIT_STATUS_LABEL[unit.status]]].map(([k, v]) => <div key={k}><p className="text-[11px] text-[#8b8f88]">{k}</p><p className="font-semibold">{v}</p></div>)}
        </div>
        {ov?.status === 'hold' && ov.until && <div className="flex items-center gap-2 rounded-lg bg-[#FCEFD9] px-3 py-2 text-xs text-[#7a4a05]"><Lock size={13} /> Held by {name(ov.heldBy)}{ov.leadId ? ` for ${leads.find(l => l.id === ov.leadId)?.name}` : ''} until {dayLabel(ov.until)}</div>}
        <div className="flex flex-wrap gap-2">
          {canPlan && <Button variant="gold" icon={<FileText size={15} />} onClick={() => nav(`/admin/payment-plans/new?unit=${encodeURIComponent(unit.key)}`)} disabled={unit.status === 'sold'}>Create payment plan</Button>}
          {canSell && <Button variant="outline" icon={<Clock size={15} />} onClick={() => setHoldOpen(true)} disabled={unit.status !== 'available'}>Hold 24h</Button>}
          {canStatus && <Button variant="outline" onClick={() => { setNewStatus(unit.status); setStatusOpen(true) }}>Change status</Button>}
          {onPlan && <Button variant="outline" icon={<MapPin size={15} />} onClick={() => nav(`/admin/master-plans?p=${encodeURIComponent(unit.projectId)}&unit=${encodeURIComponent(unit.key)}`)}>Show on plan</Button>}
          <Button variant="ghost" icon={<Share2 size={15} />} onClick={share}>Share</Button>
        </div>
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-wider text-[#9a9f98]">Documents</p>
          <div className="divide-y divide-[#F0EDE6] rounded-lg border border-line">{unitDocs.map(d => <div key={d.id} className="flex items-center gap-3 px-3 py-2.5 text-sm"><span className="flex h-8 w-7 items-center justify-center rounded bg-[#F7E9E6] text-[9px] font-bold text-[#B23B2E]">PDF</span><div className="min-w-0 flex-1"><p className="truncate font-semibold">{d.name}</p><p className="text-[11px] text-[#999]">{d.category} · {ago(d.at)}</p></div><button onClick={() => openDoc(d)} className="text-[#888] hover:text-brand-700" aria-label="Download"><Download size={15} /></button></div>)}{!unitDocs.length && <p className="px-3 py-4 text-sm text-[#999]">No documents yet.</p>}</div>
        </div>
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-wider text-[#9a9f98]">History</p>
          {history.length ? <div className="space-y-2.5">{history.map(a => <div key={a.id} className="flex gap-2.5 text-[13px]"><span className="mt-1.5 h-2 w-2 flex-none rounded-full bg-gold-500" /><div>{a.text}<p className="text-[11px] text-[#999]">{name(a.userId)} · {ago(a.at)}</p></div></div>)}</div> : <p className="text-sm text-[#999]">No changes recorded yet.</p>}
        </div>
      </div>
      <Modal open={holdOpen} onClose={() => setHoldOpen(false)} title={`Hold ${unit.number} for 24 hours`} width={440} footer={<><Button variant="outline" onClick={() => setHoldOpen(false)}>Cancel</Button><Button onClick={() => { setUnitStatus(unit.key, 'hold', me.id, label, holdLead || undefined); setHoldOpen(false); toast(`${unit.number} is held for 24 hours`) }}>Hold plot</Button></>}>
        <Field label="For which client?" hint="The hold is released automatically after 24 hours if there is no booking."><Select value={holdLead} onChange={e => setHoldLead(e.target.value)}><option value="">No client yet</option>{myLeads.map(l => <option key={l.id} value={l.id}>{l.name} · {l.interest}</option>)}</Select></Field>
      </Modal>
      <Modal open={statusOpen} onClose={() => setStatusOpen(false)} title={`Change status · ${unit.number}`} width={420} footer={<><Button variant="outline" onClick={() => setStatusOpen(false)}>Cancel</Button><Button onClick={() => { setUnitStatus(unit.key, newStatus, me.id, label); setStatusOpen(false); toast(`${unit.number} marked ${UNIT_STATUS_LABEL[newStatus].toLowerCase()}`) }}>Save</Button></>}>
        <div className="grid grid-cols-2 gap-2">{(Object.keys(UNIT_STATUS_LABEL) as UnitStatus[]).map(s => <button key={s} onClick={() => setNewStatus(s)} className={`rounded-lg border px-3 py-3 text-left text-sm font-semibold ${newStatus === s ? 'border-brand-700 bg-brand-50' : 'border-line hover:bg-[#FAF9F6]'}`}><StatusBadge status={s} /></button>)}</div>
        <p className="mt-3 text-xs text-[#8b8f88]"><Copy size={11} className="mr-1 inline" />Every status change is recorded in the activity log.</p>
      </Modal>
    </Drawer>
  )
}
