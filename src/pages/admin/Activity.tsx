import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { isToday, subDays } from 'date-fns'
import { Download, Search } from 'lucide-react'
import { Avatar, Badge, Button, Card, Empty, PageHeader, Select } from '../../components/ui'
import { useStore, useUserName } from '../../store/useStore'
import { downloadCSV, fmtDateTime } from '../../lib/format'
import type { ActivityType } from '../../data/types'

const KIND: Record<string, { label: string; types: ActivityType[] }> = {
  leads: { label: 'Leads & assignment', types: ['created', 'assign', 'stage', 'lost', 'booked'] },
  contact: { label: 'Calls & messages', types: ['call', 'whatsapp', 'note', 'visit'] },
  plans: { label: 'Payment plans & approvals', types: ['plan', 'approval'] },
  inventory: { label: 'Inventory & prices', types: ['hold', 'status'] },
  money: { label: 'Expenses', types: ['expense'] },
  security: { label: 'Sign-ins & users', types: ['login', 'user', 'rule'] },
}

export default function Activity() {
  const { activities, users, leads } = useStore()
  const name = useUserName()
  const [who, setWho] = useState(''); const [kind, setKind] = useState(''); const [when, setWhen] = useState('7'); const [q, setQ] = useState('')
  const list = useMemo(() => activities.filter(a => (!who || (who === 'auto' ? !a.userId : a.userId === who)) && (!kind || KIND[kind].types.includes(a.type)) && (when === 'all' || (when === 'today' ? isToday(new Date(a.at)) : new Date(a.at) > subDays(new Date(), +when))) && (!q || `${a.text} ${leads.find(l => l.id === a.leadId)?.name || ''} ${a.target || ''}`.toLowerCase().includes(q.toLowerCase()))).sort((a, b) => +new Date(b.at) - +new Date(a.at)), [activities, who, kind, when, q, leads])
  const kindOf = (t: ActivityType) => Object.values(KIND).find(k => k.types.includes(t))?.label || 'Other'
  return (
    <div className="mx-auto max-w-[1300px] p-5 lg:p-8">
      <PageHeader title="Activity log" sub="Every action in the dashboard, with who did it and when. Entries cannot be edited or deleted." actions={<><Badge tone="gold">Owner only</Badge><Button variant="outline" icon={<Download size={15} />} onClick={() => downloadCSV('activity-log.csv', [['Time', 'Who', 'Type', 'What', 'Client'], ...list.map(a => [fmtDateTime(a.at), a.userId ? name(a.userId) : 'Automatic', kindOf(a.type), a.text, leads.find(l => l.id === a.leadId)?.name || ''])])}>Export</Button></>} />
      <Card pad={false}>
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-4">
          <Select value={who} onChange={e => setWho(e.target.value)} className="w-auto min-w-0 flex-1 sm:flex-none"><option value="">Everyone</option><option value="auto">Automatic</option>{users.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</Select>
          <Select value={kind} onChange={e => setKind(e.target.value)} className="w-auto min-w-0 flex-1 sm:flex-none"><option value="">All actions</option>{Object.entries(KIND).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</Select>
          <Select value={when} onChange={e => setWhen(e.target.value)} className="w-auto min-w-0 flex-1 sm:flex-none"><option value="today">Today</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="all">All time</option></Select>
          <div className="flex min-w-[220px] flex-1 items-center gap-2 rounded-lg border border-[#DCD8CD] px-3 py-2"><Search size={15} className="text-[#999]" /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Search a client, plot, plan number or amount" className="w-full bg-transparent text-sm outline-none" /></div>
        </div>
        {list.length ? <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr><th className="th pl-5">Time</th><th className="th">Who</th><th className="th">What</th><th className="th pr-5">Area</th></tr></thead>
          <tbody>{list.slice(0, 300).map(a => <tr key={a.id} className="hover:bg-[#FAF9F6]"><td className="td whitespace-nowrap pl-5 text-[#777]">{fmtDateTime(a.at)}</td><td className="td"><span className="flex items-center gap-2 whitespace-nowrap"><Avatar name={a.userId ? name(a.userId) : 'Auto'} color={a.userId ? users.find(u => u.id === a.userId)?.color : '#3B5FB0'} size={24} />{a.userId ? name(a.userId) : 'Automatic'}</span></td><td className="td">{a.text}{a.leadId && <> · <Link to={`/admin/lead/${a.leadId}`} className="font-semibold text-gold-700 hover:underline">{leads.find(l => l.id === a.leadId)?.name}</Link></>}</td><td className="td pr-5"><Badge>{kindOf(a.type)}</Badge></td></tr>)}</tbody></table>{list.length > 300 && <p className="border-t border-line px-5 py-3 text-xs text-[#999]">Showing the latest 300 of {list.length}. Narrow the filters or export.</p>}</div> : <Empty title="Nothing found" sub="Try a wider date range." />}
      </Card>
    </div>
  )
}
