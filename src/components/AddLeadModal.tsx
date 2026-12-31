import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertTriangle } from 'lucide-react'
import { Button, Field, Input, Modal, Select, Textarea, cx } from './ui'
import { useMe, useProjects, useStore, useUserName } from '../store/useStore'
import { normalizePhone } from '../lib/format'
import { OWN_SOURCES, SOURCE_LABEL, type Lead, type LeadSource } from '../data/types'
import { LIVE, supabase } from '../lib/supabase'

export default function AddLeadModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const me = useMe()!
  const projects = useProjects()
  const nav = useNavigate()
  const { leads, users, addLead, assignLeads, toast } = useStore()
  const name = useUserName()
  const isAgent = me.role === 'agent'
  const blank = { name: '', phone: '', city: '', source: (isAgent ? 'own' : 'own') as LeadSource, ownSource: 'Referral', projectId: projects[0]?.id || '', interest: '', budget: '', notes: '', assignTo: '' }
  const [f, setF] = useState(blank)
  const [err, setErr] = useState('')
  useEffect(() => { if (open) { setF(blank); setErr('') } }, [open]) // eslint-disable-line
  const localDup = useMemo(() => { const p = normalizePhone(f.phone); return p.length >= 12 ? leads.find(l => normalizePhone(l.phone) === p) : undefined }, [f.phone, leads])
  // live mode: agents only see their own leads, so ask the database whether the number exists anywhere
  const [remoteDup, setRemoteDup] = useState<Pick<Lead, 'id' | 'name' | 'source' | 'assignedTo'> | undefined>()
  useEffect(() => {
    setRemoteDup(undefined)
    const p = normalizePhone(f.phone)
    if (!LIVE || localDup || p.length < 12) return
    let stop = false
    const t = setTimeout(() => { void supabase.rpc('lead_by_phone', { p }).then(({ data }) => { if (!stop && data) setRemoteDup(data as any) }) }, 350)
    return () => { stop = true; clearTimeout(t) }
  }, [f.phone, localDup])
  const dup = localDup || remoteDup
  const agents = users.filter(u => u.role === 'agent' && u.active)
  const save = () => {
    if (f.name.trim().length < 2) return setErr('Enter the client name.')
    if (normalizePhone(f.phone).length < 12) return setErr('Enter a valid mobile number.')
    const { lead, duplicate } = addLead({ name: f.name.trim(), phone: f.phone, city: f.city, source: f.source, ownSource: f.source === 'own' ? f.ownSource : undefined, projectId: f.projectId, interest: f.interest || 'General enquiry', budget: f.budget, form: f.notes ? { Notes: f.notes } : undefined }, me.id)
    if (!isAgent && f.assignTo && !duplicate) assignLeads([lead.id], f.assignTo, me.id)
    onClose()
    if (duplicate || remoteDup) toast('Number already in the CRM · sent to the owner to decide', 'warn')
    else { toast(`${lead.name} added`); nav(`/admin/lead/${lead.id}`) }
  }
  return (
    <Modal open={open} onClose={onClose} title={isAgent ? 'Add my own lead' : 'Add a lead'} width={560} footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={save}>{dup ? 'Save & send to owner' : 'Save lead'}</Button></>}>
      <p className="-mt-1 mb-4 text-sm text-[#7b827c]">{isAgent ? 'Your own leads stay with you and appear in the owner\'s view as agent-sourced.' : 'Add a lead that did not come in automatically.'}</p>
      <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2"><Field label="Full name"><Input value={f.name} onChange={e => setF({ ...f, name: e.target.value })} autoFocus /></Field><Field label="Mobile"><Input value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} placeholder="03xx xxxxxxx" inputMode="tel" /></Field></div>
        {dup && <div className="flex gap-2.5 rounded-lg border border-[#F0CFC9] bg-[#FDF3F1] px-3 py-2.5 text-[13px] text-[#7d2a20]"><AlertTriangle size={16} className="mt-0.5 flex-none" /><div><b>This number is already in the CRM.</b> {dup.name} came from {SOURCE_LABEL[dup.source]} and belongs to {dup.assignedTo ? name(dup.assignedTo) : 'the inbox'}. If you save, no second copy is made in anyone's pipeline: the owner decides who keeps this client.</div></div>}
        {!isAgent && <Field label="Source"><Select value={f.source} onChange={e => setF({ ...f, source: e.target.value as LeadSource })}>{(Object.keys(SOURCE_LABEL) as LeadSource[]).map(s => <option key={s} value={s}>{SOURCE_LABEL[s]}</option>)}</Select></Field>}
        {f.source === 'own' && <Field label="How did you get this lead?"><div className="flex flex-wrap gap-1.5">{OWN_SOURCES.map(s => <button type="button" key={s} onClick={() => setF({ ...f, ownSource: s })} className={cx('rounded-full border px-3 py-1.5 text-xs font-semibold', f.ownSource === s ? 'border-gold-500 bg-gold-100 text-gold-700' : 'border-[#E2DED4] text-[#555] hover:border-gold-300')}>{s}</button>)}</div></Field>}
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Project"><Select value={f.projectId} onChange={e => setF({ ...f, projectId: e.target.value })}>{projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
          <Field label="Interested in"><Input value={f.interest} onChange={e => setF({ ...f, interest: e.target.value })} placeholder="e.g. Shop 237" /></Field>
          <Field label="Budget"><Input value={f.budget} onChange={e => setF({ ...f, budget: e.target.value })} placeholder="e.g. 1.4 Cr" /></Field>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="City"><Input value={f.city} onChange={e => setF({ ...f, city: e.target.value })} /></Field>
          {!isAgent && <Field label="Assign to"><Select value={f.assignTo} onChange={e => setF({ ...f, assignTo: e.target.value })}><option value="">Leave in inbox</option>{agents.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</Select></Field>}
        </div>
        <Field label="Notes"><Textarea value={f.notes} onChange={e => setF({ ...f, notes: e.target.value })} placeholder="Referred by…, wants to visit this week…" /></Field>
        {err && <p className="text-sm font-medium text-[#A2271B]">{err}</p>}
      </div>
    </Modal>
  )
}
