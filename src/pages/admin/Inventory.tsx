import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Download, Map as MapIcon, Search, Upload } from 'lucide-react'
import { Badge, Button, Card, Modal, PageHeader, Select, StatusBadge, Tabs, cx } from '../../components/ui'
import UnitDrawer, { priceFor } from '../../components/UnitDrawer'
import { useAllUnits, grid } from '../../lib/units'
import { useMe, useStore } from '../../store/useStore'

/** Small CSV reader (quotes, commas and new lines inside quotes). */
function parseCsv(text: string): string[][] {
  const out: string[][] = []; let row: string[] = []; let cell = ''; let q = false
  const t = text.replace(/^﻿/, '')
  for (let i = 0; i < t.length; i++) {
    const c = t[i]
    if (q) { if (c === '"' && t[i + 1] === '"') { cell += '"'; i++ } else if (c === '"') q = false; else cell += c }
    else if (c === '"') q = true
    else if (c === ',' || c === ';' || c === '\t') { row.push(cell); cell = '' }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(cell); out.push(row); row = []; cell = '' }
    else cell += c
  }
  if (cell || row.length) { row.push(cell); out.push(row) }
  return out
}
const toStatus = (v = ''): UnitStatus | null => { const s = v.trim().toLowerCase(); return s.startsWith('avail') ? 'available' : s.includes('hold') ? 'hold' : s.startsWith('book') ? 'booked' : s.startsWith('sold') ? 'sold' : null }
import { SALES_PROJECTS } from '../../data/seed'
import type { Unit, UnitStatus } from '../../data/types'
import { UNIT_STATUS_LABEL } from '../../data/types'
import { downloadCSV, n0, pkrShort } from '../../lib/format'

