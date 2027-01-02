import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { addMonths, format, setDate } from 'date-fns'
import { ArrowLeft, CheckCircle2, FileText, MessageCircle, Plus, Trash2, AlertTriangle, Search } from 'lucide-react'
import { Button, Card, Field, Input, PageHeader, Select, StatusBadge, Tabs, Toggle, cx } from '../../components/ui'
import { useMe, useProjects, useStore } from '../../store/useStore'
import { calculatePlan, type Adjustment, type Extra, type Milestone } from '../../lib/calc'
import { useAllUnits } from '../../lib/units'
import { priceFor } from '../../components/UnitDrawer'
import { n0, uid } from '../../lib/format'
import { downloadPlan } from '../../lib/docs'
import type { Unit } from '../../data/types'

export default function PlanBuilder() {
  const me = useMe()!
  const nav = useNavigate()
  const [params] = useSearchParams()
  const units = useAllUnits()
  const { priceList, leads, savePlan, sendChat, toast } = useStore()
  // payment plans are made for high-rise units; anything else (a plot, a house, a property that is not in the inventory) uses "custom"
  const projects = useProjects()
  const towers = projects.filter(p => p.kind === 'tower')
  const [mode, setMode] = useState<'unit' | 'custom'>(params.get('custom') || !towers.length ? 'custom' : 'unit')
  const custom = mode === 'custom'
  const [projectId, setProjectId] = useState(towers[0]?.id || '')
  const [prop, setProp] = useState({ title: '', project: '', developer: '', category: '' })
  const [byTotal, setByTotal] = useState(false); const [total, setTotal] = useState(0)
  const [unitKey, setUnitKey] = useState('')
  const [unitQ, setUnitQ] = useState('')
  const [area, setArea] = useState(0); const [rate, setRate] = useState(0); const [discount, setDiscount] = useState(0)
  const [downPct, setDownPct] = useState(25); const [months, setMonths] = useState(42); const [frequency, setFrequency] = useState<1 | 3 | 6>(1)
  const [startDate, setStartDate] = useState(format(setDate(addMonths(new Date(), 1), 10), 'yyyy-MM-dd'))
  const [milestones, setMilestones] = useState<Milestone[]>([])
  const [adjustments, setAdjustments] = useState<Adjustment[]>([])
  const [extras, setExtras] = useState<Extra[]>([])
  const [leadId, setLeadId] = useState(params.get('lead') || ''); const [clientName, setClientName] = useState('')
  const [snapshot, setSnapshot] = useState(true)
  // the number printed on the plan: the master plan's own numbers are read automatically and can be missing or repeated
  const [plotNo, setPlotNo] = useState(''); const [block, setBlock] = useState('')
  const [busy, setBusy] = useState(false)
  const unit = units.find(u => u.key === unitKey)
  const canEditRate = me.role === 'owner' || me.role === 'manager'
  const switchMode = (m: 'unit' | 'custom') => {
    if (m === mode) return
    setMode(m); setUnitKey(''); setUnitQ(''); setArea(0); setRate(0); setDiscount(0); setTotal(0); setDownPct(25); setMonths(m === 'custom' ? 36 : 42); setMilestones([]); setAdjustments([]); setExtras([])
  }
  const myLeads = leads.filter(l => (me.role === 'agent' ? l.assignedTo === me.id : true) && l.stage !== 'lost')

  const applyUnit = (u: Unit) => {
    const proj = projects.find(x => x.id === u.projectId)
    const p = priceFor(priceList, u)
    if (proj?.kind !== 'tower') {
      // a plot: no inventory plan, but its details can start a general plan
      setMode('custom'); setUnitKey(''); setByTotal(false); setArea(u.area); setRate(p?.rate || 0); setDiscount(0); setDownPct(p?.downPct || 25); setMonths(p?.months || 36); setMilestones([]); setAdjustments([]); setExtras([])
      setProp({ title: u.number.includes('(no number)') ? '' : `${u.number}${u.floor ? `, Block ${u.floor}` : ''}`, project: proj?.name || '', developer: proj?.developer || '', category: u.category })
      return
    }
    setMode('unit'); setProjectId(u.projectId); setUnitKey(u.key); setUnitQ(u.number); setArea(u.area)
    setPlotNo(u.number.replace(/^(plot|shop|apt)\s+/i, '')); setBlock('')
    if (!p) { setRate(0); setDiscount(0); setDownPct(25); setMonths(42); setMilestones([]) }
    if (p) {
      setRate(p.rate); setDiscount(p.discount); setDownPct(p.downPct); setMonths(p.months)
      const ms: Milestone[] = []
      if (u.projectId === 'hr') ms.push({ id: uid('m'), label: 'On grey structure', pct: 10 })
      if (p.possessionPct) ms.push({ id: uid('m'), label: 'On possession', pct: p.possessionPct })
      setMilestones(ms)
    }
    setExtras([...(u.corner ? [{ id: uid('x'), label: 'Corner charges', kind: 'pct' as const, value: 5 }] : []), { id: uid('x'), label: 'Registration fee', kind: 'fixed', value: u.category === 'Shop' ? 50000 : 25000 }])
    setAdjustments([])
  }
  useEffect(() => { const k = params.get('unit'); if (k && units.length) { const u = units.find(x => x.key === k); if (u && u.key !== unitKey) applyUnit(u) } }, [params, units.length]) // eslint-disable-line
  useEffect(() => { const l = leads.find(x => x.id === leadId); if (l) setClientName(l.name) }, [leadId])

  const matches = useMemo(() => {
    const t = unitQ.trim().toLowerCase(); if (!t || unit?.number.toLowerCase() === t) return []
    return units.filter(u => u.projectId === projectId && u.number.toLowerCase().replace(/^(plot|shop|apt)\s*/, '').startsWith(t.replace(/^(plot|shop|apt)\s*/, ''))).slice(0, 8)
  }, [unitQ, units, projectId, unit])

  const lumpSum = custom && byTotal ? total : undefined
  const input = { area, rate, discount, lumpSum, downPct, months, frequency, startDate, milestones, adjustments, extras }
  const r = useMemo(() => calculatePlan(input), [area, rate, discount, lumpSum, downPct, months, frequency, startDate, milestones, adjustments, extras]) // eslint-disable-line
  const price = unit && !custom ? priceFor(priceList, unit) : undefined
  const listDiscount = price?.discount || 0
  const extraDiscount = Math.max(0, discount - listDiscount)
  const needsApproval = extraDiscount > me.discountLimit && me.role !== 'owner'
  const prefix = unit ? (unit.number.match(/^(Plot|Shop|Apt)\b/)?.[1] || '') : ''
  const unitName = unit ? `${prefix && !/^[a-z]/i.test(plotNo.trim()) ? `${prefix} ` : ''}${plotNo.trim()}${block.trim() ? `, Block ${block.trim()}` : ''}` : ''
  const started = custom || !!unit
  const ready = (custom ? !!prop.title.trim() : !!unit && !!plotNo.trim()) && r.check.ok && !!(leadId || clientName.trim())

  const save = async (send: boolean) => {
    if (custom ? !prop.title.trim() : !unit) return toast(custom ? 'Describe the property first' : 'Choose a unit first', 'warn')
    if (!custom && !plotNo.trim()) return toast('Enter the unit number', 'warn')
    if (!r.check.ok) return toast(r.errors[0] || 'The plan does not add up', 'err')
    if (!leadId && !clientName.trim()) return toast('Add the client name', 'warn')
    if (send && !leadId) return toast('Pick a CRM lead to send on WhatsApp', 'warn')
    setBusy(true)
    const project = unit && projects.find(p => p.id === unit.projectId)
    const label = custom ? [prop.title.trim(), prop.project.trim()].filter(Boolean).join(' · ') : `${unitName} · ${project?.name || ''}`
    const title = custom ? prop.title.trim() : unitName
    const pinned = !custom && snapshot && unit?.mapId && unit.x != null
    const plan = savePlan({
      projectId: custom ? '' : unit!.projectId, unitKey: custom ? '' : unit!.key, unitLabel: label, category: custom ? prop.category.trim() || 'Property' : unit!.category,
      projectName: custom ? prop.project.trim() : project?.name || '', developer: custom ? prop.developer.trim() : project?.developer || '',
      area, rate: lumpSum != null ? 0 : rate, discount, ...(lumpSum != null ? { lumpSum } : {}), downPct, months, frequency, startDate, milestones, adjustments, extras,
      leadId: leadId || undefined, clientName: clientName.trim() || leads.find(l => l.id === leadId)?.name || '', createdBy: me.id, net: r.net,
      ...(pinned ? { mapId: unit!.mapId, mapX: unit!.x, mapY: unit!.y } : {}),
    }, me.role === 'owner' ? Infinity : listDiscount + me.discountLimit)
    const unitName2 = title
    try {
      if (plan.status === 'pending') { toast('Discount sent to the owner for approval. You can send the plan once approved.', 'warn'); nav('/admin/payment-plans'); return }
      if (send && leadId) { sendChat(leadId, `Your payment plan for ${unitName2}`, me.id, { kind: 'pdf', name: `${plan.ref} · ${unitName2}.pdf`, planId: plan.id }); toast('Plan sent on WhatsApp'); nav(`/admin/whatsapp?lead=${leadId}`) }
      else { await downloadPlan(plan); toast(`${plan.ref} created and downloaded`); nav('/admin/payment-plans') }
    } catch (e: any) {
      // the plan itself is already saved: say so instead of failing silently
      toast(`${plan.ref} is saved, but the PDF could not be made (${e?.message || 'unknown error'}). Download it again from Payment plans.`, 'err'); nav('/admin/payment-plans')
    } finally { setBusy(false) }
  }

  const listEditor = <T extends { id: string }>(items: T[], setItems: (x: T[]) => void, render: (it: T, upd: (p: Partial<T>) => void) => React.ReactNode) => items.map(it => (
    <div key={it.id} className="flex items-center gap-2">{render(it, p => setItems(items.map(x => x.id === it.id ? { ...x, ...p } : x)))}<button onClick={() => setItems(items.filter(x => x.id !== it.id))} className="rounded-lg p-2 text-[#999] hover:bg-[#FDF3F1] hover:text-[#B23B2E]" aria-label="Remove"><Trash2 size={15} /></button></div>
  ))

  return (
    <div className="mx-auto max-w-[1300px] p-5 lg:p-8">
      <Link to="/admin/payment-plans" className="mb-3 inline-flex items-center gap-1.5 text-sm text-[#7b827c] hover:text-brand-700"><ArrowLeft size={15} /> Payment plans</Link>
      <PageHeader title="New payment plan" sub="Enter the terms. Every figure is calculated for you and checked before the PDF is made." />
      <div className="grid gap-5 lg:grid-cols-[1.25fr_.9fr]">
        <div className="space-y-5">
          <Card title="1 · Property" action={!custom && unit && <StatusBadge status={unit.status} />}>
            <div className="mb-4"><Tabs value={mode} onChange={switchMode} tabs={[...(towers.length ? [{ id: 'unit' as const, label: 'High-rise unit from the inventory' }] : []), { id: 'custom' as const, label: 'Any other property' }]} /></div>
            {custom ? <>
              <p className="mb-3 text-xs text-[#8b8f88]">For a property that is not in the inventory: a plot, a house, a file, or a unit in a project that is not listed. Type what was agreed and the plan is calculated the same way.</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Property (printed as the title)"><Input value={prop.title} onChange={e => setProp({ ...prop, title: e.target.value })} placeholder="e.g. Plot 2126, Block A or House 14, Street 3" className={cx(!prop.title.trim() && 'border-gold-500')} /></Field>
                <Field label="Type"><Input value={prop.category} onChange={e => setProp({ ...prop, category: e.target.value })} placeholder="e.g. 10 Marla plot, House, Shop" list="plan-types" /><datalist id="plan-types">{['5 Marla plot', '10 Marla plot', '1 Kanal plot', 'Commercial plot', 'House', 'Shop', 'Apartment', 'Office'].map(c => <option key={c} value={c} />)}</datalist></Field>
                <Field label="Town / project (optional)"><Input value={prop.project} onChange={e => setProp({ ...prop, project: e.target.value })} placeholder="e.g. Faisal Hills" list="plan-projects" /><datalist id="plan-projects">{projects.map(p => <option key={p.id} value={p.name} />)}</datalist></Field>
                <Field label="Developer / owner (optional)"><Input value={prop.developer} onChange={e => setProp({ ...prop, developer: e.target.value })} placeholder="Printed under the project name" /></Field>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-3"><span className="label !mb-0">Price</span><Tabs value={byTotal ? 'total' : 'rate'} onChange={v => { setByTotal(v === 'total'); setDiscount(0) }} tabs={[{ id: 'rate', label: 'Rate × area' }, { id: 'total', label: 'Total price' }]} /></div>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                {byTotal ? <>
                  <Field label="Total price (PKR)"><Input type="number" value={total || ''} onChange={e => setTotal(Math.max(0, +e.target.value))} placeholder="e.g. 8500000" /></Field>
                  <Field label="Discount (PKR, total)" hint={me.role === 'owner' ? 'Taken off the total price' : 'A discount goes to the owner for approval'}><Input type="number" value={discount || ''} onChange={e => setDiscount(Math.max(0, +e.target.value))} className={cx(needsApproval && 'border-gold-500')} /></Field>
                  <Field label="Area (sq ft, optional)" hint="Only printed on the plan"><Input type="number" value={area || ''} onChange={e => setArea(Math.max(0, +e.target.value))} /></Field>
                </> : <>
                  <Field label="Area (sq ft)"><Input type="number" value={area || ''} onChange={e => setArea(+e.target.value)} placeholder="e.g. 2250" /></Field>
                  <Field label="Rate (PKR / sq ft)"><Input type="number" value={rate || ''} onChange={e => setRate(+e.target.value)} /></Field>
                  <Field label="Discount (PKR / sq ft)" hint={me.role === 'owner' ? 'No limit for the owner' : `Your limit: ${n0(me.discountLimit)}`}><Input type="number" value={discount || ''} onChange={e => setDiscount(Math.max(0, +e.target.value))} className={cx(needsApproval && 'border-gold-500')} /></Field>
                </>}
              </div>
              {needsApproval && <p className="mt-2 flex items-center gap-2 rounded-lg bg-gold-50 px-3 py-2 text-xs text-gold-700"><AlertTriangle size={14} /> This discount is above your limit. The plan will go to the owner for approval first.</p>}
            </> : <>
            <div className="grid gap-3 sm:grid-cols-[1fr_1.3fr]">
              <Field label="High-rise"><Select value={projectId} onChange={e => { setProjectId(e.target.value); setUnitKey(''); setUnitQ('') }}>{towers.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
              <Field label="Unit"><div className="relative"><div className="flex items-center gap-2 rounded-lg border border-[#DCD8CD] bg-white px-3 py-2 focus-within:border-gold-500 focus-within:ring-4 focus-within:ring-gold-500/15"><Search size={14} className="text-[#999]" /><input value={unitQ} onChange={e => { setUnitQ(e.target.value); if (unit && e.target.value !== unit.number) setUnitKey('') }} placeholder="Unit number, e.g. 237" className="w-full bg-transparent text-sm outline-none" /></div>
                {matches.length > 0 && <div className="absolute left-0 right-0 top-11 z-20 max-h-64 overflow-y-auto rounded-xl border border-line bg-white shadow-pop">{matches.map(u => <button key={u.key} onClick={() => applyUnit(u)} disabled={u.status === 'sold'} className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-brand-50 disabled:opacity-40"><span><b>{u.number}</b> <span className="text-xs text-[#888]">· {u.category} · {n0(u.area)} sq ft{u.floor ? ` · Floor ${u.floor}` : ''}</span></span><StatusBadge status={u.status} /></button>)}</div>}
              </div></Field>
            </div>
            {unit ? <>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Field label="Unit number on the plan"><Input value={plotNo} onChange={e => setPlotNo(e.target.value)} placeholder="e.g. 237" className={cx(!plotNo.trim() && 'border-gold-500')} /></Field>
                <Field label="Category"><Input value={unit.category} disabled /></Field>
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <Field label="Area (sq ft)"><Input type="number" value={area || ''} onChange={e => setArea(+e.target.value)} /></Field>
                <Field label="Rate (PKR / sq ft)" hint={!price ? (canEditRate ? 'Not in the price list' : 'Missing from the price list') : canEditRate ? 'From the price list' : 'Set by the owner\'s price list'}><Input type="number" value={rate || ''} onChange={e => setRate(+e.target.value)} disabled={!canEditRate} /></Field>
                <Field label="Discount (PKR / sq ft)" hint={me.role === 'owner' ? 'No limit for the owner' : `Your limit: ${n0(listDiscount + me.discountLimit)}`}><Input type="number" value={discount || ''} onChange={e => setDiscount(Math.max(0, +e.target.value))} className={cx(needsApproval && 'border-gold-500')} /></Field>
              </div>
              {!price && <p className="mt-2 flex items-center gap-2 rounded-lg bg-[#FDF3F1] px-3 py-2 text-xs text-[#A2271B]"><AlertTriangle size={14} className="flex-none" /> "{unit.category}" has no rate in the price list. {canEditRate ? 'Type the rate above, and add it in Settings → Price list so it fills in next time.' : 'Ask the owner to add it in Settings → Price list.'}</p>}
              {needsApproval && <p className="mt-2 flex items-center gap-2 rounded-lg bg-gold-50 px-3 py-2 text-xs text-gold-700"><AlertTriangle size={14} /> This discount is above your limit. The plan will go to the owner for approval first.</p>}
            </> : <p className="mt-3 text-sm text-[#8b8f88]">Search for the shop or apartment. You can also start from its <Link to={`/admin/master-plans?p=${projectId}`} className="font-semibold text-gold-700 hover:underline">floor plan</Link>. For a plot or any property that is not listed, use "Any other property".</p>}
            </>}
          </Card>

          <Card title="2 · Payment terms">
            <div className="grid gap-3 sm:grid-cols-4">
              <Field label="Down payment (%)"><Input type="number" value={downPct} onChange={e => setDownPct(+e.target.value)} /></Field>
              <Field label="Instalments"><Input type="number" value={months} onChange={e => setMonths(+e.target.value)} /></Field>
              <Field label="Frequency"><Select value={frequency} onChange={e => setFrequency(+e.target.value as any)}><option value={1}>Monthly</option><option value={3}>Quarterly</option><option value={6}>Half-yearly</option></Select></Field>
              <Field label="First due"><Input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} /></Field>
            </div>
            <div className="mt-4 space-y-2">
              {milestones.length > 0 && <p className="label">Milestones (% of net price)</p>}
              {listEditor(milestones, setMilestones, (m, u) => <><Input value={m.label} onChange={e => u({ label: e.target.value })} placeholder="e.g. On possession" /><Input type="number" value={m.pct} onChange={e => u({ pct: +e.target.value })} className="w-24" /><span className="text-sm text-[#888]">%</span></>)}
              {adjustments.length > 0 && <p className="label pt-2">Adjustments (fixed amounts already paid)</p>}
              {listEditor(adjustments, setAdjustments, (a, u) => <><Input value={a.label} onChange={e => u({ label: e.target.value })} placeholder="e.g. File merging" /><Input type="number" value={a.amount || ''} onChange={e => u({ amount: +e.target.value })} className="w-36" placeholder="PKR" /></>)}
              {extras.length > 0 && <p className="label pt-2">Charges payable separately</p>}
              {listEditor(extras, setExtras, (x, u) => <><Input value={x.label} onChange={e => u({ label: e.target.value })} /><Select value={x.kind} onChange={e => u({ kind: e.target.value as any })} className="w-24 flex-none"><option value="pct">%</option><option value="fixed">PKR</option></Select><Input type="number" value={x.value || ''} onChange={e => u({ value: +e.target.value })} className="w-28" /></>)}
              <div className="flex flex-wrap gap-2 pt-2">
                <Button size="sm" variant="soft" icon={<Plus size={13} />} onClick={() => setMilestones([...milestones, { id: uid('m'), label: 'On possession', pct: 10 }])}>Milestone</Button>
                <Button size="sm" variant="soft" icon={<Plus size={13} />} onClick={() => setMilestones([...milestones, { id: uid('m'), label: 'On grey structure', pct: 10 }])}>Grey structure</Button>
                <Button size="sm" variant="soft" icon={<Plus size={13} />} onClick={() => setAdjustments([...adjustments, { id: uid('a'), label: 'File merging', amount: 0 }])}>Adjustment</Button>
                <Button size="sm" variant="soft" icon={<Plus size={13} />} onClick={() => setExtras([...extras, { id: uid('x'), label: 'Corner charges', kind: 'pct', value: 5 }])}>Corner / park-facing %</Button>
                <Button size="sm" variant="soft" icon={<Plus size={13} />} onClick={() => setExtras([...extras, { id: uid('x'), label: 'Registration fee', kind: 'fixed', value: 50000 }])}>Registration fee</Button>
              </div>
            </div>
          </Card>

          <Card title="3 · Client">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Client from the CRM"><Select value={leadId} onChange={e => setLeadId(e.target.value)}><option value="">Not in the CRM yet</option>{myLeads.map(l => <option key={l.id} value={l.id}>{l.name} · {l.interest}</option>)}</Select></Field>
              <Field label="Client name on the plan"><Input value={clientName} onChange={e => setClientName(e.target.value)} placeholder="Full name" /></Field>
            </div>
            {!custom && unit?.mapId && unit.x != null && <label className="mt-4 flex items-center gap-2.5 text-sm"><Toggle on={snapshot} onChange={setSnapshot} label="Include plan picture" /> Include the picture of this unit's spot on the plan</label>}
            {!custom && unit && !unit.mapId && <p className="mt-4 text-xs text-[#8b8f88]">This unit is not pinned on a plan yet, so the PDF has no picture of its spot. Pin it in <Link to={`/admin/master-plans?p=${unit.projectId}`} className="font-semibold text-gold-700 hover:underline">Master plans</Link> first if you want one.</p>}
          </Card>
        </div>

        <div className="space-y-4 lg:sticky lg:top-4 lg:self-start">
          <div className="rounded-xl bg-gradient-to-br from-brand-700 to-brand-600 p-5 text-[#e6ede7] shadow-card">
            <div className="mb-3 flex items-center justify-between"><h3 className="font-bold text-white">Live calculation</h3><span className="text-xs text-[#a9c0ae]">PKR</span></div>
            {!started ? <p className="py-6 text-center text-sm text-[#a9c0ae]">Choose a shop or apartment and the plan is calculated here as you type.</p> : [[lumpSum != null ? 'Total price' : `Gross price (${n0(area)} × ${n0(rate)})`, r.gross], ...(r.discountTotal ? [['Discount', -r.discountTotal]] : []), ['Net price', r.net, true], [`Down payment · ${downPct}%`, r.down], ...r.milestones.map(m => [`${m.label} · ${m.pct}%`, m.amount]), ...r.adjustments.map(a => [a.label, a.amount]), [`Balance for ${months} instalments`, r.balance], [`${frequency === 1 ? 'Monthly' : frequency === 3 ? 'Quarterly' : 'Half-yearly'} instalment`, r.instalment, true], ...(months > 1 ? [['Final instalment (adjusted)', r.lastInstalment]] : []), ...r.extras.map(e => [`${e.label} (separate)`, e.amount])].map(([l, v, b]: any) => (
              <div key={l} className={cx('flex justify-between border-b border-white/10 py-1.5 text-[13px]', b && 'font-bold text-white')}><span>{l}</span><span className="num">{n0(v)}</span></div>
            ))}
            <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-white/10">{r.net > 0 && <><i style={{ flex: r.down, background: '#B8963E' }} /><i style={{ flex: Math.max(0, r.balance), background: '#7FB28C' }} />{r.milestones.map((m, i) => <i key={i} style={{ flex: m.amount, background: '#E9DDBF' }} />)}{r.adjustments.map((a, i) => <i key={'a' + i} style={{ flex: a.amount, background: '#9aa' }} />)}</>}</div>
          </div>
          <div className={cx('flex gap-2.5 rounded-xl border px-4 py-3 text-[13px]', ready ? 'border-[#cfe5d4] bg-[#EEF6EF] text-[#1F6B37]' : 'border-[#F0CFC9] bg-[#FDF3F1] text-[#A2271B]')}>{ready ? <CheckCircle2 size={17} className="mt-0.5 flex-none" /> : <AlertTriangle size={17} className="mt-0.5 flex-none" />}<div><b>{ready ? 'Totals check out' : 'Not ready yet'}</b><p className="opacity-90">{custom ? (!prop.title.trim() ? 'Describe the property (the title of the plan).' : !(leadId || clientName.trim()) && r.check.ok ? 'Add the client name.' : r.check.message) : !unit ? 'Choose a unit to start.' : !plotNo.trim() ? 'Enter the unit number for the plan.' : !(leadId || clientName.trim()) && r.check.ok ? 'Add the client name.' : r.check.message}</p></div></div>
          {started && r.schedule.length > 0 && <Card title="Schedule preview" action={`${r.schedule.length} instalments`}>
            <div className="max-h-56 overflow-y-auto scroll-thin text-[13px]">{r.schedule.map(s => <div key={s.no} className="flex justify-between border-b border-[#F2EFE8] py-1.5"><span className="text-[#888]">{String(s.no).padStart(2, '0')} · {format(new Date(s.due), 'd MMM yyyy')}</span><span className="num font-semibold">{n0(s.amount)}</span></div>)}</div>
          </Card>}
          <div className="flex flex-wrap gap-2">
            <Button variant="gold" size="lg" className="flex-1" disabled={!ready || busy} onClick={() => save(false)} icon={<FileText size={17} />}>{needsApproval ? 'Send for approval' : busy ? 'Building PDF…' : 'Generate PDF'}</Button>
            <Button variant="outline" size="lg" disabled={!ready || !leadId || busy || needsApproval} onClick={() => save(true)} icon={<MessageCircle size={17} />} title={!leadId ? 'Pick a CRM lead first' : ''}>WhatsApp</Button>
          </div>
          <p className="text-center text-xs text-[#8b8f88]">The plan is saved to the client's record and the documents vault.</p>
        </div>
      </div>
    </div>
  )
}
