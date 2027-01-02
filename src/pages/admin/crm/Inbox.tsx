import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Download, Filter, Plus, Search, Workflow, Zap, AlertTriangle } from 'lucide-react'
import { Avatar, Badge, Button, Card, Empty, Modal, PageHeader, Select, SourceChip, StageBadge, Tabs, cx } from '../../../components/ui'
import AddLeadModal from '../../../components/AddLeadModal'
import { useMe, useProjects, useStore, useUserName } from '../../../store/useStore'
import { ago, downloadCSV, maskPhone, prettyPhone } from '../../../lib/format'
import { SOURCE_LABEL, STAGE_LABEL, type LeadSource } from '../../../data/types'
import { LIVE } from '../../../lib/supabase'

type View = 'unassigned' | 'all' | 'own' | 'duplicates' | 'overdue'

export default function Inbox() {
  const me = useMe()!
  const projects = useProjects()
  const nav = useNavigate()
  const [params, setParams] = useSearchParams()
  const view = (params.get('view') || 'unassigned') as View
  const { leads, users, tasks, rules, assignLeads, simulateIncomingLead, resolveDuplicate, toast } = useStore()
  const name = useUserName()
  const [sel, setSel] = useState<string[]>([])
  const [to, setTo] = useState('')
  const [q, setQ] = useState(''); const [src, setSrc] = useState<'' | LeadSource>(''); const [proj, setProj] = useState('')
  const [add, setAdd] = useState(false)
  const [dupFor, setDupFor] = useState<string | null>(null)
  const agents = users.filter(u => u.role === 'agent' && u.active)
  const openCount = (id: string) => leads.filter(l => l.assignedTo === id && !['booked', 'lost'].includes(l.stage)).length
  const overdueIds = new Set(tasks.filter(t => !t.done && new Date(t.due) < new Date() && t.leadId).map(t => t.leadId!))
  const sets: Record<View, typeof leads> = {
    unassigned: leads.filter(l => !l.assignedTo && !l.duplicateOf && l.stage !== 'lost'),
    all: leads, own: leads.filter(l => l.source === 'own'), duplicates: leads.filter(l => l.duplicateOf),
    overdue: leads.filter(l => overdueIds.has(l.id) && !['booked', 'lost'].includes(l.stage)),
  }
  const list = useMemo(() => sets[view].filter(l => (!src || l.source === src) && (!proj || l.projectId === proj) && (!q || l.name.toLowerCase().includes(q.toLowerCase()) || l.phone.includes(q.replace(/\D/g, '') || '¤'))), [sets, view, src, proj, q]) // eslint-disable-line
  const toggle = (id: string) => setSel(s => s.includes(id) ? s.filter(x => x !== id) : [...s, id])
  const allSel = list.length > 0 && list.every(l => sel.includes(l.id))
  const assign = (ids: string[], uid: string) => { if (!uid) return toast('Choose an agent first', 'warn'); assignLeads(ids, uid, me.id); setSel([]); toast(`${ids.length} lead${ids.length > 1 ? 's' : ''} assigned to ${name(uid)} · they have been notified`) }
  const simulate = () => { const l = simulateIncomingLead(); toast(l.assignedTo ? `New ${SOURCE_LABEL[l.source]} lead · auto-assigned to ${name(l.assignedTo)}` : `New ${SOURCE_LABEL[l.source]} lead in the inbox`) }
  const dupLead = leads.find(l => l.id === dupFor); const dupOrig = leads.find(l => l.id === dupLead?.duplicateOf)
  const exportCsv = () => downloadCSV('leads.csv', [['Name', 'Phone', 'Source', 'Campaign', 'Project', 'Interest', 'Budget', 'Stage', 'Assigned to', 'Received'], ...list.map(l => [l.name, prettyPhone(l.phone), SOURCE_LABEL[l.source], l.campaign, projects.find(p => p.id === l.projectId)?.name || '', l.interest, l.budget, STAGE_LABEL[l.stage], l.assignedTo ? name(l.assignedTo) : '', new Date(l.createdAt).toLocaleString()])])
  return (
    <div className="mx-auto max-w-[1400px] p-5 lg:p-8">
      <PageHeader title="Lead inbox" sub="Every lead from Facebook, Instagram, WhatsApp, property portals and the team, in one place" actions={<>
        {!LIVE && <Button variant="outline" icon={<Zap size={15} />} onClick={simulate} title="Shows what happens when a Meta lead arrives">Test: incoming lead</Button>}
        {me.role === 'owner' && <Button variant="outline" icon={<Download size={15} />} onClick={exportCsv}>Export</Button>}
        <Button icon={<Plus size={15} />} onClick={() => setAdd(true)}>Add lead</Button></>} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Tabs value={view} onChange={v => { setParams({ view: v }); setSel([]) }} tabs={[{ id: 'unassigned', label: 'Unassigned', count: sets.unassigned.length }, { id: 'all', label: 'All leads', count: leads.length }, { id: 'own', label: 'Agent-sourced', count: sets.own.length }, { id: 'duplicates', label: 'Possible duplicates', count: sets.duplicates.length }, { id: 'overdue', label: 'Overdue', count: sets.overdue.length }]} />
        <span className="ml-auto flex items-center gap-3 text-xs text-[#6d746e]">{LIVE ? <span className="flex items-center gap-1.5" title="Facebook, Instagram and website leads arrive through /api/leads"><i className="h-2 w-2 rounded-full bg-[#2E9A57]" />Live · new leads appear here instantly</span> : <><span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-[#2E9A57]" />Meta connected (demo)</span><span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-[#2E9A57]" />WhatsApp connected (demo)</span></>}<Link to="/admin/rules" className="flex items-center gap-1 font-semibold text-gold-700 hover:underline"><Workflow size={13} />{rules.filter(r => r.on).length} rules on</Link></span>
      </div>
      {sel.length > 0 && (
        <div className="animate-pop mb-3 flex flex-wrap items-center gap-3 rounded-xl bg-brand-700 px-4 py-3 text-sm text-white">
          <b>{sel.length} selected</b><span className="opacity-70">Assign to</span>
          <select value={to} onChange={e => setTo(e.target.value)} className="rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-brand-700 outline-none"><option value="">Choose agent…</option>{agents.map(a => <option key={a.id} value={a.id}>{a.name} · {openCount(a.id)} open{a.onDuty ? '' : ' · off duty'}</option>)}</select>
          <Button variant="gold" size="sm" onClick={() => assign(sel, to)}>Assign &amp; notify</Button>
          <button onClick={() => setSel([])} className="ml-auto text-xs opacity-80 hover:opacity-100">Clear selection</button>
        </div>
      )}
      <Card pad={false}>
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-4">
          <div className="flex min-w-[220px] flex-1 items-center gap-2 rounded-lg border border-[#DCD8CD] px-3 py-2"><Search size={15} className="text-[#999]" /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Name or phone" className="w-full bg-transparent text-sm outline-none" /></div>
          <Filter size={15} className="text-[#999]" />
          <Select value={src} onChange={e => setSrc(e.target.value as any)} className="w-auto min-w-0 flex-1 sm:flex-none"><option value="">All sources</option>{(Object.keys(SOURCE_LABEL) as LeadSource[]).map(s => <option key={s} value={s}>{SOURCE_LABEL[s]}</option>)}</Select>
          <Select value={proj} onChange={e => setProj(e.target.value)} className="w-auto min-w-0 flex-1 sm:flex-none"><option value="">All projects</option>{projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>
        </div>
        {list.length === 0 ? <Empty title={view === 'unassigned' ? 'Inbox zero' : 'No leads here'} sub={view === 'unassigned' ? 'Every lead has an owner. New Meta and WhatsApp leads will appear here.' : 'Try another filter.'} action={view === 'unassigned' && !LIVE ? <Button variant="outline" icon={<Zap size={15} />} onClick={simulate}>Test an incoming lead</Button> : undefined} /> : (
          <div className="overflow-x-auto"><table className="w-full text-sm">
            <thead><tr><th className="th w-10 pl-5"><input type="checkbox" checked={allSel} onChange={() => setSel(allSel ? [] : list.map(l => l.id))} className="accent-[#1E3A24]" aria-label="Select all" /></th><th className="th">Lead</th><th className="th">Source &amp; campaign</th><th className="th">Interested in</th><th className="th">Budget</th><th className="th">Received</th><th className="th">Stage</th><th className="th pr-5">Owner</th></tr></thead>
            <tbody>{list.slice(0, 200).map(l => (
              <tr key={l.id} className={cx('hover:bg-[#FAF9F6]', sel.includes(l.id) && 'bg-gold-50')}>
                <td className="td pl-5"><input type="checkbox" checked={sel.includes(l.id)} onChange={() => toggle(l.id)} className="accent-[#1E3A24]" aria-label={`Select ${l.name}`} /></td>
                <td className="td"><Link to={`/admin/lead/${l.id}`} className="font-semibold text-brand-700 hover:underline">{l.name}</Link>{l.hot && <Badge tone="gold" className="ml-1.5">Hot</Badge>}<p className="text-[11px] text-[#999]">{me.role === 'owner' ? prettyPhone(l.phone) : maskPhone(l.phone)}</p></td>
                <td className="td"><SourceChip source={l.source} ownSource={l.ownSource} /><p className="mt-0.5 text-[11px] text-[#999]">{l.campaign}</p></td>
                <td className="td">{l.interest}<p className="text-[11px] text-[#999]">{projects.find(p => p.id === l.projectId)?.name}</p></td>
                <td className="td whitespace-nowrap">{l.budget || '—'}</td>
                <td className={cx('td whitespace-nowrap', !l.assignedTo && Date.now() - +new Date(l.createdAt) > 15 * 60000 ? 'font-semibold text-[#B23B2E]' : 'text-[#666]')}>{ago(l.createdAt)}</td>
                <td className="td"><StageBadge stage={l.stage} /></td>
                <td className="td pr-5">{l.duplicateOf ? <Button size="sm" variant="outline" icon={<AlertTriangle size={13} />} onClick={() => setDupFor(l.id)}>Resolve</Button> : l.assignedTo ? <span className="flex items-center gap-1.5 whitespace-nowrap"><Avatar user={users.find(u => u.id === l.assignedTo)} size={22} />{name(l.assignedTo)}</span> : <select defaultValue="" onChange={e => assign([l.id], e.target.value)} className="rounded-lg border border-[#DCD8CD] px-2 py-1 text-xs font-semibold text-brand-700 outline-none"><option value="" disabled>Assign…</option>{agents.map(a => <option key={a.id} value={a.id}>{a.name} ({openCount(a.id)})</option>)}</select>}</td>
              </tr>
            ))}</tbody></table>
            {list.length > 200 && <p className="border-t border-line px-5 py-3 text-xs text-[#999]">Showing the newest 200. Use search or filters to find older leads.</p>}
          </div>
        )}
      </Card>
      <AddLeadModal open={add} onClose={() => setAdd(false)} />
      <Modal open={!!dupLead} onClose={() => setDupFor(null)} title="Who keeps this client?" width={520}>
        {dupLead && <div className="space-y-4 text-sm">
          <p className="text-[#4d564f]"><b>{name(dupLead.addedBy)}</b> added <b>{dupLead.name}</b> ({prettyPhone(dupLead.phone)}) on {new Date(dupLead.createdAt).toLocaleDateString()}. The same number is already in the CRM{dupOrig ? <> as <Link className="font-semibold text-gold-700 hover:underline" to={`/admin/lead/${dupOrig.id}`}>{dupOrig.name}</Link>, from {SOURCE_LABEL[dupOrig.source]} on {new Date(dupOrig.createdAt).toLocaleDateString()}, assigned to <b>{dupOrig.assignedTo ? name(dupOrig.assignedTo) : 'nobody'}</b></> : ''}.</p>
          <p className="text-[#4d564f]">Choose who keeps the client. The two records are merged into one, with the full history.</p>
          <div className="grid gap-2">{[...new Set([dupOrig?.assignedTo, dupLead.addedBy].filter(Boolean) as string[])].map(u => <button key={u} onClick={() => { resolveDuplicate(dupLead.id, u, me.id); setDupFor(null); toast(`Client kept with ${name(u)}`); nav(`/admin/lead/${dupOrig?.id || dupLead.id}`) }} className="flex items-center gap-3 rounded-xl border border-line px-4 py-3 text-left hover:border-gold-400 hover:bg-gold-50"><Avatar user={users.find(x => x.id === u)} size={30} /><span><b>Keep with {name(u)}</b><span className="block text-xs text-[#888]">{u === dupLead.addedBy ? 'The agent who added it now' : 'The agent who had it first'}</span></span></button>)}</div>
        </div>}
      </Modal>
    </div>
  )
}
