import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { format, addDays, setHours, setMinutes } from 'date-fns'
import { ArrowLeft, CalendarDays, Download, FileText, Flame, Inbox, MessageCircle, Phone, StickyNote, UserCheck, X, Users, AlertTriangle, CheckCircle2, ArrowRight } from 'lucide-react'
import { Avatar, Badge, Button, Card, Field, Input, Modal, Select, SourceChip, StageBadge, Textarea, cx } from '../../../components/ui'
import { useMe, useProjects, useStore, useUserName } from '../../../store/useStore'
import { ago, fmtDate, dayLabel, prettyPhone, maskPhone, pkrShort } from '../../../lib/format'
import { downloadPlan } from '../../../lib/docs'
import { LOST_REASONS, STAGE_LABEL, type ActivityType, type Stage } from '../../../data/types'

const STEPS: Stage[] = ['new', 'contacted', 'interested', 'visit', 'negotiation', 'booked']
const ICON: Partial<Record<ActivityType, [any, string]>> = { created: [Inbox, '#3B5FB0'], assign: [UserCheck, '#1E3A24'], call: [Phone, '#3F6B4A'], whatsapp: [MessageCircle, '#2E9A57'], note: [StickyNote, '#8A918B'], stage: [ArrowRight, '#6C8E75'], plan: [FileText, '#B8963E'], visit: [CalendarDays, '#B8963E'], lost: [X, '#B23B2E'], booked: [CheckCircle2, '#1F8A4C'], hold: [CalendarDays, '#E39A1F'], approval: [FileText, '#B8963E'] }