export default function Inventory() {
  const [params] = useSearchParams()
  const units = useAllUnits()
  const priceList = useStore(s => s.priceList)
  const initialKey = params.get('unit')
  const [proj, setProj] = useState<string>(initialKey?.split(':')[0] || 'fj')
  const [q, setQ] = useState(''); const [status, setStatus] = useState<'' | UnitStatus>(''); const [cat, setCat] = useState(''); const [page, setPage] = useState(0)
  const [open, setOpen] = useState<Unit | null>(null)
  useEffect(() => { if (initialKey) { const u = units.find(x => x.key === initialKey); if (u) setOpen(u) } }, [initialKey, units.length])
  const list = useMemo(() => units.filter(u => u.projectId === proj && (!status || u.status === status) && (!cat || u.category === cat) && (!q || u.number.toLowerCase().includes(q.toLowerCase()))), [units, proj, status, cat, q])
  useEffect(() => setPage(0), [proj, status, cat, q])
  const projUnits = units.filter(u => u.projectId === proj)
  const cats = [...new Set(projUnits.map(u => u.category))]
  const PER = 50
  const rows = list.slice(page * PER, page * PER + PER)
  const count = (s: UnitStatus) => projUnits.filter(u => u.status === s).length
  const exportCsv = () => downloadCSV(`inventory-${proj}.csv`, [['Key', 'Unit', 'Category', 'Area (sq ft)', proj === 'fh' ? 'Grid' : 'Floor', 'Status', 'Rate / sq ft'], ...list.map(u => [u.key, u.number, u.category, u.area, u.x != null ? grid(u.x, u.y!) : u.floor || '', UNIT_STATUS_LABEL[u.status], priceFor(priceList, u)?.rate || ''])])

  // import statuses from a spreadsheet (CSV): a "Key" or "Unit" column and a "Status" column
  const me = useMe()!
  const { bulkUnitStatus, toast } = useStore()
  const canImport = ['owner', 'manager', 'admin'].includes(me.role)
  const fileIn = useRef<HTMLInputElement>(null)
  const [imp, setImp] = useState<null | { changes: { key: string; status: UnitStatus }[]; same: number; unknown: string[]; ambiguous: string[] }>(null)
  const readCsv = (file?: File) => {
    if (!file) return
    file.text().then(text => {
      const rowsIn = parseCsv(text)
      const head = (rowsIn.shift() || []).map(h => h.trim().toLowerCase())
      const kCol = head.indexOf('key'), uCol = head.indexOf('unit'), sCol = head.indexOf('status')
      if (sCol < 0 || (kCol < 0 && uCol < 0)) return toast('The file needs a "Status" column and a "Key" or "Unit" column (use Export to get the format)', 'err')
      const byKey = new Map(units.map(u => [u.key, u]))
      const byNumber = new Map<string, Unit[]>()
      for (const u of units.filter(x => x.projectId === proj)) { const k = u.number.toLowerCase(); byNumber.set(k, [...(byNumber.get(k) || []), u]) }
      const changes: { key: string; status: UnitStatus }[] = []; const unknown: string[] = []; const ambiguous: string[] = []; let same = 0
      for (const r of rowsIn) {
        if (!r.some(c => c.trim())) continue
        const st = toStatus(r[sCol])
        const label = (kCol >= 0 && r[kCol]) || r[uCol] || ''
        let u = kCol >= 0 && r[kCol] ? byKey.get(r[kCol].trim()) : undefined
        if (!u && uCol >= 0 && r[uCol]) { const hits = byNumber.get(r[uCol].trim().toLowerCase()) || byNumber.get(`plot ${r[uCol].trim().toLowerCase()}`) || []; if (hits.length > 1) { ambiguous.push(r[uCol]); continue } u = hits[0] }
        if (!u || !st) { unknown.push(label || '(empty row)'); continue }
        if (u.status === st) same++; else changes.push({ key: u.key, status: st })
      }
      setImp({ changes, same, unknown, ambiguous })
    })
    if (fileIn.current) fileIn.current.value = ''
  }
  return (
    <div className="mx-auto max-w-[1300px] p-5 lg:p-8">
      <PageHeader title="Inventory" sub="Every plot, shop and apartment with its live status" actions={<><Button variant="outline" icon={<Download size={15} />} onClick={exportCsv}>Export</Button>{canImport && <Button variant="outline" icon={<Upload size={15} />} onClick={() => fileIn.current?.click()}>Import statuses</Button>}<input ref={fileIn} type="file" accept=".csv,text/csv" className="hidden" onChange={e => readCsv(e.target.files?.[0])} />{proj === 'fh' && <Link to="/admin/master-plans"><Button icon={<MapIcon size={15} />}>Open map</Button></Link>}</>} />
      <Modal open={!!imp} onClose={() => setImp(null)} title="Import unit statuses" width={480} footer={<><Button variant="outline" onClick={() => setImp(null)}>Cancel</Button><Button disabled={!imp?.changes.length} onClick={() => { bulkUnitStatus(imp!.changes, me.id); toast(`${imp!.changes.length} units updated`); setImp(null) }}>Update {imp?.changes.length || 0} units</Button></>}>
        {imp && <div className="space-y-2 text-sm">
          <p><b>{imp.changes.length}</b> units will change status. <span className="text-[#888]">{imp.same} already have that status.</span></p>
          {imp.changes.length > 0 && <p className="text-xs text-[#666]">{(Object.keys(UNIT_STATUS_LABEL) as UnitStatus[]).map(s => `${imp.changes.filter(c => c.status === s).length} ${UNIT_STATUS_LABEL[s].toLowerCase()}`).join(' · ')}</p>}
          {imp.ambiguous.length > 0 && <p className="rounded-lg bg-[#FCEFD9] px-3 py-2 text-xs text-[#7a4a05]">{imp.ambiguous.length} rows skipped because the same number exists in several blocks ({imp.ambiguous.slice(0, 5).join(', ')}{imp.ambiguous.length > 5 ? '…' : ''}). Use the "Key" column from Export for these.</p>}
          {imp.unknown.length > 0 && <p className="rounded-lg bg-[#FDF3F1] px-3 py-2 text-xs text-[#A2271B]">{imp.unknown.length} rows not recognised ({imp.unknown.slice(0, 5).join(', ')}{imp.unknown.length > 5 ? '…' : ''}). Status must be Available, On hold, Booked or Sold.</p>}
          <p className="text-xs text-[#888]">Unit numbers are matched within the project open on this page ({SALES_PROJECTS.find(p => p.id === proj)?.name}). Keys work for any project.</p>
        </div>}
      </Modal>
      <Tabs value={proj} onChange={v => { setProj(v); setCat('') }} tabs={SALES_PROJECTS.map(p => ({ id: p.id, label: p.name, count: units.filter(u => u.projectId === p.id).length }))} />
      <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        {(Object.keys(UNIT_STATUS_LABEL) as UnitStatus[]).map(s => <button key={s} onClick={() => setStatus(status === s ? '' : s)} className={cx('card flex items-center justify-between p-4 text-left transition', status === s && 'ring-2 ring-gold-400')}><span><span className="block text-xs text-[#7b827c]">{UNIT_STATUS_LABEL[s]}</span><span className="num text-2xl font-extrabold text-brand-700">{n0(count(s))}</span></span><StatusBadge status={s} /></button>)}
      </div>
      <Card className="mt-5" pad={false}>
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-4">
          <div className="flex min-w-[220px] flex-1 items-center gap-2 rounded-lg border border-[#DCD8CD] px-3 py-2"><Search size={15} className="text-[#999]" /><input value={q} onChange={e => setQ(e.target.value)} placeholder={proj === 'fh' ? 'Plot number' : 'Unit number, e.g. 237'} className="w-full bg-transparent text-sm outline-none" /></div>
          <Select value={cat} onChange={e => setCat(e.target.value)} className="w-auto"><option value="">All categories</option>{cats.map(c => <option key={c}>{c}</option>)}</Select>
          <Select value={status} onChange={e => setStatus(e.target.value as any)} className="w-auto"><option value="">All statuses</option>{(Object.keys(UNIT_STATUS_LABEL) as UnitStatus[]).map(s => <option key={s} value={s}>{UNIT_STATUS_LABEL[s]}</option>)}</Select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr><th className="th pl-5">Unit</th><th className="th">Category</th><th className="th text-right">Area</th><th className="th">{proj === 'fh' ? 'Map grid' : 'Floor'}</th><th className="th text-right">Rate / sq ft</th><th className="th text-right">Est. price</th><th className="th pr-5">Status</th></tr></thead>
            <tbody>{rows.map(u => { const p = priceFor(priceList, u); return (
              <tr key={u.key} onClick={() => setOpen(u)} className="cursor-pointer hover:bg-[#FAF9F6]">
                <td className="td pl-5 font-semibold text-brand-700">{u.number}{u.corner && <Badge tone="gold" className="ml-2">Corner</Badge>}</td><td className="td text-[#666]">{u.category}</td><td className="td num text-right">{n0(u.area)} sq ft</td><td className="td text-[#666]">{u.x != null ? grid(u.x, u.y!) : u.floor}</td>
                <td className="td num text-right">{p ? n0(p.rate - p.discount) : '—'}</td><td className="td num text-right">{p ? pkrShort(u.area * (p.rate - p.discount)) : '—'}</td><td className="td pr-5"><StatusBadge status={u.status} /></td>
              </tr>) })}</tbody>
          </table>
          {!rows.length && <p className="p-10 text-center text-sm text-[#999]">No units match these filters.</p>}
        </div>
        {list.length > PER && <div className="flex items-center justify-between border-t border-line px-5 py-3 text-xs text-[#777]"><span>{page * PER + 1}–{Math.min(list.length, page * PER + PER)} of {n0(list.length)}</span><div className="flex gap-2"><Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage(p => p - 1)}>Previous</Button><Button size="sm" variant="outline" disabled={(page + 1) * PER >= list.length} onClick={() => setPage(p => p + 1)}>Next</Button></div></div>}
      </Card>
      <UnitDrawer unit={open} onClose={() => setOpen(null)} />
    </div>
  )
}
