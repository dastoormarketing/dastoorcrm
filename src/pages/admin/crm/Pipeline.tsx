import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Clock, GripVertical } from 'lucide-react'
import { Avatar, Badge, Button, Field, Input, Modal, PageHeader, Select, SourceChip, Stat, cx } from '../../../components/ui'
import { useMe, useStore } from '../../../store/useStore'
import { agentStats } from '../../../lib/metrics'
import { dayLabel, pkrShort } from '../../../lib/format'
import { LOST_REASONS, STAGE_LABEL, type Lead, type Stage } from '../../../data/types'
import { useAllUnits } from '../../../lib/units'

const COLS: Stage[] = ['new', 'contacted', 'interested', 'visit', 'negotiation', 'booked']

export default function Pipeline() {
  const me = useMe()!
  const nav = useNavigate()
  const { leads, users, activities, tasks, setStage, setUnitStatus, toast } = useStore()
  const units = useAllUnits()
  const isAgent = me.role === 'agent'
  const [agent, setAgent] = useState(isAgent ? me.id : '')
  const [drag, setDrag] = useState<string | null>(null); const [over, setOver] = useState<Stage | null>(null)
  const [lostFor, setLostFor] = useState<Lead | null>(null); const [reason, setReason] = useState(LOST_REASONS[0])
  const [bookFor, setBookFor] = useState<Lead | null>(null); const [value, setValue] = useState(''); const [unitKey, setUnitKey] = useState('')
  const list = useMemo(() => leads.filter(l => l.assignedTo && (!agent || l.assignedTo === agent)), [leads, agent])
  const subject = users.find(u => u.id === agent)
  const s = subject ? agentStats(subject, leads, activities, tasks) : null
  const move = (l: Lead, st: Stage) => {
    if (l.stage === st) return
    if (st === 'lost') { setLostFor(l); setReason(LOST_REASONS[0]); return }
    if (st === 'booked') { setBookFor(l); setValue(''); setUnitKey(l.unitKey || ''); return }
    setStage(l.id, st, me.id); toast(`${l.name} moved to ${STAGE_LABEL[st]}`)
  }
  const drop = (st: Stage) => { const l = leads.find(x => x.id === drag); setOver(null); setDrag(null); if (l) move(l, st) }
  // opened from a lead page with ?book=<lead id>: go straight to the booking form
  const [params, setParams] = useSearchParams()
  useEffect(() => { const id = params.get('book'); if (!id) return; const l = leads.find(x => x.id === id); if (l) move(l, 'booked'); setParams({}, { replace: true }) }, [params]) // eslint-disable-line
  const projUnits = bookFor ? units.filter(u => u.projectId === bookFor.projectId && u.status !== 'sold' && u.status !== 'booked').slice(0, 400) : []
  return (
    <div className="flex h-[calc(100dvh-64px)] flex-col p-5 lg:p-8">
      <PageHeader title={isAgent ? 'My pipeline' : 'Pipeline'} sub="Drag a card to move a client to the next stage" actions={!isAgent && <Select value={agent} onChange={e => setAgent(e.target.value)} className="w-auto"><option value="">Whole team</option>{users.filter(u => u.role === 'agent').map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</Select>} />
      {s && <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4"><Stat label="Follow-ups overdue" value={s.overdue} tone={s.overdue ? 'down' : 'up'} sub={s.overdue ? 'Call these first' : 'All on time'} /><Stat label="Avg first response" value={`${s.avgResponse} min`} sub="Target 15 min" tone={s.avgResponse <= 15 ? 'up' : 'down'} /><Stat label="Site visits" value={s.visits} sub="Reached the visit stage" /><Stat label="Booked" value={s.booked} sub={pkrShort(s.bookedValue)} tone="up" /></div>}
      <div className="scroll-thin -mx-1 flex flex-1 gap-3 overflow-x-auto px-1 pb-2">
        {[...COLS, 'lost' as Stage].map(st => {
          const cards = list.filter(l => l.stage === st)
          return (
            <div key={st} onDragOver={e => { e.preventDefault(); setOver(st) }} onDragLeave={() => setOver(o => o === st ? null : o)} onDrop={() => drop(st)}
              className={cx('flex w-[250px] flex-none flex-col rounded-xl p-2.5 transition', st === 'lost' ? 'bg-[#F7EDEB]' : 'bg-[#EFEDE6]', over === st && 'ring-2 ring-gold-400')}>
              <div className="mb-2 flex items-center justify-between px-1"><b className={cx('text-[13px]', st === 'lost' ? 'text-[#A2271B]' : 'text-brand-700')}>{STAGE_LABEL[st]}</b><span className="text-xs text-[#999]">{cards.length}</span></div>
              <div className="scroll-thin flex-1 space-y-2 overflow-y-auto">
                {cards.slice(0, 40).map(l => {
                  const late = l.nextFollowUp && new Date(l.nextFollowUp.at) < new Date()
                  const owner = users.find(u => u.id === l.assignedTo)
                  return (
                    <div key={l.id} draggable onDragStart={() => setDrag(l.id)} onDragEnd={() => { setDrag(null); setOver(null) }} onClick={() => nav(`/admin/lead/${l.id}`)}
                      className={cx('group cursor-pointer rounded-lg border border-line bg-white p-3 shadow-sm transition hover:border-gold-300 hover:shadow-card', drag === l.id && 'opacity-40')}>
                      <div className="flex items-start justify-between gap-2"><b className="text-[13px]">{l.name}</b><GripVertical size={14} className="flex-none text-[#ccc] group-hover:text-[#999]" /></div>
                      <p className="mb-2 mt-0.5 text-[11px] text-[#777]">{l.interest}</p>
                      <div className="flex flex-wrap items-center gap-1.5"><SourceChip source={l.source} />{l.hot && <Badge tone="gold">Hot</Badge>}{!agent && owner && <span className="ml-auto"><Avatar user={owner} size={20} /></span>}</div>
                      {st === 'lost' ? <p className="mt-2 border-t border-dashed border-[#e4e0d6] pt-2 text-[11px] text-[#A2271B]">{l.lostReason}</p>
                        : st === 'booked' ? <p className="mt-2 border-t border-dashed border-[#e4e0d6] pt-2 text-[11px] font-semibold text-[#1F8A4C]">{l.bookedValue ? `Booked · ${pkrShort(l.bookedValue)}` : 'Booked'}</p>
                        : l.nextFollowUp && <p className={cx('mt-2 flex items-center gap-1 border-t border-dashed border-[#e4e0d6] pt-2 text-[11px]', late ? 'font-semibold text-[#B23B2E]' : 'text-[#777]')}><Clock size={11} />{late ? 'Overdue · ' : ''}{dayLabel(l.nextFollowUp.at)}</p>}
                      <select value={l.stage} onClick={e => e.stopPropagation()} onChange={e => move(l, e.target.value as Stage)} className="mt-2 w-full rounded-md border border-[#E4E0D6] bg-[#FAF9F6] px-1.5 py-1 text-[11px] text-[#555] outline-none md:hidden" aria-label="Move to stage">{[...COLS, 'lost' as Stage].map(x => <option key={x} value={x}>{STAGE_LABEL[x]}</option>)}</select>
                    </div>
                  )
                })}
                {cards.length > 40 && <p className="py-1 text-center text-[11px] text-[#999]">+ {cards.length - 40} more · <Link to={isAgent ? '/admin/my-leads' : '/admin/leads?view=all'} className="underline">see list</Link></p>}
                {cards.length === 0 && <p className="rounded-lg border border-dashed border-[#d9d5ca] py-6 text-center text-[11px] text-[#aaa]">Drop here</p>}
              </div>
            </div>
          )
        })}
      </div>
      <Modal open={!!lostFor} onClose={() => setLostFor(null)} title={`Why was ${lostFor?.name} lost?`} width={440} footer={<><Button variant="outline" onClick={() => setLostFor(null)}>Cancel</Button><Button variant="danger" onClick={() => { setStage(lostFor!.id, 'lost', me.id, { lostReason: reason }); toast(`${lostFor!.name} marked as lost`); setLostFor(null) }}>Mark as lost</Button></>}>
        <div className="grid grid-cols-2 gap-2">{LOST_REASONS.map(r => <button key={r} onClick={() => setReason(r)} className={cx('rounded-lg border px-3 py-2.5 text-left text-sm', reason === r ? 'border-[#B23B2E] bg-[#FDF3F1] font-semibold text-[#A2271B]' : 'border-line hover:bg-[#FAF9F6]')}>{r}</button>)}</div>
        <p className="mt-3 text-xs text-[#888]">The reason shows up in the owner's report on why leads are lost.</p>
      </Modal>
      <Modal open={!!bookFor} onClose={() => setBookFor(null)} title={`Book ${bookFor?.name}`} width={460} footer={<><Button variant="outline" onClick={() => setBookFor(null)}>Cancel</Button><Button onClick={() => { const v = +value.replace(/\D/g, ''); if (!unitKey) return toast('Choose the unit that was booked', 'warn'); const u = units.find(x => x.key === unitKey)!; setStage(bookFor!.id, 'booked', me.id, { bookedValue: v || undefined, unitKey }); setUnitStatus(unitKey, 'booked', me.id, `${u.number} · booking`, bookFor!.id); toast(`${bookFor!.name} booked · ${u.number} marked as booked`); setBookFor(null) }}>Confirm booking</Button></>}>
        <div className="space-y-3">
          <Field label="Unit booked"><Select value={unitKey} onChange={e => setUnitKey(e.target.value)}><option value="">Choose…</option>{projUnits.map(u => <option key={u.key} value={u.key}>{u.number} · {u.category}</option>)}</Select></Field>
          <Field label="Booking value (PKR)" hint="The net price from the payment plan"><Input value={value} onChange={e => setValue(e.target.value)} placeholder="e.g. 13,872,000" inputMode="numeric" /></Field>
          <p className="text-xs text-[#888]">The unit is marked as booked in inventory and on the master plan.</p>
        </div>
      </Modal>
    </div>
  )
}
