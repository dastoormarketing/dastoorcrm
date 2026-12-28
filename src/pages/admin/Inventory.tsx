import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Download, Map as MapIcon, Pencil, Plus, Search, Trash2, Upload } from 'lucide-react'
import { Badge, Button, Card, Confirm, Field, Input, Modal, PageHeader, Select, StatusBadge, Tabs, cx } from '../../components/ui'
import { parseCsv } from '../../lib/csv'
import UnitDrawer, { priceFor } from '../../components/UnitDrawer'
import { useAllUnits, grid } from '../../lib/units'
import { useMe, useStore } from '../../store/useStore'

const toStatus = (v = ''): UnitStatus | null => { const s = v.trim().toLowerCase(); return s.startsWith('avail') ? 'available' : s.includes('hold') ? 'hold' : s.startsWith('book') ? 'booked' : s.startsWith('sold') ? 'sold' : null }
import { SALES_PROJECTS } from '../../data/seed'
import type { Unit, UnitStatus } from '../../data/types'
import { UNIT_STATUS_LABEL } from '../../data/types'
import { downloadCSV, n0, pkrShort, uid } from '../../lib/format'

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
  const { bulkUnitStatus, saveUnit, deleteUnit, addPriceRow, toast } = useStore()
  const canImport = ['owner', 'manager', 'admin'].includes(me.role)
  const canAdd = me.role === 'owner' || me.role === 'admin'
  const [unitForm, setUnitForm] = useState<Unit | null>(null)
  const [delUnit, setDelUnit] = useState<Unit | null>(null)
  const newUnit = (): Unit => ({ key: '', projectId: proj, number: '', category: cats[0] || '', area: 0, floor: '', corner: false, status: 'available', manual: true })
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
      <PageHeader title="Inventory" sub="Every plot, shop and apartment with its live status" actions={<>{canAdd && <Button variant="gold" icon={<Plus size={15} />} onClick={() => setUnitForm(newUnit())}>Add unit</Button>}<Button variant="outline" icon={<Download size={15} />} onClick={exportCsv}>Export</Button>{canImport && <Button variant="outline" icon={<Upload size={15} />} onClick={() => fileIn.current?.click()}>Import statuses</Button>}<input ref={fileIn} type="file" accept=".csv,text/csv" className="hidden" onChange={e => readCsv(e.target.files?.[0])} />{proj === 'fh' && <Link to="/admin/master-plans"><Button icon={<MapIcon size={15} />}>Open map</Button></Link>}</>} />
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
            <thead><tr><th className="th pl-5">Unit</th><th className="th">Category</th><th className="th text-right">Area</th><th className="th">{proj === 'fh' ? 'Map grid' : 'Floor'}</th><th className="th text-right">Rate / sq ft</th><th className="th text-right">Est. price</th><th className="th">Status</th><th className="th pr-5" /></tr></thead>
            <tbody>{rows.map(u => { const p = priceFor(priceList, u); return (
              <tr key={u.key} onClick={() => setOpen(u)} className="cursor-pointer hover:bg-[#FAF9F6]">
                <td className="td pl-5 font-semibold text-brand-700">{u.number}{u.corner && <Badge tone="gold" className="ml-2">Corner</Badge>}</td><td className="td text-[#666]">{u.category}</td><td className="td num text-right">{n0(u.area)} sq ft</td><td className="td text-[#666]">{u.x != null ? grid(u.x, u.y!) : u.floor}</td>
                <td className="td num text-right">{p ? n0(p.rate - p.discount) : '—'}</td><td className="td num text-right">{p ? pkrShort(u.area * (p.rate - p.discount)) : '—'}</td><td className="td"><StatusBadge status={u.status} /></td><td className="td pr-5 text-right">{u.manual && canAdd && <span className="inline-flex gap-1" onClick={e => e.stopPropagation()}><button onClick={() => setUnitForm({ ...u })} className="rounded p-1.5 hover:bg-brand-50" aria-label="Edit unit"><Pencil size={14} /></button><button onClick={() => setDelUnit(u)} className="rounded p-1.5 hover:bg-[#FDF3F1] hover:text-[#B23B2E]" aria-label="Remove unit"><Trash2 size={14} /></button></span>}</td>
              </tr>) })}</tbody>
          </table>
          {!rows.length && <div className="p-10 text-center text-sm text-[#999]"><p>{projUnits.length ? 'No units match these filters.' : 'No units in this project yet.'}</p>{!projUnits.length && canAdd && <Button className="mt-3" variant="gold" icon={<Plus size={14} />} onClick={() => setUnitForm(newUnit())}>Add the first unit</Button>}</div>}
        </div>
        {list.length > PER && <div className="flex items-center justify-between border-t border-line px-5 py-3 text-xs text-[#777]"><span>{page * PER + 1}–{Math.min(list.length, page * PER + PER)} of {n0(list.length)}</span><div className="flex gap-2"><Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage(p => p - 1)}>Previous</Button><Button size="sm" variant="outline" disabled={(page + 1) * PER >= list.length} onClick={() => setPage(p => p + 1)}>Next</Button></div></div>}
      </Card>
      <UnitDrawer unit={open} onClose={() => setOpen(null)} />
      <UnitForm unit={unitForm} onClose={() => setUnitForm(null)} units={units} priceList={priceList} isOwner={me.role === 'owner'}
        onSave={(u, rate) => {
          if (rate && !priceList.some(p => p.projectId === u.projectId && p.category === u.category)) addPriceRow({ projectId: u.projectId, category: u.category, rate, discount: 0, downPct: 25, months: u.projectId === 'fh' ? 36 : 42, possessionPct: 0 }, me.id)
          saveUnit(u, me.id); setProj(u.projectId); toast(unitForm?.key ? `${u.number} updated` : `${u.number} added to the inventory`); setUnitForm(null)
        }} />
      <Confirm open={!!delUnit} onClose={() => setDelUnit(null)} danger title="Remove this unit?" confirmLabel="Remove" body={delUnit && <>Remove <b>{delUnit.number}</b> ({delUnit.category}) from the inventory? Payment plans already made for it are kept.</>} onConfirm={() => { deleteUnit(delUnit!.key, me.id); toast(`${delUnit!.number} removed`) }} />
    </div>
  )
}

