import { useMemo } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { Bar as RBar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { isSameMonth, isToday } from 'date-fns'
import { ArrowRight, CalendarDays, Clock, FileText, HardHat, Inbox, MessageCircle, Receipt, TrendingUp, Users, Wallet } from 'lucide-react'
import { useMe, useProjects, useStore, useUserName } from '../../store/useStore'
import { Avatar, Badge, Bar, Button, Card, PageHeader, StageBadge, Stat, cx } from '../../components/ui'
import { agentStats, dailySeries, isThisWeek, leadsThisMonth } from '../../lib/metrics'
import { ago, dayLabel, n0, pkr, pkrShort } from '../../lib/format'
import { useAllUnits } from '../../lib/units'
import { SOURCE_LABEL, STAGE_LABEL, type LeadSource, type Stage } from '../../data/types'

const SRC_COLOR: Record<LeadSource, string> = { facebook: '#3B5FB0', instagram: '#C2477F', whatsapp: '#2E9A57', own: '#B8963E', website: '#8A918B', portal: '#5B7B8C' }
const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening' }

export default function Overview() {
  const me = useMe()!
  if (me.role === 'pm') return <Navigate to="/admin/projects" replace />
  if (me.role === 'agent') return <AgentOverview />
  if (me.role === 'admin') return <AdminOverview />
  return <OwnerOverview />
}

function OwnerOverview() {
  const me = useMe()!
  const projects = useProjects()
  const nav = useNavigate()
  const { leads, users, activities, tasks, approvals, officeExpenses, projectExpenses, expenseProjects } = useStore()
  const name = useUserName()
  const units = useAllUnits()
  const month = leadsThisMonth(leads)
  const agents = users.filter(u => u.role === 'agent' && u.active)
  const stats = agents.map(a => ({ a, s: agentStats(a, leads, activities, tasks) })).sort((x, y) => y.s.booked - x.s.booked || x.s.avgResponse - y.s.avgResponse)
  const bookedMonth = leads.filter(l => l.stage === 'booked')
  const contacted = leads.filter(l => l.firstContactAt && l.assignedAt)
  const avgResp = contacted.length ? Math.round(contacted.reduce((s, l) => s + (new Date(l.firstContactAt!).getTime() - new Date(l.assignedAt!).getTime()) / 60000, 0) / contacted.length) : 0
  const unassigned = leads.filter(l => !l.assignedTo && l.stage !== 'lost')
  const sources = (Object.keys(SOURCE_LABEL) as LeadSource[]).map(s => ({ s, n: month.filter(l => l.source === s).length })).filter(x => x.n).sort((a, b) => b.n - a.n)
  const funnelOrder: Stage[] = ['new', 'contacted', 'interested', 'visit', 'negotiation', 'booked']
  const funnel = funnelOrder.map(st => ({ st, n: leads.filter(l => l.stage === st && l.assignedTo).length }))
  const funnelMax = Math.max(1, ...funnel.map(f => f.n))
  const visitsWeek = tasks.filter(t => t.type === 'visit' && isThisWeek(t.due)).length
  const officeMonth = officeExpenses.filter(e => isSameMonth(new Date(e.date), new Date())).reduce((s, e) => s + e.amount, 0)
  const siteMonth = projectExpenses.filter(e => isSameMonth(new Date(e.date), new Date())).reduce((s, e) => s + e.amount, 0)
  const spend = useMemo(() => {
    const a = dailySeries(projectExpenses, 30); const b = dailySeries(officeExpenses, 30)
    return a.map((d, i) => ({ label: d.label, site: d.total, office: b[i].total }))
  }, [projectExpenses, officeExpenses])
  const pending = approvals.filter(a => a.status === 'pending')
  const showMoney = me.role === 'owner'
  return (
    <div className="mx-auto max-w-[1400px] p-5 lg:p-8">
      <PageHeader title={`${greeting()}, ${me.name.split(' ')[0]}`} sub={`Here's how Dastoor is doing today · ${new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}`} actions={<><Link to="/admin/leads"><Button variant="outline" icon={<Inbox size={16} />}>Lead inbox</Button></Link><Link to="/admin/payment-plans/new"><Button variant="gold" icon={<FileText size={16} />}>New payment plan</Button></Link></>} />
      {pending.length > 0 && showMoney && (
        <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-gold-200 bg-gold-50 px-4 py-3 text-sm"><Badge tone="gold">{pending.length} approval{pending.length > 1 ? 's' : ''}</Badge><span className="text-[#6d6550]">{name(pending[0].requestedBy)} asked for a discount of PKR {pending[0].discount}/sq ft.</span><Link to="/admin/payment-plans?tab=approvals" className="ml-auto font-semibold text-gold-700 hover:underline">Review →</Link></div>
      )}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 min-[1400px]:grid-cols-6">
        <Stat label="Leads this month" value={month.length} sub={`${leads.filter(l => isToday(new Date(l.createdAt))).length} new today`} tone="up" icon={<TrendingUp size={16} />} onClick={() => nav('/admin/leads?view=all')} />
        <Stat label="Unassigned" value={unassigned.length} sub={unassigned.length ? `Oldest waiting ${ago(unassigned[unassigned.length - 1].createdAt).replace(' ago', '')}` : 'All assigned'} tone={unassigned.length ? 'down' : 'up'} icon={<Inbox size={16} />} onClick={() => nav('/admin/leads')} />
        <Stat label="Visits this week" value={visitsWeek} sub="Booked in calendars" icon={<CalendarDays size={16} />} onClick={() => nav('/admin/follow-ups')} />
        <Stat label="Bookings" value={bookedMonth.length} sub={`${pkrShort(bookedMonth.reduce((s, l) => s + (l.bookedValue || 0), 0))} value`} tone="up" icon={<Wallet size={16} />} onClick={() => nav('/admin/team')} />
        <Stat label="First response" value={`${avgResp} min`} sub="Target 15 min" tone={avgResp <= 15 ? 'up' : 'down'} icon={<Clock size={16} />} onClick={() => nav('/admin/team')} />
        {showMoney ? <Stat label="Spent this month" value={pkrShort(officeMonth + siteMonth)} sub={`Sites ${pkrShort(siteMonth)} + office`} icon={<Receipt size={16} />} onClick={() => nav('/admin/projects')} /> : <Stat label="Overdue follow-ups" value={tasks.filter(t => !t.done && new Date(t.due) < new Date()).length} sub="Across the team" tone="down" icon={<Clock size={16} />} onClick={() => nav('/admin/follow-ups')} />}
      </div>

      <div className="mt-5 grid items-start gap-5 xl:grid-cols-3">
        <Card title="Where leads come from" action={`${month.length} leads this month`}>
          <div className="space-y-3">{sources.map(({ s, n }) => <div key={s} className="flex items-center gap-3 text-sm"><span className="w-28 flex-none">{SOURCE_LABEL[s]}</span><Bar value={n} max={sources[0].n} color={SRC_COLOR[s]} h={10} /><span className="num w-16 flex-none text-right font-bold">{n} <span className="text-xs font-normal text-[#999]">{Math.round(n / month.length * 100)}%</span></span></div>)}</div>
        </Card>
        <Card title="Pipeline" action={`${leads.filter(l => l.stage === 'lost').length} lost · all agents`}>
          <div className="space-y-2">{funnel.map(({ st, n }, i) => <Link to="/admin/pipeline" key={st} className="flex items-center gap-3 text-sm hover:opacity-80"><span className="w-24 flex-none">{STAGE_LABEL[st]}</span><div className="h-5 flex-1"><div className="h-full rounded" style={{ width: `${Math.max(3, n / funnelMax * 100)}%`, background: '#3F6B4A', opacity: 1 - i * 0.11 }} /></div><span className="num w-10 text-right font-bold">{n}</span></Link>)}</div>
        </Card>
        <Card title="Inventory" action={<Link to="/admin/inventory" className="hover:underline">Open →</Link>}>
          <div className="space-y-4">{projects.map(p => { const us = units.filter(u => u.projectId === p.id); const c = (s: string) => us.filter(u => u.status === s).length; return (
            <div key={p.id}><div className="mb-1.5 flex justify-between text-sm"><b>{p.name}</b><span className="text-xs text-[#888]">{n0(c('available'))} available</span></div>
              <div className="flex h-2.5 overflow-hidden rounded-full"><i style={{ flex: c('available'), background: '#7FB28C' }} /><i style={{ flex: c('hold'), background: '#E3B24F' }} /><i style={{ flex: c('booked') + c('sold'), background: '#1E3A24' }} /></div></div>) })}
            <div className="flex gap-3 text-[11px] text-[#888]"><span><span className="text-[#7FB28C]">■</span> Available</span><span><span className="text-[#E3B24F]">■</span> On hold</span><span><span className="text-brand-700">■</span> Booked / sold</span></div>
          </div>
        </Card>
      </div>

      <div className="mt-5 grid items-start gap-5 xl:grid-cols-[1.5fr_1fr]">
        <Card title="Team this month" action={<Link to="/admin/team" className="hover:underline">Full report →</Link>} pad={false}>
          <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr><th className="th pl-5">Agent</th><th className="th text-right">Leads</th><th className="th text-right">Visits</th><th className="th text-right">Bookings</th><th className="th text-right">Avg response</th><th className="th pr-5 text-right">Overdue</th></tr></thead>
            <tbody>{stats.map(({ a, s }) => <tr key={a.id} onClick={() => nav(`/admin/team/${a.id}`)} className="cursor-pointer hover:bg-[#FAF9F6]"><td className="td pl-5"><div className="flex items-center gap-2"><Avatar user={a} size={26} /><span className="font-semibold">{a.name}</span>{!a.onDuty && <Badge>Off duty</Badge>}</div></td><td className="td num text-right">{s.total}</td><td className="td num text-right">{s.visits}</td><td className="td num text-right font-bold">{s.booked}</td><td className={cx('td num text-right', s.avgResponse > 15 && 'font-semibold text-[#B23B2E]')}>{s.avgResponse} min</td><td className={cx('td num pr-5 text-right', s.overdue > 2 && 'font-semibold text-[#B23B2E]')}>{s.overdue}</td></tr>)}</tbody></table></div>
        </Card>
        <Card title="Live activity" action={showMoney ? <Link to="/admin/activity" className="hover:underline">All →</Link> : undefined}>
          <div className="space-y-3.5">{activities.filter(a => a.userId && !['login', 'created'].includes(a.type) && new Date(a.at) <= new Date()).slice(0, 6).map(a => (
            <div key={a.id} className="flex gap-3 text-[13px]"><Avatar user={users.find(u => u.id === a.userId)} size={26} /><div className="min-w-0"><p><b>{name(a.userId).replace(/^Engr\.\s*/, '').split(' ')[0]}</b> · {a.text}{a.leadId && <> · <Link className="text-gold-700 hover:underline" to={`/admin/lead/${a.leadId}`}>{leads.find(l => l.id === a.leadId)?.name}</Link></>}</p><p className="text-[11px] text-[#9a9f98]">{ago(a.at)}</p></div></div>
          ))}</div>
        </Card>
      </div>

      {showMoney && (
        <div className="mt-5 grid items-start gap-5 xl:grid-cols-[1.5fr_1fr]">
          <Card title="Spending · last 30 days" action={<span className="flex gap-3"><span><span className="text-brand-700">■</span> Construction sites</span><span><span className="text-gold-500">■</span> Office</span></span>}>
            <div className="h-56"><ResponsiveContainer><BarChart data={spend} margin={{ left: -10, right: 0, top: 4 }}><CartesianGrid vertical={false} stroke="#EFECE4" /><XAxis dataKey="label" tick={{ fontSize: 10, fill: '#999' }} interval={4} tickLine={false} axisLine={false} /><YAxis tick={{ fontSize: 10, fill: '#999' }} tickFormatter={v => pkrShort(v)} tickLine={false} axisLine={false} /><Tooltip formatter={(v: any) => pkr(v)} cursor={{ fill: '#F4F1E9' }} /><RBar dataKey="site" stackId="a" fill="#1E3A24" name="Sites" /><RBar dataKey="office" stackId="a" fill="#B8963E" name="Office" radius={[3, 3, 0, 0]} /></BarChart></ResponsiveContainer></div>
          </Card>
          <Card title="Construction projects" action={<Link to="/admin/projects" className="hover:underline">Open →</Link>}>
            <div className="space-y-4">{expenseProjects.map(p => { const spent = projectExpenses.filter(e => e.projectId === p.id).reduce((s, e) => s + e.amount, 0); return (
              <Link key={p.id} to={`/admin/projects/${p.id}`} className="block hover:opacity-80"><div className="mb-1.5 flex justify-between text-sm"><b className="flex items-center gap-2"><HardHat size={14} className="text-gold-600" />{p.name}</b><span className="num text-xs text-[#888]">{pkrShort(spent)}{p.budget ? ` of ${pkrShort(p.budget)}` : ' spent'}{p.sale ? ` · sold for ${pkrShort(p.sale.price)}` : p.status === 'completed' ? ' · completed' : ''}</span></div>{p.budget > 0 && <Bar value={spent} max={p.budget} color={spent / p.budget > 0.9 ? '#B23B2E' : p.color} />}</Link>) })}</div>
          </Card>
        </div>
      )}
    </div>
  )
}

function AgentOverview() {
  const me = useMe()!
  const { leads, tasks, chats, activities, toggleTask, plans } = useStore()
  const mine = leads.filter(l => l.assignedTo === me.id)
  const s = agentStats(me, leads, activities, tasks)
  const myTasks = tasks.filter(t => t.userId === me.id && !t.done).sort((a, b) => +new Date(a.due) - +new Date(b.due))
  const overdue = myTasks.filter(t => new Date(t.due) < new Date())
  const today = myTasks.filter(t => isToday(new Date(t.due)) && new Date(t.due) >= new Date())
  const unread = chats.filter(c => c.from === 'client' && !c.read && mine.some(l => l.id === c.leadId))
  const nextVisit = myTasks.find(t => t.type === 'visit' && new Date(t.due) > new Date())
  return (
    <div className="mx-auto max-w-[1300px] p-5 lg:p-8">
      <PageHeader title={`${greeting()}, ${me.name.split(' ')[0]}`} sub="Your day at a glance" actions={<><Link to="/admin/my-leads?add=1"><Button variant="outline" icon={<Users size={16} />}>Add my own lead</Button></Link><Link to="/admin/payment-plans/new"><Button variant="gold" icon={<FileText size={16} />}>New payment plan</Button></Link></>} />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Due today" value={today.length + overdue.length} sub={overdue.length ? `${overdue.length} overdue` : 'Nothing overdue'} tone={overdue.length ? 'down' : 'up'} icon={<Clock size={16} />} />
        <Stat label="Open leads" value={s.open} sub={`${s.own} added by you`} icon={<Users size={16} />} />
        <Stat label="Avg first response" value={`${s.avgResponse} min`} sub="Target 15 min" tone={s.avgResponse <= 15 ? 'up' : 'down'} icon={<TrendingUp size={16} />} />
        <Stat label="Bookings" value={s.booked} sub={s.booked ? `${pkrShort(s.bookedValue)} booked` : 'None yet this month'} tone="up" icon={<Wallet size={16} />} />
      </div>
      <div className="mt-5 grid gap-5 lg:grid-cols-[1.3fr_1fr]">
        <Card title="To do" action={<Link to="/admin/follow-ups" className="hover:underline">Calendar →</Link>}>
          {nextVisit && <div className="mb-4 rounded-xl border-l-4 border-gold-500 bg-gold-50 px-4 py-3"><p className="text-[10px] font-bold uppercase tracking-wider text-gold-700">Next site visit</p><p className="font-bold text-brand-700">{nextVisit.title.replace('Site visit · ', '')}</p><p className="text-xs text-[#6d6550]">{dayLabel(nextVisit.due)} · {nextVisit.note}</p></div>}
          <div className="space-y-2">{[...overdue, ...today, ...myTasks.filter(t => !isToday(new Date(t.due)) && new Date(t.due) > new Date()).slice(0, 4)].slice(0, 8).map(t => {
            const late = new Date(t.due) < new Date(); const l = leads.find(x => x.id === t.leadId)
            return <div key={t.id} className={cx('flex items-center gap-3 rounded-lg border px-3 py-2.5', late ? 'border-[#F0CFC9] bg-[#FDF5F3]' : 'border-line')}><input type="checkbox" className="h-4 w-4 accent-[#1E3A24]" checked={t.done} onChange={() => toggleTask(t.id)} aria-label="Done" /><div className="min-w-0 flex-1"><Link to={l ? `/admin/lead/${l.id}` : '/admin/follow-ups'} className="text-sm font-semibold hover:underline">{t.title}</Link><p className={cx('text-[11px]', late ? 'font-semibold text-[#B23B2E]' : 'text-[#999]')}>{late ? 'Overdue · ' : ''}{dayLabel(t.due)}{t.note ? ` · ${t.note}` : ''}</p></div></div>
          })}{myTasks.length === 0 && <p className="py-6 text-center text-sm text-[#999]">Nothing to do. Great work!</p>}</div>
        </Card>
        <div className="space-y-5">
          <Card title="My pipeline" action={<Link to="/admin/pipeline" className="hover:underline">Board →</Link>}>
            <div className="grid grid-cols-3 gap-2">{(['new', 'contacted', 'interested', 'visit', 'negotiation', 'booked'] as Stage[]).map(st => <Link to="/admin/pipeline" key={st} className="rounded-lg bg-[#F6F4EE] px-3 py-2.5 hover:bg-[#EFEBE0]"><p className="num text-xl font-extrabold text-brand-700">{mine.filter(l => l.stage === st).length}</p><p className="text-[11px] text-[#777]">{STAGE_LABEL[st]}</p></Link>)}</div>
          </Card>
          <Card title="Unread WhatsApp" action={<Link to="/admin/whatsapp" className="hover:underline">Chats →</Link>}>
            {unread.length === 0 ? <p className="text-sm text-[#999]">No unread messages.</p> : <div className="space-y-2.5">{unread.slice(0, 4).map(c => { const l = leads.find(x => x.id === c.leadId)!; return <Link key={c.id} to={`/admin/whatsapp?lead=${l.id}`} className="flex items-center gap-3 rounded-lg px-1 py-1 hover:bg-[#FAF9F6]"><span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#DFF5E6] text-[#1B7A3E]"><MessageCircle size={15} /></span><div className="min-w-0"><p className="text-sm font-semibold">{l.name}</p><p className="truncate text-xs text-[#888]">{c.text}</p></div></Link> })}</div>}
          </Card>
          <Card title="Plans I sent"><div className="space-y-2 text-sm">{plans.filter(p => p.createdBy === me.id).slice(0, 4).map(p => <div key={p.id} className="flex justify-between"><span>{p.ref} · {p.unitLabel}</span>{p.opened ? <Badge tone="green">Opened</Badge> : <Badge>{p.status === 'pending' ? 'Awaiting approval' : 'Sent'}</Badge>}</div>)}{!plans.some(p => p.createdBy === me.id) && <p className="text-[#999]">None yet. <Link to="/admin/payment-plans/new" className="font-semibold text-gold-700 hover:underline">Create one</Link></p>}</div></Card>
        </div>
      </div>
      <Card title="Recently active leads" className="mt-5" pad={false}>
        <div className="overflow-x-auto"><table className="w-full text-sm"><tbody>{mine.filter(l => !['lost', 'booked'].includes(l.stage)).slice(0, 6).map(l => <tr key={l.id} className="hover:bg-[#FAF9F6]"><td className="td pl-5"><Link to={`/admin/lead/${l.id}`} className="font-semibold hover:underline">{l.name}</Link></td><td className="td text-[#777]">{l.interest}</td><td className="td"><StageBadge stage={l.stage} /></td><td className="td pr-5 text-right text-xs text-[#888]">{l.nextFollowUp ? dayLabel(l.nextFollowUp.at) : '—'}</td></tr>)}</tbody></table></div>
      </Card>
    </div>
  )
}

function AdminOverview() {
  const me = useMe()!
  const { officeExpenses, docs } = useStore()
  const units = useAllUnits()
  const month = officeExpenses.filter(e => isSameMonth(new Date(e.date), new Date()))
  const today = officeExpenses.filter(e => isToday(new Date(e.date)))
  const series = dailySeries(officeExpenses, 30)
  return (
    <div className="mx-auto max-w-[1300px] p-5 lg:p-8">
      <PageHeader title={`${greeting()}, ${me.name.split(' ')[0]}`} sub="Office running costs, inventory and documents" actions={<Link to="/admin/office-expenses?add=1"><Button variant="gold" icon={<Receipt size={16} />}>Record office expense</Button></Link>} />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Office spend today" value={pkrShort(today.reduce((s, e) => s + e.amount, 0))} sub={`${today.length} entries`} icon={<Receipt size={16} />} />
        <Stat label="This month" value={pkrShort(month.reduce((s, e) => s + e.amount, 0))} sub={`${month.length} entries`} icon={<Wallet size={16} />} />
        <Stat label="Units available" value={n0(units.filter(u => u.status === 'available').length)} sub="All projects" icon={<HardHat size={16} />} />
        <Stat label="Documents" value={docs.length} sub="In the vault" icon={<FileText size={16} />} />
      </div>
      <Card title="Office spending · last 30 days" className="mt-5" action={<Link to="/admin/office-expenses" className="hover:underline">Details →</Link>}>
        <div className="h-64"><ResponsiveContainer><BarChart data={series} margin={{ left: -10 }}><CartesianGrid vertical={false} stroke="#EFECE4" /><XAxis dataKey="label" tick={{ fontSize: 10, fill: '#999' }} interval={3} tickLine={false} axisLine={false} /><YAxis tick={{ fontSize: 10, fill: '#999' }} tickFormatter={v => pkrShort(v)} tickLine={false} axisLine={false} /><Tooltip formatter={(v: any) => pkr(v)} cursor={{ fill: '#F4F1E9' }} /><RBar dataKey="total" name="Spent" radius={[3, 3, 0, 0]}>{series.map((d, i) => <Cell key={i} fill={d.total > 500000 ? '#B8963E' : '#3F6B4A'} />)}</RBar></BarChart></ResponsiveContainer></div>
      </Card>
      <div className="mt-5 flex gap-3"><Link to="/admin/inventory"><Button variant="outline">Update inventory <ArrowRight size={15} /></Button></Link><Link to="/admin/documents"><Button variant="outline">Upload documents <ArrowRight size={15} /></Button></Link></div>
    </div>
  )
}
