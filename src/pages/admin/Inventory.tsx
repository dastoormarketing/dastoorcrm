import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Building2, Download, Map as MapIcon, Pencil, Plus, Search, Settings2, Trash2, Upload } from 'lucide-react'
import { Badge, Button, Card, Confirm, Empty, Field, Input, Modal, PageHeader, Select, StatusBadge, Tabs, cx } from '../../components/ui'
import { parseCsv } from '../../lib/csv'
import UnitDrawer, { priceFor } from '../../components/UnitDrawer'
import UnitForm from '../../components/UnitForm'
import { removeMapImage } from '../../lib/maps'
import { useAllUnits, grid } from '../../lib/units'
import { useMe, useProjects, useStore } from '../../store/useStore'

const toStatus = (v = ''): UnitStatus | null => { const s = v.trim().toLowerCase(); return s.startsWith('avail') ? 'available' : s.includes('hold') ? 'hold' : s.startsWith('book') ? 'booked' : s.startsWith('sold') ? 'sold' : null }
import { BUILTIN_PLAN_ID } from '../../data/seed'
import type { SalesProject, Unit, UnitStatus } from '../../data/types'
import { UNIT_STATUS_LABEL, onBuiltinPlan } from '../../data/types'
import { downloadCSV, n0, pkrShort } from '../../lib/format'