/** Add or edit a unit by hand: any project, any category (a new category gets its rate here, owner only). */
function UnitForm({ unit, onClose, onSave, units, priceList, isOwner }: {
  unit: Unit | null; onClose: () => void; onSave: (u: Unit, rate?: number) => void; units: Unit[]
  priceList: ReturnType<typeof useStore.getState>['priceList']; isOwner: boolean
}) {
  const [f, setF] = useState<Unit | null>(unit)
  const [num, setNum] = useState(''); const [area, setArea] = useState(''); const [newCat, setNewCat] = useState(''); const [rate, setRate] = useState(''); const [err, setErr] = useState('')
  useEffect(() => { setF(unit); setErr(''); setRate(''); setNewCat(''); setNum(unit?.number.replace(/^(plot|shop|apt)\s+/i, '') || ''); setArea(unit?.area ? String(unit.area) : '') }, [unit])
  if (!f) return null
  const plots = f.projectId === 'fh'
  const projectCats = [...new Set([...priceList.filter(p => p.projectId === f.projectId).map(p => p.category), ...units.filter(u => u.projectId === f.projectId).map(u => u.category)])]
  const category = f.category === '__new' ? newCat.trim() : f.category
  const hasPrice = priceList.some(p => p.projectId === f.projectId && p.category === category)
  const prefix = plots ? 'Plot' : /shop/i.test(category) ? 'Shop' : /apart|bed|flat|studio|pent/i.test(category) ? 'Apt' : ''
  const label = /^[a-z]/i.test(num.trim()) || !prefix ? num.trim() : `${prefix} ${num.trim()}`
  const save = () => {
    if (!num.trim()) return setErr(plots ? 'Enter the plot number.' : 'Enter the unit number.')
    if (!category) return setErr('Choose or type the category.')
    if (!(+area > 0)) return setErr('Enter the area in square feet.')
    const clash = units.find(u => u.key !== f.key && u.x == null && u.projectId === f.projectId && u.number.toLowerCase() === label.toLowerCase() && (u.floor || '').toLowerCase() === (f.floor || '').trim().toLowerCase())
    if (clash) return setErr(`${clash.number}${clash.floor ? ` (${plots ? 'block' : 'floor'} ${clash.floor})` : ''} already exists in this project.`)
    onSave({ ...f, key: f.key || `${f.projectId}:m:${uid('').slice(1)}`, number: label, category, area: Math.round(+area), floor: (f.floor || '').trim() || undefined, manual: true }, !hasPrice && +rate > 0 ? +rate : undefined)
  }
  return (
    <Modal open={!!unit} onClose={onClose} title={f.key ? `Edit ${f.number}` : 'Add a unit to the inventory'} width={500} footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={save}>{f.key ? 'Save changes' : 'Add unit'}</Button></>}>
      <div className="space-y-3">
        <Field label="Project"><Select value={f.projectId} disabled={!!f.key} onChange={e => setF({ ...f, projectId: e.target.value, category: '' })}>{SALES_PROJECTS.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={plots ? 'Plot number' : 'Unit number'} hint={label && num.trim() ? `Shown as "${label}"` : undefined}><Input value={num} onChange={e => setNum(e.target.value)} placeholder={plots ? 'e.g. 2126' : 'e.g. 237 or G-05'} autoFocus /></Field>
          <Field label={plots ? 'Block (optional)' : 'Floor (optional)'}><Input value={f.floor || ''} onChange={e => setF({ ...f, floor: e.target.value })} placeholder={plots ? 'e.g. A' : 'e.g. Ground, 2nd'} /></Field>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Category"><Select value={f.category} onChange={e => setF({ ...f, category: e.target.value })}><option value="">Choose…</option>{projectCats.map(c => <option key={c} value={c}>{c}</option>)}<option value="__new">New category…</option></Select></Field>
          <Field label="Area (sq ft)"><Input value={area} onChange={e => setArea(e.target.value.replace(/[^\d.]/g, ''))} inputMode="decimal" placeholder={plots ? 'e.g. 1125 for 5 marla' : 'e.g. 300'} /></Field>
        </div>
        {f.category === '__new' && <Field label="New category name"><Input value={newCat} onChange={e => setNewCat(e.target.value)} placeholder={plots ? "e.g. 25' x 45'" : 'e.g. Studio apartment'} /></Field>}
        {category && !hasPrice && (isOwner
          ? <Field label={`Rate for ${category} (PKR / sq ft)`} hint="Not in the price list yet. Payment plans need a rate; you can change it later in Settings → Price list."><Input value={rate} onChange={e => setRate(e.target.value.replace(/\D/g, ''))} inputMode="numeric" placeholder="e.g. 5000" /></Field>
          : <p className="rounded-lg bg-gold-50 px-3 py-2 text-xs text-gold-700">"{category}" has no rate in the price list yet. Ask the owner to add it in Settings → Price list before making payment plans for this unit.</p>)}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Status"><Select value={f.status} onChange={e => setF({ ...f, status: e.target.value as UnitStatus })}>{(Object.keys(UNIT_STATUS_LABEL) as UnitStatus[]).map(s => <option key={s} value={s}>{UNIT_STATUS_LABEL[s]}</option>)}</Select></Field>
          <label className="mt-6 flex items-center gap-2 text-sm"><input type="checkbox" checked={!!f.corner} onChange={e => setF({ ...f, corner: e.target.checked })} className="accent-[#1E3A24]" /> Corner unit (adds corner charges on plans)</label>
        </div>
        {err && <p className="text-sm font-medium text-[#A2271B]">{err}</p>}
      </div>
    </Modal>
  )
}
