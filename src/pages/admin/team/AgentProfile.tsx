import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Bar as RBar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis } from 'recharts'
import { differenceInMinutes, format, isSameDay, isToday, subDays } from 'date-fns'
import { ArrowLeft, MessageCircle, Users } from 'lucide-react'
import { Avatar, Badge, Bar, Button, Card, Field, Modal, Select, StageBadge, Textarea, Toggle } from '../../../components/ui'
import { useMe, useStore } from '../../../store/useStore'
import { agentStats } from '../../../lib/metrics'
import { ago, dayLabel, pkrShort } from '../../../lib/format'
import { ROLE_LABEL, STAGE_LABEL, type Stage } from '../../../data/types'

export default function AgentProfile() {
  const { id } = useParams()
  const me = useMe()!
  const { users, leads, activities, tasks, assignLeads, notify, updateUser, toast } = useStore()
  const agent = users.find(u => u.id === id)
  const [move, setMove] = useState(false); const [to, setTo] = useState(''); const [which, setWhich] = useState<'overdue' | 'all'>('overdue')
  const [msg, setMsg] = useState(false); const [text, setText] = useState('')
  const series = useMemo(() => Array.from({ length: 7 }, (_, i) => { const d = subDays(new Date(), 6 - i); const ls = leads.filter(l => l.assignedTo === id && l.firstContactAt && l.assignedAt && isSameDay(new Date(l.assignedAt), d)); const avg = ls.length ? Math.round(ls.reduce((s, l) => s + differenceInMinutes(new Date(l.firstContactAt!), new Date(l.assignedAt!)), 0) / ls.length) : 0; return { d: format(d, 'EEE'), avg } }), [leads, id])
  if (!agent) return <div className="p-10 text-center text-sm">Agent not found. <Link to="/admin/team" className="text-gold-700 underline">Back</Link></div>
  const s = agentStats(agent, leads, activities, tasks)
  const mine = leads.filter(l => l.assignedTo === agent.id)
  const open = mine.filter(l => !['booked', 'lost'].includes(l.stage))
  const overdueLeads = open.filter(l => l.nextFollowUp && new Date(l.nextFollowUp.at) < new Date())
  const stuck = open.filter(l => l.stage === 'negotiation' && Date.now() - +new Date(l.createdAt) > 7 * 864e5)
  const today = activities.filter(a => a.userId === agent.id && isToday(new Date(a.at))).slice(0, 10)
  const recent = activities.filter(a => a.userId === agent.id).slice(0, 10)
  const feed = today.length ? today : recent
  const stages: Stage[] = ['new', 'contacted', 'interested', 'visit', 'negotiation']
  const max = Math.max(1, ...stages.map(st => open.filter(l => l.stage === st).length))
  const others = users.filter(u => u.role === 'agent' && u.active && u.id !== agent.id)
  const doMove = () => { const ids = (which === 'overdue' ? overdueLeads : open).map(l => l.id); if (!to) return toast('Choose who takes the leads', 'warn'); if (!ids.length) return toast('No leads to move', 'warn'); assignLeads(ids, to, me.id); setMove(false); toast(`${ids.length} leads moved to ${users.find(u => u.id === to)?.name}`) }
  return (
    <div className="mx-auto max-w-[1400px] p-5 lg:p-8">
      <Link to="/admin/team" className="mb-3 inline-flex items-center gap-1.5 text-sm text-[#7b827c] hover:text-brand-700"><ArrowLeft size={15} /> Team &amp; reports</Link>
      <div className="mb-5 flex flex-wrap items-center gap-5 rounded-2xl bg-gradient-to-r from-brand-700 to-brand-600 p-6 text-[#dfe8e1] shadow-card">
        <Avatar user={agent} size={64} />
        <div className="min-w-[220px] flex-1"><h1 className="text-2xl font-extrabold text-white">{agent.name}</h1><p className="text-sm">{ROLE_LABEL[agent.role]} · since {format(new Date(agent.joined), 'MMM yyyy')} · <span className={agent.onDuty ? 'text-[#7fe0a0]' : 'text-[#ccc]'}>● {agent.onDuty ? 'On duty' : 'Off duty'}</span></p>
          <label className="mt-2 inline-flex items-center gap-2 text-xs"><Toggle on={agent.onDuty} onChange={v => { updateUser(agent.id, { onDuty: v }); toast(`${agent.name} is ${v ? 'on' : 'off'} duty`) }} label="On duty" /> Receives new leads</label></div>
        {[[s.total, 'leads'], [`${s.avgResponse} min`, 'avg response'], [s.visits, 'site visits'], [s.booked, 'bookings'], [pkrShort(s.bookedValue), 'booked value']].map(([v, l]) => <div key={l as string} className="border-l border-white/15 px-4 text-center"><p className="num text-2xl font-extrabold text-white">{v}</p><p className="text-[11px] opacity-80">{l}</p></div>)}
      </div>
      <div className="grid gap-5 xl:grid-cols-3">
        <Card title={today.length ? "Today's activity" : 'Recent activity'} action={today.length ? 'live' : undefined}>
          <div className="space-y-3">{feed.map(a => <div key={a.id} className="flex gap-2.5 text-[13px]"><span className="mt-1.5 h-2 w-2 flex-none rounded-full bg-gold-500" /><div>{a.text}{a.leadId && <> · <Link to={`/admin/lead/${a.leadId}`} className="font-semibold text-gold-700 hover:underline">{leads.find(l => l.id === a.leadId)?.name}</Link></>}<p className="text-[11px] text-[#999]">{ago(a.at)}</p></div></div>)}{!feed.length && <p className="text-sm text-[#999]">No activity yet.</p>}</div>
        </Card>
        <div className="space-y-5">
          <Card title="Open leads by stage" action={`${open.length} open`}><div className="space-y-2.5">{stages.map(st => { const n = open.filter(l => l.stage === st).length; return <div key={st} className="flex items-center gap-3 text-sm"><span className="w-24">{STAGE_LABEL[st]}</span><Bar value={n} max={max} h={9} /><b className="w-6 text-right">{n}</b></div> })}</div></Card>
          <Card title="Needs attention">{[...overdueLeads.map(l => ({ l, why: `Follow-up overdue · ${dayLabel(l.nextFollowUp!.at)}`, tone: 'red' as const, tag: 'Overdue' })), ...stuck.map(l => ({ l, why: 'In negotiation for over a week', tone: 'amber' as const, tag: 'Stuck' }))].slice(0, 6).map(({ l, why, tone, tag }) => <Link key={l.id + tag} to={`/admin/lead/${l.id}`} className="flex items-center justify-between border-b border-[#F0EDE6] py-2 text-sm last:border-0 hover:opacity-80"><span><b>{l.name}</b><span className="block text-[11px] text-[#999]">{why}</span></span><Badge tone={tone}>{tag}</Badge></Link>)}{!overdueLeads.length && !stuck.length && <p className="text-sm text-[#999]">Nothing needs attention. 👍</p>}</Card>
        </div>
        <div className="space-y-5">
          <Card title="First response this week"><div className="h-40"><ResponsiveContainer><BarChart data={series} margin={{ top: 14 }}><XAxis dataKey="d" tick={{ fontSize: 11, fill: '#888' }} tickLine={false} axisLine={false} /><Tooltip formatter={(v: any) => `${v} min`} cursor={{ fill: '#F4F1E9' }} /><RBar dataKey="avg" radius={[4, 4, 0, 0]} label={{ position: 'top', fontSize: 10, fill: '#666', formatter: (v: any) => v ? `${v}m` : '' }}>{series.map((x, i) => <Cell key={i} fill={x.avg > 15 ? '#D68A1A' : '#3F6B4A'} />)}</RBar></BarChart></ResponsiveContainer></div><p className="text-[11px] text-[#888]">Orange days are slower than the 15-minute target.</p></Card>
          <Card title="Actions"><div className="space-y-2"><Button className="w-full" icon={<Users size={15} />} onClick={() => { setTo(''); setMove(true) }}>Reassign leads</Button><Button variant="outline" className="w-full" icon={<MessageCircle size={15} />} onClick={() => { setText(''); setMsg(true) }}>Message {agent.name.split(' ')[0]}</Button></div></Card>
        </div>
      </div>
      <Card title="All open leads" className="mt-5" pad={false}><div className="overflow-x-auto"><table className="w-full text-sm"><tbody>{open.map(l => <tr key={l.id} className="hover:bg-[#FAF9F6]"><td className="td pl-5"><Link to={`/admin/lead/${l.id}`} className="font-semibold hover:underline">{l.name}</Link></td><td className="td text-[#777]">{l.interest}</td><td className="td"><StageBadge stage={l.stage} /></td><td className="td pr-5 text-right text-xs text-[#888]">{l.nextFollowUp ? dayLabel(l.nextFollowUp.at) : '—'}</td></tr>)}</tbody></table></div></Card>
      <Modal open={move} onClose={() => setMove(false)} title={`Reassign ${agent.name.split(' ')[0]}'s leads`} width={440} footer={<><Button variant="outline" onClick={() => setMove(false)}>Cancel</Button><Button onClick={doMove}>Move leads</Button></>}>
        <div className="space-y-3"><Field label="Which leads"><Select value={which} onChange={e => setWhich(e.target.value as any)}><option value="overdue">Only overdue ({overdueLeads.length})</option><option value="all">All open leads ({open.length})</option></Select></Field><Field label="Give them to"><Select value={to} onChange={e => setTo(e.target.value)}><option value="">Choose…</option>{others.map(o => <option key={o.id} value={o.id}>{o.name} · {leads.filter(l => l.assignedTo === o.id && !['booked', 'lost'].includes(l.stage)).length} open</option>)}</Select></Field></div>
      </Modal>
      <Modal open={msg} onClose={() => setMsg(false)} title={`Message ${agent.name}`} width={440} footer={<><Button variant="outline" onClick={() => setMsg(false)}>Cancel</Button><Button onClick={() => { if (!text.trim()) return; notify(agent.id, `${me.name}: ${text.trim()}`, 'alert', '/admin/overview'); setMsg(false); toast(`Sent to ${agent.name.split(' ')[0]} · it appears in their notifications`) }}>Send</Button></>}>
        <Textarea value={text} onChange={e => setText(e.target.value)} placeholder={overdueLeads.length ? `You have ${overdueLeads.length} overdue follow-ups. Please call them today.` : 'Write a message…'} autoFocus />
      </Modal>
    </div>
  )
}