export default function Inventory() {
  const [params] = useSearchParams()
  const units = useAllUnits()
  const priceList = useStore(s => s.priceList)
  const initialKey = params.get('unit')
  const projects = useProjects()
  const [wanted, setProj] = useState<string>(initialKey?.split(':')[0] || params.get('p') || '')
  const project = projects.find(p => p.id === wanted) || projects[0]
  const proj = project?.id || ''
  const isPlots = project?.kind === 'plots'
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
  const exportCsv = () => downloadCSV(`inventory-${proj}.csv`, [['Key', 'Unit', 'Category', 'Area (sq ft)', project?.hasMap ? 'Grid' : isPlots ? 'Block' : 'Floor', 'Status', 'Rate / sq ft'], ...list.map(u => [u.key, u.number, u.category, u.area, onBuiltinPlan(u) ? grid(u.x!, u.y!) : u.floor || '', UNIT_STATUS_LABEL[u.status], priceFor(priceList, u)?.rate || ''])])

  // import statuses from a spreadsheet (CSV): a "Key" or "Unit" column and a "Status" column
  const me = useMe()!
  const { bulkUnitStatus, saveUnit, deleteUnit, addPriceRow, saveSalesProject, deleteSalesProject, toast } = useStore()
  const [projForm, setProjForm] = useState<ProjectDraft | null>(null)
  const [delProj, setDelProj] = useState<SalesProject | null>(null)
  const newProject = () => setProjForm({ name: '', developer: '', kind: 'tower', location: '' })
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
      <PageHeader title="Inventory" sub="Every plot, shop and apartment with its live status" actions={<>{canAdd && <Button variant="outline" icon={<Building2 size={15} />} onClick={newProject}>Add town / high-rise</Button>}{canAdd && project && <Button variant="gold" icon={<Plus size={15} />} onClick={() => setUnitForm(newUnit())}>Add unit</Button>}<Button variant="outline" icon={<Download size={15} />} onClick={exportCsv}>Export</Button>{canImport && <Button variant="outline" icon={<Upload size={15} />} onClick={() => fileIn.current?.click()}>Import statuses</Button>}<input ref={fileIn} type="file" accept=".csv,text/csv" className="hidden" onChange={e => readCsv(e.target.files?.[0])} />{project && <Link to={`/admin/master-plans?p=${proj}`}><Button icon={<MapIcon size={15} />}>{project.hasMap || project.maps?.length ? 'Open plan' : 'Upload plan'}</Button></Link>}</>} />
      <Modal open={!!imp} onClose={() => setImp(null)} title="Import unit statuses" width={480} footer={<><Button variant="outline" onClick={() => setImp(null)}>Cancel</Button><Button disabled={!imp?.changes.length} onClick={() => { bulkUnitStatus(imp!.changes, me.id); toast(`${imp!.changes.length} units updated`); setImp(null) }}>Update {imp?.changes.length || 0} units</Button></>}>
        {imp && <div className="space-y-2 text-sm">
          <p><b>{imp.changes.length}</b> units will change status. <span className="text-[#888]">{imp.same} already have that status.</span></p>
          {imp.changes.length > 0 && <p className="text-xs text-[#666]">{(Object.keys(UNIT_STATUS_LABEL) as UnitStatus[]).map(s => `${imp.changes.filter(c => c.status === s).length} ${UNIT_STATUS_LABEL[s].toLowerCase()}`).join(' · ')}</p>}
          {imp.ambiguous.length > 0 && <p className="rounded-lg bg-[#FCEFD9] px-3 py-2 text-xs text-[#7a4a05]">{imp.ambiguous.length} rows skipped because the same number exists in several blocks ({imp.ambiguous.slice(0, 5).join(', ')}{imp.ambiguous.length > 5 ? '…' : ''}). Use the "Key" column from Export for these.</p>}
          {imp.unknown.length > 0 && <p className="rounded-lg bg-[#FDF3F1] px-3 py-2 text-xs text-[#A2271B]">{imp.unknown.length} rows not recognised ({imp.unknown.slice(0, 5).join(', ')}{imp.unknown.length > 5 ? '…' : ''}). Status must be Available, On hold, Booked or Sold.</p>}
          <p className="text-xs text-[#888]">Unit numbers are matched within the project open on this page ({project?.name}). Keys work for any project.</p>
        </div>}
      </Modal>
      {!project ? <Card><Empty icon={<Building2 size={22} />} title="No towns or high-rises yet" sub="Add the first project. Then add its units and upload its map or floor plan." action={canAdd ? <Button variant="gold" icon={<Plus size={15} />} onClick={newProject}>Add town / high-rise</Button> : undefined} /></Card> : <>
      <Tabs value={proj} onChange={v => { setProj(v); setCat('') }} tabs={projects.map(p => ({ id: p.id, label: p.name, count: units.filter(u => u.projectId === p.id).length }))} />
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#7b827c]">
        <Badge tone={isPlots ? 'green' : 'gold'}>{isPlots ? 'Town · plots' : 'High-rise'}</Badge>
        <span>{[project.developer, project.location].filter(Boolean).join(' · ') || 'No developer or location entered'}</span>
        <span>{isPlots ? 'Plots: no payment plans.' : 'Payment plans can be made for its units.'}</span>
        {canAdd && <button onClick={() => setProjForm({ ...project })} className="inline-flex items-center gap-1 font-semibold text-gold-700 hover:underline"><Settings2 size={12} /> Edit project</button>}
        {me.role === 'owner' && <button onClick={() => setDelProj(project)} className="inline-flex items-center gap-1 font-semibold text-[#B23B2E] hover:underline"><Trash2 size={12} /> Delete project</button>}
      </div>
      <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        {(Object.keys(UNIT_STATUS_LABEL) as UnitStatus[]).map(s => <button key={s} onClick={() => setStatus(status === s ? '' : s)} className={cx('card flex items-center justify-between p-4 text-left transition', status === s && 'ring-2 ring-gold-400')}><span><span className="block text-xs text-[#7b827c]">{UNIT_STATUS_LABEL[s]}</span><span className="num text-2xl font-extrabold text-brand-700">{n0(count(s))}</span></span><StatusBadge status={s} /></button>)}
      </div>
      <Card className="mt-5" pad={false}>
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-4">
          <div className="flex min-w-[220px] flex-1 items-center gap-2 rounded-lg border border-[#DCD8CD] px-3 py-2"><Search size={15} className="text-[#999]" /><input value={q} onChange={e => setQ(e.target.value)} placeholder={isPlots ? 'Plot number' : 'Unit number, e.g. 237'} className="w-full bg-transparent text-sm outline-none" /></div>
          <Select value={cat} onChange={e => setCat(e.target.value)} className="w-auto min-w-0 flex-1 sm:flex-none"><option value="">All categories</option>{cats.map(c => <option key={c}>{c}</option>)}</Select>
          <Select value={status} onChange={e => setStatus(e.target.value as any)} className="w-auto min-w-0 flex-1 sm:flex-none"><option value="">All statuses</option>{(Object.keys(UNIT_STATUS_LABEL) as UnitStatus[]).map(s => <option key={s} value={s}>{UNIT_STATUS_LABEL[s]}</option>)}</Select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr><th className="th pl-5">Unit</th><th className="th">Category</th><th className="th text-right">Area</th><th className="th">{project.hasMap ? 'Map grid' : isPlots ? 'Block' : 'Floor'}</th><th className="th text-right">Rate / sq ft</th><th className="th text-right">Est. price</th><th className="th">Status</th><th className="th pr-5" /></tr></thead>
            <tbody>{rows.map(u => { const p = priceFor(priceList, u); return (
              <tr key={u.key} onClick={() => setOpen(u)} className="cursor-pointer hover:bg-[#FAF9F6]">
                <td className="td pl-5 font-semibold text-brand-700">{u.number}{u.corner && <Badge tone="gold" className="ml-2">Corner</Badge>}</td><td className="td text-[#666]">{u.category}</td><td className="td num text-right">{n0(u.area)} sq ft</td><td className="td text-[#666]">{onBuiltinPlan(u) ? grid(u.x!, u.y!) : u.floor}</td>
                <td className="td num text-right">{p ? n0(p.rate - p.discount) : '—'}</td><td className="td num text-right">{p ? pkrShort(u.area * (p.rate - p.discount)) : '—'}</td><td className="td"><StatusBadge status={u.status} /></td><td className="td pr-5 text-right">{!onBuiltinPlan(u) && canAdd && <span className="inline-flex gap-1" onClick={e => e.stopPropagation()}><button onClick={() => setUnitForm({ ...u })} className="rounded p-1.5 hover:bg-brand-50" aria-label="Edit unit"><Pencil size={14} /></button><button onClick={() => setDelUnit(u)} className="rounded p-1.5 hover:bg-[#FDF3F1] hover:text-[#B23B2E]" aria-label="Remove unit"><Trash2 size={14} /></button></span>}</td>
              </tr>) })}</tbody>
          </table>
          {!rows.length && <div className="p-10 text-center text-sm text-[#999]"><p>{projUnits.length ? 'No units match these filters.' : 'No units in this project yet.'}</p>{!projUnits.length && canAdd && <Button className="mt-3" variant="gold" icon={<Plus size={14} />} onClick={() => setUnitForm(newUnit())}>Add the first unit</Button>}</div>}
        </div>
        {list.length > PER && <div className="flex items-center justify-between border-t border-line px-5 py-3 text-xs text-[#777]"><span>{page * PER + 1}–{Math.min(list.length, page * PER + PER)} of {n0(list.length)}</span><div className="flex gap-2"><Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage(p => p - 1)}>Previous</Button><Button size="sm" variant="outline" disabled={(page + 1) * PER >= list.length} onClick={() => setPage(p => p + 1)}>Next</Button></div></div>}
      </Card>
      </>}
      <UnitDrawer unit={open} onClose={() => setOpen(null)} />
      <UnitForm unit={unitForm} onClose={() => setUnitForm(null)} units={units} isOwner={me.role === 'owner'}
        onSave={(u, rate) => {
          if (rate && !priceList.some(p => p.projectId === u.projectId && p.category === u.category)) addPriceRow({ projectId: u.projectId, category: u.category, rate, discount: 0, downPct: 25, months: projects.find(p => p.id === u.projectId)?.kind === 'plots' ? 36 : 42, possessionPct: 0 }, me.id)
          saveUnit(u, me.id); setProj(u.projectId); toast(unitForm?.key ? `${u.number} updated` : `${u.number} added to the inventory`); setUnitForm(null)
        }} />
      <Confirm open={!!delUnit} onClose={() => setDelUnit(null)} danger title="Remove this unit?" confirmLabel="Remove" body={delUnit && <>Remove <b>{delUnit.number}</b> ({delUnit.category}) from the inventory? Payment plans already made for it are kept.</>} onConfirm={() => { deleteUnit(delUnit!.key, me.id); toast(`${delUnit!.number} removed`) }} />
      <ProjectForm value={projForm} onClose={() => setProjForm(null)} canBuiltin={!projects.some(p => p.id === BUILTIN_PLAN_ID)} names={projects}
        onSave={p => {
          const { builtin, ...rest } = p
          const saved = saveSalesProject(builtin ? { ...rest, id: BUILTIN_PLAN_ID, kind: 'plots', hasMap: true } : rest, me.id)
          setProj(saved.id); setCat(''); toast(p.id ? `${saved.name} updated` : `${saved.name} added`); setProjForm(null)
        }} />
      <Confirm open={!!delProj} onClose={() => setDelProj(null)} danger title="Delete this project?" confirmLabel="Delete project"
        body={delProj && <>Delete <b>{delProj.name}</b> with its <b>{n0(units.filter(u => u.projectId === delProj.id).length)}</b> units, its price list{delProj.maps?.length ? ` and its ${delProj.maps.length} uploaded plan${delProj.maps.length > 1 ? 's' : ''}` : ''}? Payment plans and leads already made are kept. This cannot be undone.</>}
        onConfirm={() => { const p = delProj!; deleteSalesProject(p.id, me.id); for (const m of p.maps || []) void removeMapImage(m.id); setProj(''); setCat(''); toast(`${p.name} deleted`) }} />
    </div>
  )
}

