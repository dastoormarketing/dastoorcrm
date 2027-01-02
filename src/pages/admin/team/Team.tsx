import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bar as RBar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { subDays } from 'date-fns'
import { Download } from 'lucide-react'
import { Avatar, Badge, Bar, Button, Card, PageHeader, Tabs, cx } from '../../../components/ui'
import { useStore } from '../../../store/useStore'
import { agentStats } from '../../../lib/metrics'
import { downloadCSV, pkrShort } from '../../../lib/format'
import { SOURCE_LABEL, type LeadSource } from '../../../data/types'

export default function Team() {
  const nav = useNavigate()
  const { leads: all, users, activities, tasks } = useStore()
  const [range, setRange] = useState<'7' | '30' | 'all'>('30')
  const leads = useMemo(() => range === 'all' ? all : all.filter(l => new Date(l.createdAt) > subDays(new Date(), +range)), [all, range])
  const agents = users.filter(u => u.role === 'agent')
  const rows = agents.map(a => ({ a, s: agentStats(a, leads, activities, tasks) })).sort((x, y) => y.s.bookedValue - x.s.bookedValue)
  const sources = (Object.keys(SOURCE_LABEL) as LeadSource[]).map(s => { const ls = leads.filter(l => l.source === s); const b = ls.filter(l => l.stage === 'booked').length; return { s, n: ls.length, b, rate: ls.length ? b / ls.length * 100 : 0 } }).filter(x => x.n)
  const lost = leads.filter(l => l.stage === 'lost')
  const reasons = Object.entries(lost.reduce<Record<string, number>>((m, l) => { m[l.lostReason || 'Other'] = (m[l.lostReason || 'Other'] || 0) + 1; return m }, {})).sort((a, b) => b[1] - a[1])
  const campaigns = Object.entries(leads.reduce<Record<string, { n: number; b: number }>>((m, l) => { const k = l.campaign || 'Other'; m[k] = m[k] || { n: 0, b: 0 }; m[k].n++; if (l.stage === 'booked') m[k].b++; return m }, {})).sort((a, b) => b[1].b - a[1].b || b[1].n - a[1].n).slice(0, 6)
  const resp = rows.map(({ a, s }) => ({ name: a.name.split(' ')[0], min: s.avgResponse }))
  const exportCsv = () => downloadCSV('team-report.csv', [['Agent', 'Leads', 'Contacted', 'Avg first response (min)', 'Site visits', 'Bookings', 'Booking value (PKR)', 'Own leads', 'Overdue now'], ...rows.map(({ a, s }) => [a.name, s.total, s.contacted, s.avgResponse, s.visits, s.booked, s.bookedValue, s.own, s.overdue])])
  return (
    <div className="mx-auto max-w-[1400px] p-5 lg:p-8">
      <PageHeader title="Team & reports" sub="Who is working, on what, and with what result" actions={<><Tabs value={range} onChange={setRange} tabs={[{ id: '7', label: '7 days' }, { id: '30', label: '30 days' }, { id: 'all', label: 'All time' }]} /><Button variant="outline" icon={<Download size={15} />} onClick={exportCsv}>Export</Button></>} />
      <Card title="Agent performance" action="Click an agent for details" pad={false}>
        <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr><th className="th pl-5">Agent</th><th className="th text-right">Leads</th><th className="th text-right">Contacted</th><th className="th text-right">Avg first response</th><th className="th text-right">Site visits</th><th className="th text-right">Bookings</th><th className="th text-right">Booking value</th><th className="th text-right">Own leads</th><th className="th pr-5 text-right">Overdue now</th></tr></thead>
          <tbody>{rows.map(({ a, s }) => <tr key={a.id} onClick={() => nav(`/admin/team/${a.id}`)} className="cursor-pointer hover:bg-[#FAF9F6]"><td className="td pl-5"><div className="flex items-center gap-2.5"><Avatar user={a} size={28} /><b>{a.name}</b>{!a.onDuty && <Badge>Off duty</Badge>}</div></td><td className="td num text-right">{s.total}</td><td className="td num text-right">{s.contacted} <span className="text-[#999]">({s.total ? Math.round(s.contacted / s.total * 100) : 0}%)</span></td><td className={cx('td num text-right', s.avgResponse > 15 && 'font-semibold text-[#B23B2E]')}>{s.avgResponse} min</td><td className="td num text-right">{s.visits}</td><td className="td num text-right font-bold">{s.booked}</td><td className="td num text-right">{pkrShort(s.bookedValue)}</td><td className="td num text-right">{s.own}</td><td className={cx('td num pr-5 text-right', s.overdue > 2 && 'font-semibold text-[#B23B2E]')}>{s.overdue}</td></tr>)}</tbody></table></div>
      </Card>
      <div className="mt-5 grid gap-5 lg:grid-cols-2 xl:grid-cols-4">
        <Card title="Booking rate by source" className="xl:col-span-2"><div className="space-y-3">{sources.map(x => <div key={x.s} className="flex items-center gap-3 text-sm"><span className="w-28 flex-none">{SOURCE_LABEL[x.s]}</span><Bar value={x.rate} max={Math.max(...sources.map(y => y.rate), 1)} color="#B8963E" h={10} /><span className="w-28 flex-none text-right"><b>{x.rate.toFixed(1)}%</b> <span className="text-xs text-[#999]">{x.b} of {x.n}</span></span></div>)}</div><p className="mt-4 text-xs text-[#888]">Shows which channel brings real buyers, not just enquiries.</p></Card>
        <Card title="Why leads are lost" action={`${lost.length} lost`}><div className="space-y-2.5">{reasons.map(([r, n]) => <div key={r} className="text-sm"><div className="mb-1 flex justify-between"><span>{r}</span><b>{Math.round(n / lost.length * 100)}%</b></div><Bar value={n} max={reasons[0][1]} color="#B9776D" h={7} /></div>)}{!reasons.length && <p className="text-sm text-[#999]">No lost leads in this period.</p>}</div></Card>
        <Card title="First response (minutes)"><div className="h-48"><ResponsiveContainer><BarChart data={resp} margin={{ left: -20, top: 4 }}><CartesianGrid vertical={false} stroke="#EFECE4" /><XAxis dataKey="name" tick={{ fontSize: 11, fill: '#777' }} tickLine={false} axisLine={false} /><YAxis tick={{ fontSize: 10, fill: '#999' }} tickLine={false} axisLine={false} /><Tooltip formatter={(v: any) => `${v} min`} cursor={{ fill: '#F4F1E9' }} /><RBar dataKey="min" radius={[4, 4, 0, 0]}>{resp.map((r, i) => <Cell key={i} fill={r.min > 15 ? '#D68A1A' : '#3F6B4A'} />)}</RBar></BarChart></ResponsiveContainer></div><p className="text-[11px] text-[#888]">Orange is slower than the 15-minute target.</p></Card>
      </div>
      <Card title="Top campaigns" className="mt-5" pad={false}><div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr><th className="th pl-5">Campaign</th><th className="th text-right">Leads</th><th className="th text-right">Booked</th><th className="th pr-5 text-right">Booking rate</th></tr></thead><tbody>{campaigns.map(([c, v]) => <tr key={c}><td className="td pl-5 font-semibold">{c}</td><td className="td num text-right">{v.n}</td><td className="td num text-right font-bold">{v.b}</td><td className="td num pr-5 text-right">{(v.b / v.n * 100).toFixed(1)}%</td></tr>)}</tbody></table></div></Card>
    </div>
  )
}
