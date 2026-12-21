import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Plus, Search } from 'lucide-react'
import { Button, Card, Empty, PageHeader, SourceChip, StageBadge, Tabs, cx } from '../../../components/ui'
import AddLeadModal from '../../../components/AddLeadModal'
import { useMe, useStore } from '../../../store/useStore'
import { dayLabel, prettyPhone } from '../../../lib/format'

export default function MyLeads() {
  const me = useMe()!
  const [params, setParams] = useSearchParams()
  const { leads, tasks } = useStore()
  const [tab, setTab] = useState<'all' | 'assigned' | 'own' | 'due' | 'closed'>('all')
  const [q, setQ] = useState('')
  const [add, setAdd] = useState(params.get('add') === '1')
  useEffect(() => { if (params.get('add') === '1') { setAdd(true); setParams({}, { replace: true }) } }, [params]) // eslint-disable-line
  const mine = leads.filter(l => l.assignedTo === me.id || (l.addedBy === me.id && l.duplicateOf))
  const due = new Set(tasks.filter(t => t.userId === me.id && !t.done && new Date(t.due) < new Date(Date.now() + 864e5)).map(t => t.leadId))
  const sets = { all: mine.filter(l => !['booked', 'lost'].includes(l.stage)), assigned: mine.filter(l => l.source !== 'own' && !['booked', 'lost'].includes(l.stage)), own: mine.filter(l => l.source === 'own'), due: mine.filter(l => due.has(l.id)), closed: mine.filter(l => ['booked', 'lost'].includes(l.stage)) }
  const list = useMemo(() => sets[tab].filter(l => !q || l.name.toLowerCase().includes(q.toLowerCase()) || l.phone.includes(q)), [sets, tab, q]) // eslint-disable-line
  return (
    <div className="mx-auto max-w-[1300px] p-5 lg:p-8">
      <PageHeader title="My leads" sub="Leads the owner gave you and leads you found yourself" actions={<Button variant="gold" icon={<Plus size={16} />} onClick={() => setAdd(true)}>Add my own lead</Button>} />
      <Tabs value={tab} onChange={setTab} tabs={[{ id: 'all', label: 'Open', count: sets.all.length }, { id: 'assigned', label: 'Assigned to me', count: sets.assigned.length }, { id: 'own', label: 'Added by me', count: sets.own.length }, { id: 'due', label: 'Due by tomorrow', count: sets.due.length }, { id: 'closed', label: 'Booked & lost', count: sets.closed.length }]} />
      <Card className="mt-5" pad={false}>
        <div className="border-b border-line p-4"><div className="flex max-w-sm items-center gap-2 rounded-lg border border-[#DCD8CD] px-3 py-2"><Search size={15} className="text-[#999]" /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Search name or phone" className="w-full bg-transparent text-sm outline-none" /></div></div>
        {list.length ? <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr><th className="th pl-5">Lead</th><th className="th">Source</th><th className="th">Interested in</th><th className="th">Stage</th><th className="th pr-5">Next follow-up</th></tr></thead>
          <tbody>{list.map(l => { const late = l.nextFollowUp && new Date(l.nextFollowUp.at) < new Date(); return (
            <tr key={l.id} className="hover:bg-[#FAF9F6]"><td className="td pl-5"><Link to={`/admin/lead/${l.id}`} className="font-semibold text-brand-700 hover:underline">{l.name}</Link><p className="text-[11px] text-[#999]">{prettyPhone(l.phone)}</p></td><td className="td"><SourceChip source={l.source} ownSource={l.ownSource} />{l.duplicateOf && <p className="mt-1 text-[11px] font-semibold text-[#9A5B05]">Waiting for the owner (duplicate)</p>}</td><td className="td">{l.interest}</td><td className="td"><StageBadge stage={l.stage} /></td><td className={cx('td pr-5 text-xs', late ? 'font-semibold text-[#B23B2E]' : 'text-[#666]')}>{l.nextFollowUp ? `${late ? 'Overdue · ' : ''}${dayLabel(l.nextFollowUp.at)}` : '—'}</td></tr>) })}</tbody></table></div>
          : <Empty title="No leads here" sub={tab === 'own' ? 'Add walk-ins, referrals and calls so the owner can see the business you bring in.' : 'Nothing in this list right now.'} action={tab === 'own' ? <Button variant="gold" onClick={() => setAdd(true)}>Add my own lead</Button> : undefined} />}
      </Card>
      <AddLeadModal open={add} onClose={() => setAdd(false)} />
    </div>
  )
}