type ProjectDraft = Omit<SalesProject, 'id'> & { id?: string; builtin?: boolean }

/** Add or edit a town (plots) or a high-rise. */
function ProjectForm({ value, onClose, onSave, canBuiltin, names }: {
  value: ProjectDraft | null; onClose: () => void; onSave: (p: ProjectDraft) => void; canBuiltin: boolean; names: SalesProject[]
}) {
  const [f, setF] = useState(value); const [err, setErr] = useState('')
  useEffect(() => { setF(value); setErr('') }, [value])
  if (!f) return null
  const save = () => {
    const name = f.name.trim()
    if (!name) return setErr('Enter the name of the town or high-rise.')
    if (names.some(p => p.id !== f.id && p.name.trim().toLowerCase() === name.toLowerCase())) return setErr('A project with this name already exists.')
    onSave({ ...f, name, developer: f.developer.trim(), location: f.location.trim() })
  }
  return (
    <Modal open={!!value} onClose={onClose} title={f.id ? `Edit ${value?.name}` : 'Add a town or high-rise'} width={500} footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={save}>{f.id ? 'Save changes' : 'Add project'}</Button></>}>
      <div className="space-y-3">
        <Field label="Name"><Input value={f.name} onChange={e => setF({ ...f, name: e.target.value })} placeholder="e.g. Faisal Jewel" autoFocus /></Field>
        <Field label="Type" hint={f.id ? 'The type cannot be changed after the project is added.' : f.kind === 'tower' ? 'Shops, offices and apartments. Payment plans can be made for its units.' : 'A town with plots. Plots are tracked in the inventory; payment plans are not made for them.'}>
          <Select value={f.kind} disabled={!!f.id} onChange={e => setF({ ...f, kind: e.target.value as SalesProject['kind'], builtin: false })}><option value="tower">High-rise (shops / apartments)</option><option value="plots">Town (plots)</option></Select>
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Developer (optional)"><Input value={f.developer} onChange={e => setF({ ...f, developer: e.target.value })} placeholder="e.g. Faisal Town Group" /></Field>
          <Field label="Location (optional)"><Input value={f.location} onChange={e => setF({ ...f, location: e.target.value })} placeholder="e.g. Taxila, Rawalpindi" /></Field>
        </div>
        {!f.id && f.kind === 'plots' && canBuiltin && <label className="flex items-start gap-2 rounded-lg bg-cream p-3 text-xs text-[#6d6550]"><input type="checkbox" checked={!!f.builtin} onChange={e => setF({ ...f, builtin: e.target.checked })} className="mt-0.5 accent-[#1E3A24]" /><span>Use the built-in <b>Faisal Hills master plan</b> for this town (all its plots come with it). Leave this off for any other town and upload its own map.</span></label>}
        {!f.id && <p className="text-xs text-[#8b8f88]">After adding it, upload its map or floor plan (PDF or picture) with "Upload plan", then add its units.</p>}
        {err && <p className="text-sm font-medium text-[#A2271B]">{err}</p>}
      </div>
    </Modal>
  )
}
