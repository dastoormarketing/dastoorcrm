import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { addDays, addWeeks, format, isSameDay, isToday, setHours, startOfDay, startOfWeek } from 'date-fns'
import { CalendarDays, ChevronLeft, ChevronRight, MessageCircle, Phone, Plus, Trash2, Users } from 'lucide-react'
import { Avatar, Button, Card, Field, Input, Modal, PageHeader, Select, cx } from '../../../components/ui'
import { useMe, useStore, useUserName } from '../../../store/useStore'
import { dayLabel } from '../../../lib/format'
import type { Task } from '../../../data/types'

const H0 = 9, H1 = 20, PX = 46
const TYPE: Record<Task['type'], { label: string; bg: string; bar: string; fg: string; icon: any }> = {
  visit: { label: 'Site visit', bg: '#F6ECD2', bar: '#B8963E', fg: '#6E5515', icon: CalendarDays },
  call: { label: 'Call', bg: '#E3F0E6', bar: '#3F6B4A', fg: '#22432A', icon: Phone },
  whatsapp: { label: 'WhatsApp', bg: '#DFF5E6', bar: '#2E9A57', fg: '#1B5E33', icon: MessageCircle },
  meeting: { label: 'Meeting', bg: '#E6ECF6', bar: '#2F6FB0', fg: '#1F4A78', icon: Users },
}

/** Places events that overlap in time side by side instead of on top of each other. */
function layout(ts: Task[]) {
  const ev = [...ts].sort((a, b) => +new Date(a.due) - +new Date(b.due)).map(t => ({ t, s: +new Date(t.due), e: +new Date(t.due) + Math.max(30, t.durationMin) * 60000, lane: 0, lanes: 1 }))
  let group: typeof ev = []; let end = 0
  const flush = () => { const n = Math.max(1, ...group.map(g => g.lane + 1)); group.forEach(g => (g.lanes = n)); group = [] }
  for (const x of ev) {
    if (group.length && x.s >= end) { flush(); end = 0 }
    const used = new Set(group.filter(g => g.e > x.s).map(g => g.lane))
    let l = 0; while (used.has(l)) l++
    x.lane = l; group.push(x); end = Math.max(end, x.e)
  }
  flush()
  return ev
}

