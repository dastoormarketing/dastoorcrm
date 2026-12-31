import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Check, Download, FileText, MessageCircle, Plus, X } from 'lucide-react'
import { Avatar, Badge, Button, Card, Empty, PageHeader, Tabs } from '../../components/ui'
import { useMe, useStore, useUserName } from '../../store/useStore'
import { downloadPlan, openDoc } from '../../lib/docs'
import { ago, fmtDate, pkrShort } from '../../lib/format'

export default function PaymentPlans() {
  const me = useMe()!
  const nav = useNavigate()
  const [params, setParams] = useSearchParams()
  const { plans, approvals, docs, leads, decideApproval, sendChat, toast } = useStore()
  const name = useUserName()
  const tab = (params.get('tab') || 'plans') as 'plans' | 'approvals' | 'originals'
  const mine = me.role === 'agent' ? plans.filter(p => p.createdBy === me.id) : plans
  const pending = approvals.filter(a => a.status === 'pending')
  const originals = docs.filter(d => d.category === 'Payment plan')
  const [busy, setBusy] = useState('')
  const dl = async (id: string) => { const p = plans.find(x => x.id === id)!; setBusy(id); try { await downloadPlan(p) } catch (e: any) { toast(`Could not make the PDF: ${e?.message || 'unknown error'}`, 'err') } finally { setBusy('') } }
  const send = (id: string) => { const p = plans.find(x => x.id === id)!; if (!p.leadId) return toast('This plan is not linked to a CRM lead', 'warn'); sendChat(p.leadId, `Your payment plan for ${p.unitLabel.split(' · ')[0]}`, me.id, { kind: 'pdf', name: `${p.ref}.pdf`, planId: p.id }); toast('Sent on WhatsApp'); nav(`/admin/whatsapp?lead=${p.leadId}`) }
  return (
    <div className="mx-auto max-w-[1300px] p-5 lg:p-8">
      <PageHeader title="Payment plans" sub="Every plan made in the dashboard, plus the original plans from the developers" actions={['owner', 'manager', 'agent'].includes(me.role) && <Link to="/admin/payment-plans/new"><Button variant="gold" icon={<Plus size={16} />}>New payment plan</Button></Link>} />
      <Tabs value={tab} onChange={t => setParams({ tab: t })} tabs={[{ id: 'plans', label: me.role === 'agent' ? 'My plans' : 'All plans', count: mine.length }, ...(me.role === 'owner' ? [{ id: 'approvals' as const, label: 'Awaiting approval', count: pending.length }] : []), { id: 'originals', label: 'Original plan documents', count: originals.length }]} />
      <Card className="mt-5" pad={false}>
        {tab === 'plans' && (mine.length ? (
          <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr><th className="th pl-5">Plan</th><th className="th">Unit</th><th className="th">Client</th><th className="th">Prepared by</th><th className="th text-right">Net price</th><th className="th">Status</th><th className="th pr-5 text-right">Actions</th></tr></thead>
            <tbody>{mine.map(p => <tr key={p.id} className="hover:bg-[#FAF9F6]">
              <td className="td pl-5"><b className="text-brand-700">{p.ref}</b><p className="text-[11px] text-[#999]">{fmtDate(p.createdAt)}</p></td><td className="td">{p.unitLabel}</td>
              <td className="td">{p.leadId ? <Link to={`/admin/lead/${p.leadId}`} className="font-semibold hover:underline">{p.clientName}</Link> : p.clientName}</td>
              <td className="td"><span className="flex items-center gap-2"><Avatar name={name(p.createdBy)} size={22} />{name(p.createdBy)}</span></td><td className="td num text-right">{pkrShort(p.net)}</td>
              <td className="td">{p.status === 'pending' ? <Badge tone="amber">Awaiting approval</Badge> : p.status === 'declined' ? <Badge tone="red">Declined</Badge> : p.opened ? <Badge tone="green">Opened by client</Badge> : <Badge tone="blue">Issued</Badge>}</td>
              <td className="td pr-5"><div className="flex justify-end gap-1.5"><Button size="sm" variant="outline" icon={<Download size={13} />} disabled={p.status !== 'issued' || busy === p.id} onClick={() => dl(p.id)}>{busy === p.id ? '…' : 'PDF'}</Button>{me.role !== 'admin' && <Button size="sm" variant="outline" icon={<MessageCircle size={13} />} disabled={p.status !== 'issued' || !p.leadId} onClick={() => send(p.id)}>Send</Button>}</div></td>
            </tr>)}</tbody></table></div>
        ) : <Empty icon={<FileText size={22} />} title="No payment plans yet" sub="Plans you create are listed here, ready to download again or send." action={<Link to="/admin/payment-plans/new"><Button variant="gold">Create the first plan</Button></Link>} />)}
        {tab === 'approvals' && (pending.length ? <div className="divide-y divide-line">{pending.map(a => { const p = plans.find(x => x.id === a.planId)!; return (
          <div key={a.id} className="flex flex-wrap items-center gap-4 px-5 py-4"><Avatar name={name(a.requestedBy)} size={34} /><div className="min-w-0 flex-1"><p className="text-sm"><b>{name(a.requestedBy)}</b> asks for a discount of <b>PKR {a.discount.toLocaleString('en-PK')}{a.flat ? ' off the total price' : '/sq ft'}</b> on <b>{p?.unitLabel}</b> for {p?.clientName}</p><p className="text-xs text-[#888]">Their limit is PKR {a.limit.toLocaleString('en-PK')}{a.flat ? '' : '/sq ft'} · net price would be {pkrShort(p?.net || 0)} · {ago(a.at)}</p></div><div className="flex gap-2"><Button variant="outline" size="sm" icon={<X size={14} />} onClick={() => { decideApproval(a.id, false, me.id); toast('Discount declined') }}>Decline</Button><Button size="sm" icon={<Check size={14} />} onClick={() => { decideApproval(a.id, true, me.id); toast('Discount approved · the agent can now send the plan') }}>Approve</Button></div></div>) })}</div> : <Empty title="Nothing waiting for approval" sub="When an agent gives a discount above their limit, it appears here." />)}
        {tab === 'originals' && <div className="divide-y divide-line">{originals.map(d => <div key={d.id} className="flex items-center gap-3 px-5 py-3.5"><span className="flex h-9 w-8 items-center justify-center rounded bg-[#F7E9E6] text-[9px] font-bold text-[#B23B2E]">PDF</span><div className="flex-1"><p className="text-sm font-semibold">{d.name}</p><p className="text-xs text-[#999]">{d.size} · uploaded {fmtDate(d.at)}</p></div><Button size="sm" variant="outline" icon={<Download size={13} />} onClick={() => openDoc(d)}>Open</Button></div>)}</div>}
      </Card>
    </div>
  )
}
