import { useRef, useState } from 'react'
import { Download, FileSpreadsheet, Upload } from 'lucide-react'
import { Button, Modal } from './ui'
import { parseCsv, readAmount, readDate } from '../lib/csv'
import { downloadCSV, fmtDate, pkr } from '../lib/format'

export type ImportedExpense = { date: string; category: string; description: string; vendor: string; amount: number; paidVia: 'Cash' | 'Bank' | 'Cheque' }
type Preview = { rows: ImportedExpense[]; skipped: { line: number; why: string }[]; misc: number }

const col = (head: string[], ...names: string[]) => head.findIndex(h => names.some(n => h === n || h.startsWith(n)))

/**
 * Bulk entry of old spending from a spreadsheet saved as CSV (Excel: File → Save as → CSV).
 * Columns: Date, Category, Description, Amount, and optionally Paid by and Vendor.
 */
export default function ExpenseImport({ open, onClose, title, categories, withVendor, onImport, fileName }: {
  open: boolean; onClose: () => void; title: string; categories: readonly string[]; withVendor?: boolean
  onImport: (rows: ImportedExpense[]) => void; fileName: string
}) {
  const fileIn = useRef<HTMLInputElement>(null)
  const [pv, setPv] = useState<Preview | null>(null)
  const [err, setErr] = useState('')
  const close = () => { setPv(null); setErr(''); onClose() }
  const template = () => downloadCSV(`${fileName}-template.csv`, [
    ['Date', 'Category', 'Description', ...(withVendor ? ['Vendor'] : []), 'Amount', 'Paid by'],
    ['15/03/2019', categories[0], withVendor ? 'Cement 400 bags' : 'Office rent March 2019', ...(withVendor ? ['Bestway dealer'] : []), '125000', 'Cash'],
    ['2019-03-16', categories[1] || categories[0], withVendor ? 'Steel 2 tons' : 'Staff salaries', ...(withVendor ? ['Local supplier'] : []), '90,000', 'Bank'],
  ])
  const read = (file?: File) => {
    if (!file) return
    setErr(''); setPv(null)
    file.text().then(text => {
      const all = parseCsv(text).filter(r => r.some(c => c.trim()))
      const head = (all.shift() || []).map(h => h.trim().toLowerCase())
      const cDate = col(head, 'date'), cCat = col(head, 'category', 'type', 'head'), cDesc = col(head, 'description', 'details', 'detail', 'item', 'for'), cAmt = col(head, 'amount', 'total', 'pkr', 'rs')
      const cVia = col(head, 'paid by', 'paid via', 'payment', 'mode'), cVen = col(head, 'vendor', 'paid to', 'supplier', 'party')
      if (cDate < 0 || cAmt < 0) return setErr('The file needs at least a "Date" and an "Amount" column in the first row. Download the template to see the layout.')
      const today = new Date().toISOString().slice(0, 10)
      const lower = categories.map(c => c.toLowerCase())
      const rows: ImportedExpense[] = []; const skipped: Preview['skipped'] = []; let misc = 0
      all.forEach((r, i) => {
        const line = i + 2
        const date = readDate(r[cDate] || '')
        const amount = readAmount(r[cAmt] || '')
        if (!date) return skipped.push({ line, why: `date "${r[cDate] || ''}" not recognised` })
        if (date > today) return skipped.push({ line, why: `date ${date} is in the future` })
        if (!amount) return skipped.push({ line, why: 'no amount' })
        const rawCat = cCat >= 0 ? (r[cCat] || '').trim() : ''
        let k = lower.indexOf(rawCat.toLowerCase())
        if (k < 0 && rawCat) k = lower.findIndex(c => c.startsWith(rawCat.toLowerCase()) || rawCat.toLowerCase().startsWith(c.split(' ')[0]))
        const category = k >= 0 ? categories[k] : (categories.includes('Misc') ? 'Misc' : categories[categories.length - 1])
        if (k < 0) misc++
        const desc = (cDesc >= 0 ? r[cDesc] : '')?.trim() || ''
        const via = (cVia >= 0 ? r[cVia] : '').trim().toLowerCase()
        rows.push({
          date, amount, category,
          description: (desc || (k < 0 && rawCat ? rawCat : '') || category).slice(0, 200) + (k < 0 && rawCat && desc ? ` (${rawCat})` : ''),
          vendor: cVen >= 0 ? (r[cVen] || '').trim().slice(0, 120) : '',
          paidVia: via.startsWith('bank') || via.includes('transfer') || via.includes('online') ? 'Bank' : via.startsWith('cheq') || via.startsWith('check') ? 'Cheque' : 'Cash',
        })
      })
      if (!rows.length && !skipped.length) return setErr('The file has no rows under the header.')
      setPv({ rows, skipped, misc })
    })
    if (fileIn.current) fileIn.current.value = ''
  }
  const total = pv?.rows.reduce((s, r) => s + r.amount, 0) || 0
  const dates = pv?.rows.map(r => r.date).sort() || []
  return (
    <Modal open={open} onClose={close} title={title} width={560}
      footer={<><Button variant="outline" onClick={close}>Cancel</Button><Button disabled={!pv?.rows.length} onClick={() => { onImport(pv!.rows); close() }}>Add {pv?.rows.length || 0} entries</Button></>}>
      <div className="space-y-3 text-sm">
        <p className="text-[#555]">Add years of old spending in one go. In Excel or Google Sheets, put one expense per row with the columns <b>Date</b>, <b>Category</b>, <b>Description</b>{withVendor && <>, <b>Vendor</b></>}, <b>Amount</b> and <b>Paid by</b>, then save it as <b>CSV</b> and choose it here.</p>
        <p className="text-xs text-[#888]">Dates like 25/03/2019, 2019-03-25 or 25 Mar 2019 all work (day first). Categories: {categories.join(', ')}. Any other category goes under {categories.includes('Misc') ? 'Misc' : categories[categories.length - 1]} with the original word kept in the description.</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" icon={<Download size={14} />} onClick={template}>Download template</Button>
          <Button icon={<Upload size={14} />} onClick={() => fileIn.current?.click()}>Choose CSV file</Button>
          <input ref={fileIn} type="file" accept=".csv,text/csv" className="hidden" onChange={e => read(e.target.files?.[0])} />
        </div>
        {err && <p className="rounded-lg bg-[#FDF3F1] px-3 py-2 text-[#A2271B]">{err}</p>}
        {pv && <div className="space-y-2 rounded-lg border border-line p-3">
          <p className="flex items-center gap-2"><FileSpreadsheet size={16} className="text-brand-700" /><b>{pv.rows.length}</b> entries ready · <b>{pkr(total)}</b>{dates.length > 0 && <span className="text-[#888]">· {fmtDate(dates[0])} to {fmtDate(dates[dates.length - 1])}</span>}</p>
          {pv.misc > 0 && <p className="text-xs text-[#7a4a05]">{pv.misc} rows had a category that is not on the list and will be saved under {categories.includes('Misc') ? 'Misc' : categories[categories.length - 1]}.</p>}
          {pv.skipped.length > 0 && <div className="rounded-lg bg-[#FDF3F1] px-3 py-2 text-xs text-[#A2271B]"><b>{pv.skipped.length} rows will be skipped:</b> {pv.skipped.slice(0, 6).map(s => `row ${s.line} (${s.why})`).join('; ')}{pv.skipped.length > 6 ? '…' : ''}</div>}
          {pv.rows.length > 0 && <div className="max-h-40 overflow-y-auto text-xs scroll-thin"><table className="w-full"><tbody>{pv.rows.slice(0, 8).map((r, i) => <tr key={i} className="border-b border-[#F2EFE8]"><td className="py-1 pr-2 text-[#888]">{fmtDate(r.date)}</td><td className="pr-2">{r.category}</td><td className="pr-2">{r.description}</td><td className="num text-right font-semibold">{r.amount.toLocaleString('en-PK')}</td></tr>)}</tbody></table>{pv.rows.length > 8 && <p className="pt-1 text-[#999]">…and {pv.rows.length - 8} more</p>}</div>}
        </div>}
      </div>
    </Modal>
  )
}