export default function LeadDetail() {
  const { id } = useParams()
  const me = useMe()!
  const projects = useProjects()
  const nav = useNavigate()
  const { leads, users, activities, plans, chats, setStage, logContact, setFollowUp, assignLeads, updateLead, toast } = useStore()
  const name = useUserName()
  const lead = leads.find(l => l.id === id)
  const [composer, setComposer] = useState<'note' | 'call'>('call'); const [text, setText] = useState(''); const [mins, setMins] = useState('5')
  const [fu, setFu] = useState(false); const [fuAt, setFuAt] = useState(''); const [fuNote, setFuNote] = useState(''); const [fuType, setFuType] = useState<'call' | 'visit' | 'whatsapp'>('call')
  const [lost, setLost] = useState(false); const [reason, setReason] = useState(LOST_REASONS[0])
  if (!lead) return <div className="p-10 text-center"><p className="font-bold text-brand-700">Lead not found</p><Link to="/admin/overview" className="text-sm text-gold-700 underline">Back to overview</Link></div>
  const allowed = me.role === 'owner' || me.role === 'manager' || lead.assignedTo === me.id || lead.addedBy === me.id
  if (!allowed) return <div className="p-10 text-center"><p className="font-bold text-brand-700">This lead belongs to another agent</p><p className="text-sm text-[#888]">Ask the owner if it should be reassigned to you.</p></div>
  const isOwner = me.role === 'owner' || me.role === 'manager'
  const feed = activities.filter(a => a.leadId === lead.id)
  const leadPlans = plans.filter(p => p.leadId === lead.id)
  const unread = chats.filter(c => c.leadId === lead.id && c.from === 'client' && !c.read).length
  const proj = projects.find(p => p.id === lead.projectId)
  const stepIdx = STEPS.indexOf(lead.stage)
  const openFu = (type: 'call' | 'visit' | 'whatsapp' = 'call') => { setFuType(type); setFuAt(format(setMinutes(setHours(addDays(new Date(), 1), type === 'visit' ? 11 : 18), 0), "yyyy-MM-dd'T'HH:mm")); setFuNote(type === 'visit' ? `Site visit · ${lead.interest}` : ''); setFu(true) }
  const post = () => {
    if (!text.trim() && composer === 'note') return toast('Write the note first', 'warn')
    logContact(lead.id, composer, composer === 'call' ? `Call · ${mins} min${text.trim() ? ` · ${text.trim()}` : ''}` : text.trim(), me.id)
    setText(''); toast(composer === 'call' ? 'Call logged' : 'Note added')
  }
  const canMove = (st: Stage) => st !== 'booked' || isOwner || lead.assignedTo === me.id
  return (
    <div className="mx-auto max-w-[1400px] p-5 lg:p-8">
      <button onClick={() => nav(-1)} className="mb-3 inline-flex items-center gap-1.5 text-sm text-[#7b827c] hover:text-brand-700"><ArrowLeft size={15} /> Back</button>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-extrabold text-brand-700">{lead.name}</h1><SourceChip source={lead.source} ownSource={lead.ownSource} /><StageBadge stage={lead.stage} />
        <button onClick={() => updateLead(lead.id, { hot: !lead.hot })} className={cx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold', lead.hot ? 'bg-gold-100 text-gold-700' : 'bg-[#F0EEE8] text-[#999] hover:text-gold-700')}><Flame size={12} />{lead.hot ? 'Hot' : 'Mark hot'}</button>
      </div>
      {lead.duplicateOf && <div className="mb-4 flex items-center gap-2.5 rounded-xl border border-[#F0CFC9] bg-[#FDF3F1] px-4 py-3 text-sm text-[#7d2a20]"><AlertTriangle size={17} /> This number already exists in the CRM. {isOwner ? <Link to="/admin/leads?view=duplicates" className="font-semibold underline">Decide who keeps the client</Link> : 'The owner will decide who keeps the client.'}</div>}
      <div className="grid gap-5 xl:grid-cols-[280px_1fr_280px]">
        <div className="space-y-5">
          <Card className="text-center" pad={false}><div className="rounded-t-xl bg-gradient-to-b from-gold-50 to-white px-5 pb-5 pt-6">
            <Avatar name={lead.name} size={60} color="#B8963E" /><p className="mt-3 text-lg font-extrabold text-brand-700">{lead.name}</p>
            <p className="text-sm text-[#777]">{isOwner || lead.assignedTo === me.id ? prettyPhone(lead.phone) : maskPhone(lead.phone)}{lead.city ? ` · ${lead.city}` : ''}</p>
            <div className="mt-4 flex justify-center gap-2">
              <a href={`tel:${lead.phone}`} onClick={() => setTimeout(() => setComposer('call'), 0)} title="Call"><Button size="sm" icon={<Phone size={14} />}>Call</Button></a>
              <Link to={`/admin/whatsapp?lead=${lead.id}`}><Button size="sm" className="bg-[#2E9A57] hover:bg-[#278548]" icon={<MessageCircle size={14} />}>Chat{unread ? ` (${unread})` : ''}</Button></Link>
              <Button size="sm" variant="outline" icon={<CalendarDays size={14} />} onClick={() => openFu('visit')}>Visit</Button>
            </div></div>
          </Card>
          {lead.form && <Card title={lead.source === 'website' ? 'Website message' : `${lead.source === 'instagram' ? 'Instagram' : lead.source === 'facebook' ? 'Facebook' : ''} form answers`}><div className="grid gap-2.5 text-sm sm:grid-cols-3 xl:grid-cols-1">{Object.entries(lead.form).map(([k, v]) => <div key={k}><p className="text-[11px] text-[#8b8f88]">{k}</p><p className="font-semibold">{v}</p></div>)}</div></Card>}
          <Card title="Details">
            <div className="grid gap-3 text-sm sm:grid-cols-3 xl:grid-cols-1">
              {[['Project', proj?.name], ['Interested in', lead.interest], ['Budget', lead.budget || '—'], ['Campaign', lead.campaign || '—'], ['Received', `${fmtDate(lead.createdAt)} · ${ago(lead.createdAt)}`]].map(([k, v]) => <div key={k}><p className="text-[11px] text-[#8b8f88]">{k}</p><p className="font-semibold">{v}</p></div>)}
              <div><p className="text-[11px] text-[#8b8f88]">Assigned to</p>{isOwner ? <Select value={lead.assignedTo || ''} onChange={e => { if (e.target.value) { assignLeads([lead.id], e.target.value, me.id); toast(`Reassigned to ${name(e.target.value)}`) } }} className="mt-1 py-1.5"><option value="" disabled>Not assigned</option>{users.filter(u => u.role === 'agent' && u.active).map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</Select> : <p className="font-semibold">{name(lead.assignedTo)}</p>}</div>
            </div>
          </Card>
        </div>

        <div className="space-y-5">
          <Card title="Stage" action={lead.stage === 'lost' ? <Badge tone="red">Lost · {lead.lostReason}</Badge> : `${Math.max(1, Math.round((Date.now() - +new Date(lead.createdAt)) / 864e5))} days in pipeline`}>
            <div className="flex gap-1.5">{STEPS.map((st, i) => <button key={st} disabled={!canMove(st)} onClick={() => { if (st === lead.stage) return; if (st === 'booked') return nav(`/admin/pipeline?book=${lead.id}`); setStage(lead.id, st, me.id); toast(`Moved to ${STAGE_LABEL[st]}`) }} className="group flex-1 text-center"><div className={cx('h-2 rounded-full transition', lead.stage !== 'lost' && i <= stepIdx ? 'bg-brand-500' : 'bg-[#E6E2D8] group-hover:bg-brand-200')} /><span className={cx('mt-1.5 block text-[11px]', st === lead.stage ? 'font-extrabold text-brand-700' : 'text-[#999]')}>{STAGE_LABEL[st]}</span></button>)}</div>
            {lead.stage === 'lost' && <Button size="sm" variant="outline" className="mt-3" onClick={() => { setStage(lead.id, 'contacted', me.id); toast('Lead re-opened') }}>Re-open lead</Button>}
          </Card>
          <Card title="Activity" action="logged automatically">
            <div className="mb-5 rounded-xl border border-line p-3">
              <div className="mb-2 flex gap-1.5">{(['call', 'note'] as const).map(c => <button key={c} onClick={() => setComposer(c)} className={cx('rounded-full px-3 py-1 text-xs font-semibold', composer === c ? 'bg-brand-700 text-white' : 'bg-[#F2EFE6] text-[#555]')}>{c === 'call' ? 'Log a call' : 'Add a note'}</button>)}</div>
              <Textarea value={text} onChange={e => setText(e.target.value)} placeholder={composer === 'call' ? 'What did the client say?' : 'Write a note for the record…'} className="min-h-[64px] border-0 px-1 focus:ring-0" />
              <div className="mt-2 flex flex-wrap items-center gap-2">{composer === 'call' && <label className="flex items-center gap-1.5 text-xs text-[#777]">Duration <input value={mins} onChange={e => setMins(e.target.value.replace(/\D/g, ''))} className="w-12 rounded border border-[#DCD8CD] px-1.5 py-0.5 text-center" /> min</label>}<Button size="sm" variant="outline" className="ml-auto" icon={<CalendarDays size={13} />} onClick={() => openFu('call')}>Set follow-up</Button><Button size="sm" onClick={post}>Save</Button></div>
            </div>
            <div className="relative space-y-4 before:absolute before:bottom-2 before:left-[15px] before:top-2 before:w-px before:bg-[#EAE6DC]">
              {feed.map(a => { const [I, c] = ICON[a.type] || [StickyNote, '#999']; return (
                <div key={a.id} className="relative flex gap-3"><span className="z-10 flex h-8 w-8 flex-none items-center justify-center rounded-full text-white ring-4 ring-white" style={{ background: c }}><I size={14} /></span><div className="pt-0.5 text-[13px]"><p>{a.text}</p><p className="text-[11px] text-[#999]">{a.userId ? name(a.userId) : 'Automatic'} · {dayLabel(a.at)}</p></div></div>) })}
            </div>
          </Card>
        </div>

        <div className="space-y-5">
          <div className={cx('rounded-xl border p-4', lead.nextFollowUp && new Date(lead.nextFollowUp.at) < new Date() ? 'border-[#F0CFC9] bg-[#FDF5F3]' : 'border-gold-200 bg-gold-50')}>
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-gold-700">Next follow-up</p>
            {lead.nextFollowUp ? <><p className={cx('mt-1 text-[15px] font-extrabold', new Date(lead.nextFollowUp.at) < new Date() ? 'text-[#A2271B]' : 'text-brand-700')}>{new Date(lead.nextFollowUp.at) < new Date() ? 'Overdue · ' : ''}{dayLabel(lead.nextFollowUp.at)}</p><p className="text-xs text-[#6d6550]">{lead.nextFollowUp.note}</p></> : <p className="mt-1 text-sm text-[#888]">{['booked', 'lost'].includes(lead.stage) ? 'Closed lead' : 'Not set. Every open lead should have one.'}</p>}
            {!['booked', 'lost'].includes(lead.stage) && <button onClick={() => openFu('call')} className="mt-2 text-xs font-semibold text-gold-700 hover:underline">{lead.nextFollowUp ? 'Change' : 'Set follow-up'}</button>}
          </div>
          <Card title="Quick actions">
            <div className="space-y-1.5">
              {[[Phone, 'Log a call', () => setComposer('call')], [MessageCircle, 'Send WhatsApp', () => nav(`/admin/whatsapp?lead=${lead.id}`)], [CalendarDays, 'Book site visit', () => openFu('visit')], [FileText, 'Create payment plan', () => nav(`/admin/payment-plans/new?lead=${lead.id}`)], [X, 'Mark as lost', () => setLost(true)]].map(([I, l, f]: any) => <button key={l} onClick={f} disabled={l === 'Mark as lost' && lead.stage === 'lost'} className="flex w-full items-center gap-2.5 rounded-lg bg-[#F6F4EE] px-3 py-2.5 text-[13px] font-semibold text-brand-700 hover:bg-[#EEEADF] disabled:opacity-40"><I size={15} />{l}</button>)}
            </div>
          </Card>
          <Card title="Plans sent">{leadPlans.length ? <div className="space-y-2.5">{leadPlans.map(p => <div key={p.id} className="flex items-center gap-2.5"><span className="flex h-9 w-8 items-center justify-center rounded bg-[#F7E9E6] text-[9px] font-bold text-[#B23B2E]">PDF</span><div className="min-w-0 flex-1 text-[13px]"><b>{p.ref}</b><p className="truncate text-[11px] text-[#888]">{p.unitLabel.split(' · ')[0]} · {pkrShort(p.net)} · {p.status === 'pending' ? 'awaiting approval' : p.opened ? 'opened' : 'sent'}</p></div><button onClick={() => p.status === 'issued' ? downloadPlan(p) : toast('Waiting for the owner to approve the discount', 'warn')} className="text-[#888] hover:text-brand-700" aria-label="Download"><Download size={15} /></button></div>)}</div> : <p className="text-sm text-[#999]">No plan sent yet.</p>}</Card>
          {lead.stage === 'booked' && <Card title="Booking"><p className="text-sm"><b>{lead.bookedValue ? pkrShort(lead.bookedValue) : 'Booked'}</b>{lead.unitKey ? ` · ${lead.unitKey.split(':').pop()}` : ''}</p></Card>}
        </div>
      </div>

      <Modal open={fu} onClose={() => setFu(false)} title={fuType === 'visit' ? 'Book a site visit' : 'Set the next follow-up'} width={440} footer={<><Button variant="outline" onClick={() => setFu(false)}>Cancel</Button><Button onClick={() => { if (!fuAt) return; setFollowUp(lead.id, new Date(fuAt).toISOString(), fuNote, me.id, fuType); if (fuType === 'visit' && ['new', 'contacted', 'interested'].includes(lead.stage)) setStage(lead.id, 'visit', me.id); setFu(false); toast(fuType === 'visit' ? 'Site visit booked · added to the calendar' : 'Follow-up set') }}>Save</Button></>}>
        <div className="space-y-3">
          <Field label="Type"><div className="flex gap-1.5">{(['call', 'whatsapp', 'visit'] as const).map(t => <button key={t} onClick={() => setFuType(t)} className={cx('flex-1 rounded-lg border px-3 py-2 text-sm font-semibold', fuType === t ? 'border-brand-700 bg-brand-50 text-brand-700' : 'border-line text-[#666]')}>{t === 'call' ? 'Call' : t === 'whatsapp' ? 'WhatsApp' : 'Site visit'}</button>)}</div></Field>
          <Field label="When"><Input type="datetime-local" value={fuAt} onChange={e => setFuAt(e.target.value)} /></Field>
          <Field label="Note"><Input value={fuNote} onChange={e => setFuNote(e.target.value)} placeholder="e.g. Discuss the plan with his brother" /></Field>
        </div>
      </Modal>
      <Modal open={lost} onClose={() => setLost(false)} title={`Why was ${lead.name} lost?`} width={440} footer={<><Button variant="outline" onClick={() => setLost(false)}>Cancel</Button><Button variant="danger" onClick={() => { setStage(lead.id, 'lost', me.id, { lostReason: reason }); setLost(false); toast('Marked as lost') }}>Mark as lost</Button></>}>
        <div className="grid grid-cols-2 gap-2">{LOST_REASONS.map(r => <button key={r} onClick={() => setReason(r)} className={cx('rounded-lg border px-3 py-2.5 text-left text-sm', reason === r ? 'border-[#B23B2E] bg-[#FDF3F1] font-semibold text-[#A2271B]' : 'border-line hover:bg-[#FAF9F6]')}>{r}</button>)}</div>
      </Modal>
    </div>
  )
}
