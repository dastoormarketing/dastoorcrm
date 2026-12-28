import { useEffect, useState } from 'react'
import { format } from 'date-fns'
import { Paperclip, X } from 'lucide-react'
import { Button, Field, Input, Modal, Select, cx } from './ui'
import { n0, uid } from '../lib/format'
import { storeUploadedFile } from '../lib/docs'
import { LIVE } from '../lib/supabase'

export type ExpenseDraft = { id?: string; projectId?: string; date: string; category: string; description: string; vendor?: string; amount: number; paidVia: 'Cash' | 'Bank' | 'Cheque'; receiptId?: string }

/** One form for both site and office spending. */
export default function ExpenseModal({ open, onClose, onSave, initial, categories, projects, title, withVendor }: {
  open: boolean; onClose: () => void; onSave: (e: ExpenseDraft, another: boolean) => void; initial?: Partial<ExpenseDraft>
  categories: readonly string[]; projects?: { id: string; name: string }[]; title: string; withVendor?: boolean
}) {
  const blank = (): ExpenseDraft => ({ date: format(new Date(), 'yyyy-MM-dd'), category: categories[0], description: '', vendor: '', amount: 0, paidVia: 'Cash', projectId: projects?.[0]?.id, ...initial, ...(initial?.date ? { date: format(new Date(initial.date), 'yyyy-MM-dd') } : {}) })
  const [f, setF] = useState<ExpenseDraft>(blank())
  const [amountText, setAmountText] = useState('')
  const [err, setErr] = useState('')
  const [receipt, setReceipt] = useState<string>('')
  useEffect(() => { if (open) { const b = blank(); setF(b); setAmountText(b.amount ? n0(b.amount) : ''); setErr(''); setReceipt('') } }, [open]) // eslint-disable-line
  const [busy, setBusy] = useState(false)
  const submit = async (another: boolean) => {
    if (busy) return
    const amount = +amountText.replace(/[^\d]/g, '')
    if (projects && !f.projectId) return setErr('Choose the project.')
    if (!amount) return setErr('Enter the amount.')
    if (!f.description.trim()) return setErr('Write what the money was spent on.')
    if (new Date(f.date) > new Date()) return setErr('The date cannot be in the future.')
    let receiptId: string | undefined
    if (receipt) { receiptId = uid('rc'); setBusy(true); const ok = await storeUploadedFile(receiptId, receipt); setBusy(false); if (!ok) receiptId = undefined }
    const at = new Date(`${f.date}T12:00:00`) // the chosen calendar day, whatever the time zone
    onSave({ ...f, amount, description: f.description.trim(), date: at.toISOString(), receiptId: receiptId || f.receiptId }, another)
    if (another) { setF({ ...f, description: '', vendor: '', amount: 0 }); setAmountText(''); setReceipt(''); setErr('') }
  }
  const pick = (file?: File) => { if (!file) return; if (file.size > (LIVE ? 10_000_000 : 1_500_000)) return setErr(`Receipt photo is too large (max ${LIVE ? 10 : 1.5} MB).`); const r = new FileReader(); r.onload = () => setReceipt(r.result as string); r.readAsDataURL(file) }
  return (
    <Modal open={open} onClose={onClose} title={title} width={520} footer={<>{!f.id && <Button variant="outline" disabled={busy} onClick={() => submit(true)}>Save &amp; add another</Button>}<Button disabled={busy} onClick={() => submit(false)}>{busy ? 'Uploading receipt…' : f.id ? 'Save changes' : 'Save'}</Button></>}>
      <div className="space-y-3.5">
        {projects && <Field label="Project"><Select value={f.projectId} onChange={e => setF({ ...f, projectId: e.target.value })}>{projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Date"><Input type="date" value={f.date} max={format(new Date(), 'yyyy-MM-dd')} onChange={e => setF({ ...f, date: e.target.value })} /></Field>
          <Field label="Amount (PKR)"><Input value={amountText} onChange={e => { const d = e.target.value.replace(/[^\d]/g, ''); setAmountText(d ? Number(d).toLocaleString('en-PK') : '') }} placeholder="0" inputMode="numeric" className="text-lg font-bold" autoFocus /></Field>
        </div>
        <Field label="Category"><div className="flex flex-wrap gap-1.5">{[...categories, ...(f.category && !categories.includes(f.category) ? [f.category] : [])].map(c => <button type="button" key={c} onClick={() => setF({ ...f, category: c })} className={cx('rounded-full border px-3 py-1.5 text-xs font-semibold transition', f.category === c ? 'border-brand-700 bg-brand-700 text-white' : 'border-[#E2DED4] text-[#555] hover:border-brand-300')}>{c}</button>)}</div></Field>
        <Field label="What was it for?"><Input value={f.description} onChange={e => setF({ ...f, description: e.target.value })} placeholder={withVendor ? 'e.g. Cement 400 bags' : 'e.g. Tea and biscuits'} /></Field>
        <div className="grid gap-3 sm:grid-cols-2">
          {withVendor && <Field label="Paid to (vendor)"><Input value={f.vendor} onChange={e => setF({ ...f, vendor: e.target.value })} placeholder="e.g. Bestway dealer" /></Field>}
          <Field label="Paid by"><div className="flex gap-1.5">{(['Cash', 'Bank', 'Cheque'] as const).map(p => <button type="button" key={p} onClick={() => setF({ ...f, paidVia: p })} className={cx('flex-1 rounded-lg border px-2 py-2 text-xs font-semibold', f.paidVia === p ? 'border-brand-700 bg-brand-50 text-brand-700' : 'border-line text-[#666]')}>{p}</button>)}</div></Field>
        </div>
        <div>
          {receipt ? <div className="flex items-center gap-3 rounded-lg border border-line p-2"><img src={receipt} alt="Receipt" className="h-12 w-12 rounded object-cover" /><span className="flex-1 text-xs text-[#666]">Receipt attached</span><button onClick={() => setReceipt('')} aria-label="Remove receipt"><X size={15} className="text-[#999]" /></button></div>
            : <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-[#d8d3c6] px-3 py-2.5 text-xs font-semibold text-[#6d746e] hover:bg-[#FAF9F6]"><Paperclip size={14} /> Attach a photo of the receipt (optional)<input type="file" accept="image/*" capture="environment" className="hidden" onChange={e => pick(e.target.files?.[0])} /></label>}
        </div>
        {err && <p className="text-sm font-medium text-[#A2271B]">{err}</p>}
      </div>
    </Modal>
  )
}