export default function FollowUps() {
  const me = useMe()!
  const { tasks, leads, users, toggleTask, deleteTask, addTask, toast } = useStore()
  const name = useUserName()
  const isAgent = me.role === 'agent'
  const [who, setWho] = useState(isAgent ? me.id : '')
  const [week, setWeek] = useState(0)
  const [visitsOnly, setVisitsOnly] = useState(!isAgent)
  const [open, setOpen] = useState<Task | null>(null)
  const [add, setAdd] = useState<null | { due: string }>(null)
  const [f, setF] = useState({ type: 'call' as Task['type'], leadId: '', title: '', note: '', due: '', userId: me.id })
  const start = addWeeks(startOfWeek(new Date(), { weekStartsOn: 1 }), week)
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i))
  const mine = useMemo(() => tasks.filter(t => !who || t.userId === who), [tasks, who])
  const pending = mine.filter(t => !t.done).sort((a, b) => +new Date(a.due) - +new Date(b.due))
  const groups: [string, Task[]][] = [['Overdue', pending.filter(t => new Date(t.due) < new Date())], ['Today', pending.filter(t => isToday(new Date(t.due)) && new Date(t.due) >= new Date())], ['Coming up', pending.filter(t => new Date(t.due) > new Date() && !isToday(new Date(t.due))).slice(0, 12)]]
  const openAdd = (d: Date) => { setF({ type: 'call', leadId: '', title: '', note: '', due: format(d, "yyyy-MM-dd'T'HH:mm"), userId: who || me.id }); setAdd({ due: d.toISOString() }) }
  const saveAdd = () => {
    const lead = leads.find(l => l.id === f.leadId)
    if (!f.due) return toast('Choose a time', 'warn')
    if (!lead && !f.title.trim()) return toast('Choose a client or add a title', 'warn')
    addTask({ leadId: f.leadId || undefined, userId: f.userId, type: f.type, title: f.title.trim() || `${TYPE[f.type].label} · ${lead?.name}`, due: new Date(f.due).toISOString(), durationMin: f.type === 'visit' ? 90 : f.type === 'meeting' ? 60 : 30, note: f.note })
    setAdd(null); toast('Added to the calendar')
  }
  const myLeads = leads.filter(l => (isAgent ? l.assignedTo === me.id : true) && !['booked', 'lost'].includes(l.stage))
  return (
    <div className="mx-auto max-w-[1500px] p-5 lg:p-8">
      <PageHeader title="Follow-ups & site visits" sub="Calls, messages and visits promised to clients, so nobody is forgotten" actions={<>{!isAgent && <Select value={who} onChange={e => setWho(e.target.value)} className="w-auto"><option value="">Whole team</option>{users.filter(u => u.role === 'agent').map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</Select>}<Button icon={<Plus size={15} />} onClick={() => openAdd(setHours(startOfDay(addDays(new Date(), 1)), 11))}>Add</Button></>} />
      <div className="grid gap-5 xl:grid-cols-[320px_1fr]">
        <Card title="To do" action={`${pending.length} open`}>
          {groups.map(([g, list]) => (
            <div key={g} className="mb-4">
              <p className={cx('mb-2 text-[10px] font-extrabold uppercase tracking-wider', g === 'Overdue' ? 'text-[#B23B2E]' : 'text-[#9a9f98]')}>{g} · {list.length}</p>
              <div className="space-y-1.5">{list.map(t => { const T = TYPE[t.type]; const late = g === 'Overdue'; return (
                <div key={t.id} className={cx('group flex items-center gap-2.5 rounded-lg border px-2.5 py-2', late ? 'border-[#F0CFC9] bg-[#FDF5F3]' : 'border-line')}>
                  <input type="checkbox" checked={t.done} onChange={() => { toggleTask(t.id); toast('Marked as done') }} className="h-4 w-4 accent-[#1E3A24]" aria-label="Mark done" />
                  <span style={{ color: late ? '#B23B2E' : T.bar }}><T.icon size={14} /></span>
                  <button onClick={() => setOpen(t)} className="min-w-0 flex-1 text-left"><p className="truncate text-[13px] font-semibold">{t.title}</p><p className={cx('text-[11px]', late ? 'text-[#B23B2E]' : 'text-[#999]')}>{dayLabel(t.due)}{!who ? ` · ${name(t.userId).split(' ')[0]}` : ''}</p></button>
                </div>) })}{!list.length && <p className="text-xs text-[#bbb]">Nothing here.</p>}</div>
            </div>
          ))}
        </Card>
        <Card pad={false}>
          <div className="flex items-center justify-between border-b border-line px-5 py-3">
            <div className="flex items-center gap-2"><Button size="sm" variant="outline" onClick={() => setWeek(w => w - 1)} aria-label="Previous week"><ChevronLeft size={15} /></Button><Button size="sm" variant="outline" onClick={() => setWeek(0)}>This week</Button><Button size="sm" variant="outline" onClick={() => setWeek(w => w + 1)} aria-label="Next week"><ChevronRight size={15} /></Button></div>
            <b className="text-sm text-brand-700">{format(days[0], 'd MMM')} – {format(days[6], 'd MMM yyyy')}</b>
            <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-brand-700"><input type="checkbox" checked={visitsOnly} onChange={e => setVisitsOnly(e.target.checked)} className="accent-[#1E3A24]" />Visits &amp; meetings only</label>
            <div className="hidden gap-3 text-[11px] text-[#777] md:flex">{Object.values(TYPE).map(t => <span key={t.label} className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm" style={{ background: t.bar }} />{t.label}</span>)}</div>
          </div>
          <div className="scroll-thin overflow-x-auto"><div className="min-w-[760px] px-3 pb-3">
            <div className="ml-12 flex">{days.map(d => <div key={+d} className={cx('flex-1 py-2 text-center text-xs font-semibold', isToday(d) ? 'text-gold-700' : 'text-[#666]', d.getDay() === 5 && 'text-[#aaa]')}>{format(d, 'EEE d')}{isToday(d) && <span className="ml-1 rounded bg-gold-100 px-1 text-[9px]">Today</span>}</div>)}</div>
            <div className="flex">
              <div className="w-12 flex-none">{Array.from({ length: H1 - H0 }, (_, i) => <div key={i} style={{ height: PX }} className="-mt-1.5 text-[10px] text-[#aaa]">{format(setHours(new Date(), H0 + i), 'h a')}</div>)}</div>
              <div className="relative flex flex-1">
                {days.map(d => (
                  <div key={+d} className={cx('relative flex-1 border-l border-[#F0EDE6]', (d.getDay() === 6 || d.getDay() === 0) && 'bg-[#FBF8F0]')}>
                    {Array.from({ length: H1 - H0 }, (_, i) => <div key={i} onClick={() => openAdd(setHours(startOfDay(d), H0 + i))} style={{ height: PX }} className="cursor-pointer border-t border-[#F0EDE6] hover:bg-gold-50/60" title="Add here" />)}
                    {layout(mine.filter(t => isSameDay(new Date(t.due), d) && (!visitsOnly || t.type === 'visit' || t.type === 'meeting'))).map(({ t, lane, lanes }) => {
                      const dt = new Date(t.due); const top = (dt.getHours() + dt.getMinutes() / 60 - H0) * PX; const T = TYPE[t.type]
                      if (top < 0 || top > (H1 - H0) * PX) return null
                      return <button key={t.id} onClick={() => setOpen(t)} style={{ left: `calc(${lane / lanes * 100}% + 2px)`, width: `calc(${100 / lanes}% - 4px)`, top: top + 1, height: Math.max(22, t.durationMin / 60 * PX - 3), background: T.bg, borderLeft: `3px solid ${T.bar}`, color: T.fg }} className={cx('absolute overflow-hidden rounded-md px-1.5 py-1 text-left text-[10.5px] leading-tight shadow-sm', t.done && 'opacity-45 line-through')}><b className="block truncate">{t.title.replace(/^(Site visit|Call|WhatsApp) · /, '')}</b>{t.durationMin >= 60 && <span className="block truncate opacity-75">{format(dt, 'h:mm a')} · {T.label}</span>}</button>
                    })}
                  </div>
                ))}
                {week === 0 && (() => { const n = new Date(); const top = (n.getHours() + n.getMinutes() / 60 - H0) * PX; const col = (n.getDay() + 6) % 7; return top > 0 && top < (H1 - H0) * PX ? <div className="pointer-events-none absolute h-0.5 bg-[#C0392B]" style={{ top, left: `${col / 7 * 100}%`, width: `${100 / 7}%` }} /> : null })()}
              </div>
            </div>
          </div></div>
        </Card>
      </div>
      <Modal open={!!open} onClose={() => setOpen(null)} title={open?.title || ''} width={440} footer={open && <><Button variant="ghost" icon={<Trash2 size={14} />} onClick={() => { deleteTask(open.id); setOpen(null); toast('Removed') }}>Delete</Button>{open.leadId && <Link to={`/admin/lead/${open.leadId}`}><Button variant="outline">Open lead</Button></Link>}<Button onClick={() => { toggleTask(open.id); setOpen(null); toast(open.done ? 'Re-opened' : 'Marked as done') }}>{open.done ? 'Re-open' : 'Mark done'}</Button></>}>
        {open && <div className="space-y-2 text-sm"><p><b>{TYPE[open.type].label}</b> · {dayLabel(open.due)} · {open.durationMin} min</p>{open.note && <p className="text-[#555]">{open.note}</p>}<p className="flex items-center gap-2 text-[#777]"><Avatar name={name(open.userId)} size={22} />{name(open.userId)}</p></div>}
      </Modal>
      <Modal open={!!add} onClose={() => setAdd(null)} title="Add to the calendar" width={460} footer={<><Button variant="outline" onClick={() => setAdd(null)}>Cancel</Button><Button onClick={saveAdd}>Add</Button></>}>
        <div className="space-y-3">
          <Field label="Type"><div className="grid grid-cols-4 gap-1.5">{(Object.keys(TYPE) as Task['type'][]).map(t => <button key={t} onClick={() => setF({ ...f, type: t })} className={cx('rounded-lg border px-2 py-2 text-xs font-semibold', f.type === t ? 'border-brand-700 bg-brand-50 text-brand-700' : 'border-line text-[#666]')}>{TYPE[t].label}</button>)}</div></Field>
          <Field label="Client"><Select value={f.leadId} onChange={e => setF({ ...f, leadId: e.target.value })}><option value="">No client (internal)</option>{myLeads.map(l => <option key={l.id} value={l.id}>{l.name} · {l.interest}</option>)}</Select></Field>
          <Field label="Title" hint="Leave empty to use the client's name"><Input value={f.title} onChange={e => setF({ ...f, title: e.target.value })} /></Field>
          <div className="grid gap-3 sm:grid-cols-2"><Field label="When"><Input type="datetime-local" value={f.due} onChange={e => setF({ ...f, due: e.target.value })} /></Field>{!isAgent && <Field label="For"><Select value={f.userId} onChange={e => setF({ ...f, userId: e.target.value })}>{users.filter(u => ['agent', 'manager', 'owner'].includes(u.role)).map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</Select></Field>}</div>
          <Field label="Note"><Input value={f.note} onChange={e => setF({ ...f, note: e.target.value })} /></Field>
        </div>
      </Modal>
    </div>
  )
}
