import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Download, Pencil, Plus, ReceiptText, Search, Trash2 } from 'lucide-react'
import { Badge, Button, Card, Confirm, Empty, PageHeader, Stat, Tabs } from '../../components/ui'
import { useMe, useStore, useUserName } from '../../store/useStore'
import { billTotals, downloadBill } from '../../lib/billPdf'
import { fmtDate, pkr, pkrShort } from '../../lib/format'
import { BILL_KINDS, type Bill, type BillKind } from '../../data/types'

/** Every bill, invoice, receipt and quotation made in the dashboard. */
export default function Bills() {
  const me = useMe()!
  const nav = useNavigate()
  const { bills, deleteBill, toast } = useStore()
  const name = useUserName()
  const [kind, setKind] = useState<'' | BillKind>(''); const [q, setQ] = useState('')
  const [busy, setBusy] = useState(''); const [del, setDel] = useState<Bill | null>(null)
  const t = q.trim().toLowerCase()
  const list = bills.filter(b => (!kind || b.kind === kind) && (!t || `${b.ref} ${b.clientName} ${b.subject || ''} ${b.clientPhone || ''}`.toLowerCase().includes(t)))
  // money still to come: bills and invoices only (a quotation is not owed, a receipt is already paid)
  const owed = bills.filter(b => b.kind === 'Bill' || b.kind === 'Invoice').reduce((s, b) => s + Math.max(0, billTotals(b).balance), 0)
  const received = bills.filter(b => b.kind !== 'Quotation').reduce((s, b) => s + billTotals(b).paid, 0)
  const dl = async (b: Bill) => { setBusy(b.id); try { await downloadBill(b) } catch (e: any) { toast(`Could not make the PDF: ${e?.message || 'unknown error'}`, 'err') } finally { setBusy('') } }
  const status = (b: Bill) => {
    const s = billTotals(b)
    if (b.kind === 'Quotation') return <Badge>Quotation</Badge>
    if (b.kind === 'Receipt') return <Badge tone="green">Received {pkrShort(s.paid)}</Badge>
    return s.balance <= 0 ? <Badge tone="green">Paid</Badge> : s.paid > 0 ? <Badge tone="amber">{pkrShort(s.balance)} due</Badge> : <Badge tone="red">Unpaid</Badge>
  }
  return (
    <div className="mx-auto max-w-[1300px] p-5 lg:p-8">
      <PageHeader title="Bills" sub="Bills, invoices, receipts and quotations with the Dastoor letterhead, ready as a PDF" actions={<Link to="/admin/bills/new"><Button variant="gold" icon={<Plus size={16} />}>New bill</Button></Link>} />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Documents made" value={bills.length} sub={BILL_KINDS.map(k => `${bills.filter(b => b.kind === k).length} ${k.toLowerCase()}s`).join(' · ')} icon={<ReceiptText size={16} />} />
        <Stat label="Still to receive" value={pkrShort(owed)} sub="Unpaid part of bills and invoices" tone={owed > 0 ? 'down' : 'neutral'} />
        <Stat label="Received" value={pkrShort(received)} sub="Recorded on bills, invoices and receipts" tone="up" />
        <Stat label="This month" value={bills.filter(b => b.date.slice(0, 7) === new Date().toISOString().slice(0, 7)).length} sub="Documents dated this month" />
      </div>
      <div className="mt-5"><Tabs value={kind} onChange={setKind} tabs={[{ id: '' as const, label: 'All', count: bills.length }, ...BILL_KINDS.map(k => ({ id: k, label: `${k}s`, count: bills.filter(b => b.kind === k).length }))]} /></div>
      <Card className="mt-5" pad={false}>
        <div className="border-b border-line p-4"><div className="flex max-w-md items-center gap-2 rounded-lg border border-[#DCD8CD] px-3 py-2"><Search size={15} className="text-[#999]" /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Client, number or subject" className="w-full bg-transparent text-sm outline-none" /></div></div>
        {list.length ? (
          <div className="overflow-x-auto"><table className="w-full text-sm">
            <thead><tr><th className="th pl-5">Number</th><th className="th">Client</th><th className="th">For</th><th className="th">Made by</th><th className="th text-right">Total</th><th className="th">Status</th><th className="th pr-5 text-right">Actions</th></tr></thead>
            <tbody>{list.map(b => (
              <tr key={b.id} className="hover:bg-[#FAF9F6]">
                <td className="td pl-5"><b className="text-brand-700">{b.ref}</b><p className="text-[11px] text-[#999]">{b.kind} · {fmtDate(b.date)}</p></td>
                <td className="td font-semibold">{b.clientName}</td>
                <td className="td max-w-[280px] truncate text-[#666]">{b.subject || b.items[0]?.description || ''}{!b.subject && b.items.length > 1 ? ` +${b.items.length - 1} more` : ''}</td>
                <td className="td text-[#666]">{name(b.createdBy)}</td>
                <td className="td num text-right font-semibold">{pkr(billTotals(b).total)}</td>
                <td className="td">{status(b)}</td>
                <td className="td pr-5"><div className="flex justify-end gap-1.5">
                  <Button size="sm" variant="outline" icon={<Download size={13} />} disabled={busy === b.id} onClick={() => dl(b)}>{busy === b.id ? '…' : 'PDF'}</Button>
                  <Button size="sm" variant="outline" icon={<Pencil size={13} />} onClick={() => nav(`/admin/bills/new?id=${b.id}`)}>Edit</Button>
                  {(me.role === 'owner' || b.createdBy === me.id) && <button onClick={() => setDel(b)} className="rounded-lg p-1.5 text-[#999] hover:bg-[#FDF3F1] hover:text-[#B23B2E]" aria-label="Delete"><Trash2 size={15} /></button>}
                </div></td>
              </tr>
            ))}</tbody>
          </table></div>
        ) : <Empty icon={<ReceiptText size={22} />} title={bills.length ? 'Nothing matches' : 'No bills yet'} sub={bills.length ? 'Change the search or the tab.' : 'Make a bill, invoice, receipt or quotation: type the lines and the totals are worked out for you.'} action={!bills.length ? <Link to="/admin/bills/new"><Button variant="gold">Make the first bill</Button></Link> : undefined} />}
      </Card>
      <Confirm open={!!del} onClose={() => setDel(null)} danger title="Delete this document?" confirmLabel="Delete" body={del && <>Delete <b>{del.ref}</b> for {del.clientName} ({pkr(del.total)})? PDFs already downloaded are not affected.</>} onConfirm={() => { deleteBill(del!.id, me.id); toast(`${del!.ref} deleted`) }} />
    </div>
  )
}
