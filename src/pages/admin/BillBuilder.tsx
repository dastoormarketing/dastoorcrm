import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { format } from 'date-fns'
import { AlertTriangle, ArrowLeft, CheckCircle2, FileText, Plus, Save, Trash2 } from 'lucide-react'
import { Button, Card, Field, Input, PageHeader, Select, Tabs, Textarea, cx } from '../../components/ui'
import { useMe, useStore } from '../../store/useStore'
import { billTotals, downloadBill, rupeesInWords } from '../../lib/billPdf'
import { n0, normalizePhone, uid } from '../../lib/format'
import { BILL_KINDS, type BillItem, type BillKind } from '../../data/types'

const QUICK = ['Token / booking amount', 'Down payment', 'Instalment', 'Commission', 'Transfer fee', 'Registration fee', 'Possession charges', 'Construction work']
const line = (description = ''): BillItem => ({ id: uid('bi'), description, qty: 1, rate: 0 })

/** Make or edit a bill, invoice, receipt or quotation. Lines are quantity × rate; everything else is calculated. */
export default function BillBuilder() {
  const me = useMe()!
  const nav = useNavigate()
  const [params] = useSearchParams()
  const { bills, leads, saveBill, toast } = useStore()
  const editing = bills.find(b => b.id === params.get('id'))
  const [kind, setKind] = useState<BillKind>(editing?.kind || (BILL_KINDS.find(k => k.toLowerCase() === params.get('kind')) ?? 'Bill'))
  const [date, setDate] = useState(editing ? editing.date.slice(0, 10) : format(new Date(), 'yyyy-MM-dd'))
  const [dueDate, setDueDate] = useState(editing?.dueDate?.slice(0, 10) || '')
  const [client, setClient] = useState({ name: editing?.clientName || '', phone: editing?.clientPhone || '', address: editing?.clientAddress || '' })
  const [subject, setSubject] = useState(editing?.subject || '')
  const [items, setItems] = useState<BillItem[]>(editing?.items.length ? editing.items.map(i => ({ ...i })) : [line()])
  const [discount, setDiscount] = useState(editing?.discount || 0)
  const [paid, setPaid] = useState(editing?.paid || 0)
  const [notes, setNotes] = useState(editing?.notes || '')
  const [busy, setBusy] = useState(false)

  const used = items.filter(i => i.description.trim() || +i.rate > 0)
  const t = useMemo(() => billTotals({ items: used, discount, paid }), [items, discount, paid]) // eslint-disable-line
  const receipt = kind === 'Receipt', quote = kind === 'Quotation'
  const problem = !client.name.trim() ? 'Add the client name.'
    : !used.length ? 'Add at least one line.'
    : used.some(i => !i.description.trim()) ? 'Every line needs a description.'
    : used.some(i => !(+i.qty > 0) || !(+i.rate > 0)) ? 'Every line needs a quantity and a rate.'
    : t.total <= 0 ? 'The discount is as big as the total.'
    : receipt && t.paid <= 0 ? 'Enter the amount received.'
    : !quote && t.paid > t.total ? 'The amount received is more than the total.'
    : ''
  const upd = (id: string, p: Partial<BillItem>) => setItems(items.map(i => i.id === id ? { ...i, ...p } : i))

  const save = async (download: boolean) => {
    if (problem) return toast(problem, 'warn')
    setBusy(true)
    const bill = saveBill({
      id: editing?.id, kind, date: new Date(`${date}T12:00:00`).toISOString(), dueDate: dueDate && !receipt ? new Date(`${dueDate}T12:00:00`).toISOString() : undefined,
      clientName: client.name.trim(), clientPhone: client.phone.trim() ? normalizePhone(client.phone) || client.phone.trim() : undefined, clientAddress: client.address.trim() || undefined,
      subject: subject.trim() || undefined, items: used.map(i => ({ ...i, description: i.description.trim(), qty: +i.qty, rate: Math.round(+i.rate) })),
      discount: t.discount, paid: quote ? 0 : t.paid, notes: notes.trim() || undefined, total: t.total, createdBy: editing?.createdBy || me.id,
    }, me.id)
    try {
      if (download) { await downloadBill(bill); toast(`${bill.ref} saved and downloaded`) } else toast(`${bill.ref} saved`)
    } catch (e: any) {
      toast(`${bill.ref} is saved, but the PDF could not be made (${e?.message || 'unknown error'}). Download it again from Bills.`, 'err')
    } finally { setBusy(false); nav('/admin/bills') }
  }

  return (
    <div className="mx-auto max-w-[1300px] p-5 lg:p-8">
      <Link to="/admin/bills" className="mb-3 inline-flex items-center gap-1.5 text-sm text-[#7b827c] hover:text-brand-700"><ArrowLeft size={15} /> Bills</Link>
      <PageHeader title={editing ? `Edit ${editing.ref}` : 'New bill'} sub="Type the lines. The totals, the balance and the amount in words are worked out for you." />
      <div className="grid gap-5 xl:grid-cols-[1.35fr_.85fr]">
        <div className="space-y-5">
          <Card title="1 · What kind of document">
            <Tabs value={kind} onChange={setKind} tabs={BILL_KINDS.map(k => ({ id: k, label: k }))} />
            {editing && kind !== editing.kind && <p className="mt-2 text-xs text-[#8b8f88]">The number stays {editing.ref}.</p>}
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <Field label="Date"><Input type="date" value={date} onChange={e => setDate(e.target.value)} /></Field>
              {!receipt && <Field label={quote ? 'Valid until (optional)' : 'Due date (optional)'}><Input type="date" value={dueDate} min={date} onChange={e => setDueDate(e.target.value)} /></Field>}
            </div>
          </Card>

          <Card title={receipt ? '2 · Received from' : '2 · Client'}>
            {leads.length > 0 && !editing && <Field label="Client from the CRM (optional)" className="mb-3"><Select value="" onChange={e => { const l = leads.find(x => x.id === e.target.value); if (l) setClient({ name: l.name, phone: l.phone, address: l.city || client.address }) }}><option value="">Choose to fill in the name and number…</option>{leads.filter(l => l.stage !== 'lost').slice(0, 300).map(l => <option key={l.id} value={l.id}>{l.name} · {l.interest}</option>)}</Select></Field>}
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Name"><Input value={client.name} onChange={e => setClient({ ...client, name: e.target.value })} placeholder="Full name or company" className={cx(!client.name.trim() && 'border-gold-500')} /></Field>
              <Field label="Mobile (optional)"><Input value={client.phone} onChange={e => setClient({ ...client, phone: e.target.value })} placeholder="0300 1234567" /></Field>
            </div>
            <Field label="Address (optional)" className="mt-3"><Input value={client.address} onChange={e => setClient({ ...client, address: e.target.value })} /></Field>
            <Field label="Regarding (optional)" className="mt-3" hint="Printed above the lines, e.g. the property this is about."><Input value={subject} onChange={e => setSubject(e.target.value)} placeholder="e.g. Shop 237, Faisal Jewel" /></Field>
          </Card>

          <Card title="3 · Lines">
            <div className="hidden grid-cols-[minmax(0,1fr)_68px_112px_104px_36px] gap-2 px-0.5 pb-1 text-[11px] font-bold uppercase tracking-wide text-[#8b8f88] sm:grid"><span>Description</span><span className="text-right">Qty</span><span className="text-right">Rate (PKR)</span><span className="text-right">Amount</span><span /></div>
            <div className="space-y-2">
              {items.map(i => (
                <div key={i.id} className="grid grid-cols-[84px_minmax(0,1fr)_36px] items-center gap-2 sm:grid-cols-[minmax(0,1fr)_68px_112px_104px_36px]">
                  <Input value={i.description} onChange={e => upd(i.id, { description: e.target.value })} placeholder="What this line is for" className="col-span-3 sm:col-span-1" />
                  <Input type="number" value={i.qty || ''} onChange={e => upd(i.id, { qty: Math.max(0, +e.target.value) })} className="text-right" placeholder="Qty" aria-label="Quantity" />
                  <Input type="number" value={i.rate || ''} onChange={e => upd(i.id, { rate: Math.max(0, +e.target.value) })} className="text-right" placeholder="0" aria-label="Rate" />
                  <span className="num hidden text-right text-sm font-semibold sm:block">{n0((+i.qty || 0) * (+i.rate || 0))}</span>
                  <button onClick={() => setItems(items.length > 1 ? items.filter(x => x.id !== i.id) : [line()])} className="rounded-lg p-2 text-[#999] hover:bg-[#FDF3F1] hover:text-[#B23B2E]" aria-label="Remove line"><Trash2 size={15} /></button>
                </div>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" variant="outline" icon={<Plus size={13} />} onClick={() => setItems([...items, line()])}>Add line</Button>
              {QUICK.map(label => <Button key={label} size="sm" variant="soft" onClick={() => { const empty = items.find(i => !i.description.trim() && !i.rate); setItems(empty ? items.map(i => i.id === empty.id ? { ...i, description: label } : i) : [...items, line(label)]) }}>{label}</Button>)}
            </div>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <Field label="Discount (PKR, optional)"><Input type="number" value={discount || ''} onChange={e => setDiscount(Math.max(0, +e.target.value))} /></Field>
              {!quote && <Field label={receipt ? 'Amount received (PKR)' : 'Already received (PKR, optional)'} hint={<button type="button" onClick={() => setPaid(t.total)} className="font-semibold text-gold-700 hover:underline">Full amount · {n0(t.total)}</button>}><Input type="number" value={paid || ''} onChange={e => setPaid(Math.max(0, +e.target.value))} className={cx(receipt && !paid && 'border-gold-500')} /></Field>}
            </div>
            <Field label="Notes (optional)" className="mt-3" hint="Printed at the bottom: payment method, bank account, cheque number, terms."><Textarea value={notes} onChange={e => setNotes(e.target.value)} placeholder="e.g. Received by cheque no. 004512, Meezan Bank" /></Field>
          </Card>
        </div>

        <div className="space-y-4 xl:sticky xl:top-4 xl:self-start">
          <div className="rounded-xl bg-gradient-to-br from-brand-700 to-brand-600 p-5 text-[#e6ede7] shadow-card">
            <div className="mb-3 flex items-center justify-between"><h3 className="font-bold text-white">{kind}</h3><span className="text-xs text-[#a9c0ae]">PKR</span></div>
            {used.length === 0 ? <p className="py-6 text-center text-sm text-[#a9c0ae]">Add a line and the totals appear here.</p> : <>
              {used.map((i, k) => <div key={i.id} className="flex justify-between gap-3 border-b border-white/10 py-1.5 text-[13px]"><span className="min-w-0 truncate">{i.description || 'Line'}{+i.qty !== 1 ? ` × ${n0(+i.qty)}` : ''}</span><span className="num flex-none">{n0(t.lines[k])}</span></div>)}
              {([['Subtotal', t.subtotal], ...(t.discount ? [['Discount', -t.discount]] : []), ['Total', t.total, true], ...(!quote && (t.paid || receipt) ? [[receipt ? 'Amount received' : 'Received', t.paid], [t.balance < 0 ? 'Overpaid' : 'Balance due', Math.abs(t.balance), true]] : [])] as [string, number, boolean?][]).map(([l, v, b]) => (
                <div key={l} className={cx('flex justify-between border-b border-white/10 py-1.5 text-[13px]', b && 'font-bold text-white')}><span>{l}</span><span className="num">{n0(v)}</span></div>
              ))}
              <p className="mt-3 text-xs text-[#c7d6cb]">Rupees {rupeesInWords(receipt ? t.paid : t.total)} only.</p>
            </>}
          </div>
          <div className={cx('flex gap-2.5 rounded-xl border px-4 py-3 text-[13px]', !problem ? 'border-[#cfe5d4] bg-[#EEF6EF] text-[#1F6B37]' : 'border-[#F0CFC9] bg-[#FDF3F1] text-[#A2271B]')}>{!problem ? <CheckCircle2 size={17} className="mt-0.5 flex-none" /> : <AlertTriangle size={17} className="mt-0.5 flex-none" />}<div><b>{!problem ? 'Ready' : 'Not ready yet'}</b><p className="opacity-90">{problem || `${used.length} line${used.length > 1 ? 's' : ''} add up to PKR ${n0(t.total)}.`}</p></div></div>
          <div className="flex flex-wrap gap-2 [&>button]:flex-1">
            <Button variant="gold" size="lg" className="flex-1" disabled={!!problem || busy} onClick={() => save(true)} icon={<FileText size={17} />}>{busy ? 'Building PDF…' : 'Save and download PDF'}</Button>
            <Button variant="outline" size="lg" disabled={!!problem || busy} onClick={() => save(false)} icon={<Save size={17} />}>Save</Button>
          </div>
          <p className="text-center text-xs text-[#8b8f88]">Saved documents stay in Bills, where they can be downloaded again or corrected.</p>
        </div>
      </div>
    </div>
  )
}
