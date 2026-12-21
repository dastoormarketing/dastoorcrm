import { useState } from 'react'
import { ArrowDown, ArrowUp, Pencil, Plus, ShieldCheck, Trash2, Zap } from 'lucide-react'
import { Avatar, Badge, Bar, Button, Card, Field, Input, Modal, PageHeader, Select, Toggle, cx } from '../../../components/ui'
import { useMe, useStore } from '../../../store/useStore'
import { SALES_PROJECTS } from '../../../data/seed'
import { SOURCE_LABEL, type LeadSource, type Rule } from '../../../data/types'
import { LIVE } from '../../../lib/supabase'

const SOURCES: LeadSource[] = ['facebook', 'instagram', 'whatsapp', 'website', 'portal']
type Form = { kind: 'assign' | 'escalate' | 'own'; sources: LeadSource[]; project: string; keyword: string; minBudget: string; night: boolean; action: 'turn' | 'agent' | 'owner'; agent: string; minutes: string }
const blank: Form = { kind: 'assign', sources: ['facebook'], project: '', keyword: '', minBudget: '', night: false, action: 'turn', agent: '', minutes: '15' }

export default function Rules() {
  const me = useMe()!
  const { rules: raw, users, leads, activities, toggleRule, addRule, updateRule, moveRule, deleteRule, updateUser, simulateIncomingLead, toast } = useStore()
  const rules = [...raw].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
  const [open, setOpen] = useState<null | 'new' | Rule>(null)
  const [f, setF] = useState<Form>(blank)
  const agents = users.filter(u => u.role === 'agent' && u.active)
  const openCount = (id: string) => leads.filter(l => l.assignedTo === id && !['booked', 'lost'].includes(l.stage)).length
  const day = Date.now() - 864e5
  const auto = activities.filter(a => a.type === 'assign' && !a.userId && +new Date(a.at) > day).length
  const manual = activities.filter(a => a.type === 'assign' && a.userId && +new Date(a.at) > day).length
  const editable = me.role === 'owner' || me.role === 'manager'

  const edit = (r: Rule) => {
    setF({ kind: r.kind || 'assign', sources: r.match?.sources || [], project: r.match?.projectId || '', keyword: r.match?.keyword || '', minBudget: r.match?.minBudgetCr != null ? String(r.match.minBudgetCr) : '', night: !!r.match?.night, action: r.action || 'turn', agent: r.agentId || '', minutes: String(r.minutes || 15) })
    setOpen(r)
  }
  const save = () => {
    const agent = users.find(u => u.id === f.agent)
    let patch: Omit<Rule, 'id' | 'on' | 'order'>
    if (f.kind === 'escalate') {
      const m = Math.max(5, +f.minutes || 15)
      patch = { kind: 'escalate', minutes: m, when: [`Not contacted in ${m} min`], then: 'Move to the next agent and alert the owner' }
    } else if (f.kind === 'own') {
      patch = { kind: 'own', when: ['Agent-added lead'], then: 'Stays with the agent who added it · owner notified' }
    } else {
      if (f.action === 'agent' && !agent) return toast('Choose the agent', 'warn')
      const budget = f.minBudget ? +f.minBudget.replace(/[^\d.]/g, '') : undefined
      const when = [...f.sources.map(s => SOURCE_LABEL[s]), ...(f.project ? [`Project: ${SALES_PROJECTS.find(p => p.id === f.project)?.name}`] : []), ...(f.keyword.trim() ? [`Interested in: ${f.keyword.trim()}`] : []), ...(budget ? [`Budget ${budget} Crore or more`] : []), ...(f.night ? ['Arrives 9 pm – 9 am'] : [])]
      if (!when.length) return toast('Choose at least one condition', 'warn')
      patch = {
        kind: 'assign', match: { sources: f.sources.length ? f.sources : undefined, projectId: f.project || undefined, keyword: f.keyword.trim() || undefined, minBudgetCr: budget, night: f.night || undefined },
        action: f.action, agentId: f.action === 'agent' ? f.agent : undefined, when,
        then: f.action === 'turn' ? 'Share in turn between on-duty agents' : f.action === 'owner' ? (f.night ? 'Keep in owner inbox until 9 am, then share in turn' : 'Keep in the owner inbox') : `Assign to ${agent!.name}`,
      }
    }
    if (open === 'new') { addRule(patch); toast('Rule added') }
    else if (open) { updateRule(open.id, { ...patch, match: patch.match, agentId: patch.agentId }); toast('Rule saved') }
    setOpen(null)
  }
  const test = () => { const l = simulateIncomingLead(); toast(l.assignedTo ? `Test ${SOURCE_LABEL[l.source]} lead auto-assigned to ${users.find(u => u.id === l.assignedTo)?.name}` : l.heldUntil ? 'Test lead held in the inbox until 9 am' : 'Test lead kept in the inbox (no rule matched)') }
  const toggleSource = (s: LeadSource) => setF(x => ({ ...x, sources: x.sources.includes(s) ? x.sources.filter(y => y !== s) : [...x.sources, s] }))

  return (
    <div className="mx-auto max-w-[1300px] p-5 lg:p-8">
      <PageHeader title="Assignment rules" sub="Leads reach the right person even when the owner is busy. Rules run from top to bottom; the first one that matches decides." actions={<>{!LIVE && <Button variant="outline" icon={<Zap size={15} />} onClick={test}>Test the rules</Button>}{editable && <Button icon={<Plus size={15} />} onClick={() => { setF(blank); setOpen('new') }}>New rule</Button>}</>} />
      <div className="grid gap-5 lg:grid-cols-[1.45fr_1fr]">
        <Card title="Rules" action={`${rules.filter(r => r.on).length} active`}>
          {!rules.length && <p className="py-6 text-center text-sm text-[#999]">No rules yet. {LIVE && me.role === 'owner' ? 'Load the standard rules from Settings → Starting data, or add your own.' : 'Add one to start routing leads automatically.'}</p>}
          <div className="space-y-2.5">{rules.map((r, i) => (
            <div key={r.id} className={cx('flex items-center gap-3 rounded-xl border px-4 py-3.5 transition', r.on ? 'border-[#ECE8DE] bg-white' : 'border-[#ECE8DE] bg-[#FAF9F6] opacity-60')}>
              <div className="flex flex-col items-center gap-0.5">
                {editable && <button disabled={i === 0} onClick={() => moveRule(r.id, -1)} className="rounded p-0.5 text-[#aaa] hover:text-brand-700 disabled:opacity-20" aria-label="Move up"><ArrowUp size={12} /></button>}
                <span className="flex h-7 w-7 flex-none items-center justify-center rounded-lg bg-gold-100 text-sm font-extrabold text-gold-700">{i + 1}</span>
                {editable && <button disabled={i === rules.length - 1} onClick={() => moveRule(r.id, 1)} className="rounded p-0.5 text-[#aaa] hover:text-brand-700 disabled:opacity-20" aria-label="Move down"><ArrowDown size={12} /></button>}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-extrabold tracking-wider text-[#9a9f98]">WHEN</p>
                <div className="mb-2 mt-1 flex flex-wrap gap-1.5">{r.when.map(w => <Badge key={w} tone={/facebook/i.test(w) ? 'blue' : /instagram/i.test(w) ? 'purple' : /whatsapp/i.test(w) ? 'green' : /not contacted/i.test(w) ? 'red' : /agent/i.test(w) ? 'gold' : 'gray'}>{w}</Badge>)}</div>
                <p className="text-[13px]"><span className="mr-1.5 text-[10px] font-extrabold tracking-wider text-[#9a9f98]">THEN</span>{r.then}</p>
                {r.action === 'agent' && !users.find(u => u.id === r.agentId && u.active) && <p className="mt-1 text-[11px] font-semibold text-[#9A5B05]">No active agent chosen. Edit this rule to pick one.</p>}
              </div>
              <div className="flex items-center gap-1">
                {editable && r.kind !== 'own' && <button onClick={() => edit(r)} className="rounded-lg p-1.5 text-[#999] hover:bg-brand-50 hover:text-brand-700" aria-label="Edit rule"><Pencil size={14} /></button>}
                {editable && !['r1', 'r2', 'r3', 'r4', 'r5', 'r6'].includes(r.id) && <button onClick={() => { deleteRule(r.id); toast('Rule deleted') }} className="rounded-lg p-1.5 text-[#999] hover:bg-[#FDF3F1] hover:text-[#B23B2E]" aria-label="Delete rule"><Trash2 size={14} /></button>}
                <Toggle on={r.on} onChange={() => { if (!editable) return toast('Only the owner or manager can change rules', 'warn'); if (!r.on && r.action === 'agent' && !users.find(u => u.id === r.agentId && u.active)) return edit(r); toggleRule(r.id); toast(`Rule ${i + 1} ${r.on ? 'switched off' : 'switched on'}`) }} label={`Rule ${i + 1}`} />
              </div>
            </div>
          ))}</div>
        </Card>
        <div className="space-y-5">
          <Card title="Who is on duty today" action="open leads / capacity">
            <div className="divide-y divide-[#F0EDE6]">{agents.map(a => { const o = openCount(a.id); return (
              <div key={a.id} className="flex items-center gap-3 py-2.5"><span className="relative"><Avatar user={a} size={32} /><i className={cx('absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white', a.onDuty ? 'bg-[#2E9A57]' : 'bg-[#bbb]')} /></span>
                <div className="flex-1"><p className="text-sm font-semibold">{a.name}</p><div className="mt-1 flex items-center gap-2"><Bar value={o} max={a.capacity} color={o / a.capacity > 0.7 ? '#B23B2E' : '#3F6B4A'} h={6} /><span className="w-16 flex-none text-[11px] text-[#888]">{o}/{a.capacity} open</span></div></div>
                <Toggle on={a.onDuty} onChange={v => { if (!editable) return; updateUser(a.id, { onDuty: v }); toast(`${a.name} is now ${v ? 'on' : 'off'} duty`) }} label={`${a.name} on duty`} /></div>) })}{!agents.length && <p className="py-4 text-sm text-[#999]">No sales agents yet. Add them in Settings → Team accounts.</p>}</div>
            <p className="mt-3 text-xs text-[#888]">Agents who are off duty are skipped by the rules. "Share in turn" gives the lead to the on-duty agent with the fewest open leads.</p>
          </Card>
          <div className="flex gap-3 rounded-xl bg-gradient-to-br from-brand-700 to-brand-600 p-5 text-[#dfe8e1]"><ShieldCheck className="flex-none text-gold-300" /><div><p className="font-bold text-white">The owner always has the final word</p><p className="mt-1 text-sm">Any lead can be reassigned by hand at any time, and every automatic assignment is recorded in the activity log.</p></div></div>
          <Card title="Last 24 hours"><div className="grid grid-cols-2 gap-3">{[[auto, 'assigned by rules'], [manual, 'assigned by hand']].map(([v, l]) => <div key={l as string} className="rounded-xl bg-[#F6F4EE] px-4 py-3"><p className="num text-2xl font-extrabold text-brand-700">{v}</p><p className="text-xs text-[#777]">{l}</p></div>)}</div></Card>
        </div>
      </div>
      <Modal open={!!open} onClose={() => setOpen(null)} title={open === 'new' ? 'New rule' : 'Edit rule'} width={500} footer={<><Button variant="outline" onClick={() => setOpen(null)}>Cancel</Button><Button onClick={save}>{open === 'new' ? 'Add rule' : 'Save rule'}</Button></>}>
        <div className="space-y-3.5">
          {open === 'new' && <Field label="Type of rule"><Select value={f.kind} onChange={e => setF({ ...f, kind: e.target.value as Form['kind'] })}><option value="assign">Route new leads</option><option value="escalate">Move leads nobody contacted in time</option></Select></Field>}
          {f.kind === 'escalate' ? (
            <Field label="Move the lead to the next agent if nobody contacts it within (minutes)" hint="The owner and the agent are alerted. A lead is moved once."><Input value={f.minutes} onChange={e => setF({ ...f, minutes: e.target.value.replace(/\D/g, '') })} inputMode="numeric" /></Field>
          ) : <>
            <Field label="When a lead comes from" hint="None selected = any source"><div className="flex flex-wrap gap-1.5">{SOURCES.map(s => <button type="button" key={s} onClick={() => toggleSource(s)} className={cx('rounded-full border px-3 py-1.5 text-xs font-semibold', f.sources.includes(s) ? 'border-brand-700 bg-brand-700 text-white' : 'border-[#E2DED4] text-[#555] hover:border-brand-300')}>{SOURCE_LABEL[s]}</button>)}</div></Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="For project"><Select value={f.project} onChange={e => setF({ ...f, project: e.target.value })}><option value="">Any project</option>{SALES_PROJECTS.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
              <Field label="Interested in contains" hint="e.g. shop, 10 marla"><Input value={f.keyword} onChange={e => setF({ ...f, keyword: e.target.value })} /></Field>
            </div>
            <div className="grid items-end gap-3 sm:grid-cols-2">
              <Field label="Budget at least (Crore)" hint="Leave empty for any budget"><Input value={f.minBudget} onChange={e => setF({ ...f, minBudget: e.target.value })} inputMode="decimal" /></Field>
              <label className="mb-2 flex cursor-pointer items-center gap-2 text-sm"><input type="checkbox" checked={f.night} onChange={e => setF({ ...f, night: e.target.checked })} className="h-4 w-4 accent-[#1E3A24]" />Only between 9 pm and 9 am</label>
            </div>
            <Field label="Then"><Select value={f.action} onChange={e => setF({ ...f, action: e.target.value as Form['action'] })}><option value="turn">Share in turn between on-duty agents</option><option value="agent">Assign to one agent</option><option value="owner">{f.night ? 'Keep in the owner inbox until 9 am, then share in turn' : 'Keep in the owner inbox'}</option></Select></Field>
            {f.action === 'agent' && <Field label="Agent" hint="If they are off duty, the lead is shared in turn instead."><Select value={f.agent} onChange={e => setF({ ...f, agent: e.target.value })}><option value="">Choose…</option>{agents.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</Select></Field>}
          </>}
        </div>
      </Modal>
    </div>
  )
}
