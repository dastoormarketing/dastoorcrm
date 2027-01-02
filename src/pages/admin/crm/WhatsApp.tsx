import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Check, CheckCheck, FileText, MapPin, MessageSquareText, Phone, Search, Send, CalendarDays } from 'lucide-react'
import { Avatar, Button, Empty, Field, Modal, Select, SourceChip, Tabs, cx } from '../../../components/ui'
import { useMe, useStore, useUserName } from '../../../store/useStore'
import { downloadPlan } from '../../../lib/docs'
import { fmtTime, prettyPhone, dayLabel } from '../../../lib/format'
import { plotSnapshot } from '../../../lib/snapshot'
import { useAllUnits } from '../../../lib/units'
import { STAGE_LABEL, STAGES, onBuiltinPlan, type Stage } from '../../../data/types'
import { LIVE } from '../../../lib/supabase'

const SAVED = [
  ['Greeting', 'Assalam o Alaikum! Thank you for contacting Dastoor Marketing & Builders. How can I help you today?'],
  ['Price list', 'Here is the current price list. Prices are per square foot and plans start from 25% down payment.'],
  ['Site visit', 'We arrange site visits every day except Friday. Which day and time suits you?'],
  ['Location', 'Faisal Hills is on the main GT Road near Islamabad. I can share the exact plot on the master plan.'],
  ['Follow-up', 'Just checking in. Did you get a chance to look at the payment plan? Happy to answer any questions.'],
]

function PlotImage({ x, y, label }: { x: number; y: number; label: string }) {
  const [src, setSrc] = useState('')
  useEffect(() => { plotSnapshot(x, y, label, 520, 300).then(setSrc) }, [x, y, label])
  return src ? <img src={src} alt={label} className="mb-1.5 h-36 w-full rounded-lg object-cover" /> : <div className="mb-1.5 h-36 animate-pulse rounded-lg bg-[#e4dfd3]" />
}

export default function WhatsApp() {
  const me = useMe()!
  const [params, setParams] = useSearchParams()
  const { leads, chats, plans, sendChat, logClientReply, markChatRead, setStage, setFollowUp, toast } = useStore()
  const name = useUserName()
  const units = useAllUnits()
  const isAgent = me.role === 'agent'
  const [tab, setTab] = useState<'all' | 'unread'>('all'); const [q, setQ] = useState('')
  const [text, setText] = useState('')
  const [planPick, setPlanPick] = useState(false); const [plotPick, setPlotPick] = useState(false); const [plotQ, setPlotQ] = useState('')
  const sel = params.get('lead')
  const scroller = useRef<HTMLDivElement>(null)
  const myLeads = useMemo(() => leads.filter(l => (isAgent ? l.assignedTo === me.id : true) && l.stage !== 'lost'), [leads, isAgent, me.id])
  const threads = useMemo(() => {
    const t = myLeads.map(l => { const msgs = chats.filter(c => c.leadId === l.id); return { l, last: msgs[msgs.length - 1], unread: msgs.filter(c => c.from === 'client' && !c.read).length } }).filter(x => x.last || x.l.id === sel)
    return t.filter(x => (tab === 'all' || x.unread) && (!q || x.l.name.toLowerCase().includes(q.toLowerCase()))).sort((a, b) => +new Date(b.last?.at || 0) - +new Date(a.last?.at || 0))
  }, [myLeads, chats, tab, q, sel])
  const lead = leads.find(l => l.id === sel)
  const msgs = chats.filter(c => c.leadId === sel)
  useEffect(() => { if (sel) markChatRead(sel) }, [sel, msgs.length]) // eslint-disable-line
  useEffect(() => { scroller.current?.scrollTo({ top: 1e6, behavior: 'smooth' }) }, [sel, msgs.length])
  const send = () => { if (!lead || !text.trim()) return; sendChat(lead.id, text.trim(), me.id); setText('') }
  const logReply = () => { if (!lead || !text.trim()) return; logClientReply(lead.id, text.trim(), me.id); setText(''); toast('Client reply saved on the lead') }
  const leadPlans = plans.filter(p => p.leadId === sel && p.status === 'issued')
  const plotHits = plotQ.trim() ? units.filter(u => onBuiltinPlan(u) && u.number === `Plot ${plotQ.trim().toUpperCase()}`).slice(0, 8) : []
  return (
    <div className="flex h-[calc(100dvh-64px)]">
      <aside className={cx('w-full flex-none flex-col border-r border-line bg-white md:flex md:w-[320px]', sel ? 'hidden' : 'flex')}>
        <div className="border-b border-line p-3">
          <div className="mb-2 flex items-center justify-between px-1"><h1 className="text-lg font-extrabold text-brand-700">WhatsApp</h1><span className="flex items-center gap-1.5 text-[11px] font-semibold text-[#1B7A3E]" title={LIVE ? "Send opens WhatsApp with the message ready; the message is saved on the lead" : ""}><i className="h-2 w-2 rounded-full bg-[#2E9A57]" />{LIVE ? "Sends through your WhatsApp" : "Business number connected (demo)"}</span></div>
          <div className="flex items-center gap-2 rounded-lg bg-[#F4F2EC] px-3 py-2"><Search size={15} className="text-[#999]" /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Search chats" className="w-full bg-transparent text-sm outline-none" /></div>
          <div className="mt-2"><Tabs value={tab} onChange={setTab} tabs={[{ id: 'all', label: 'All' }, { id: 'unread', label: 'Unread', count: threads.filter(t => t.unread).length }]} /></div>
        </div>
        <div className="scroll-thin flex-1 overflow-y-auto">
          {threads.map(({ l, last, unread }) => (
            <button key={l.id} onClick={() => setParams({ lead: l.id })} className={cx('flex w-full gap-3 border-b border-[#F2EFE8] px-4 py-3 text-left hover:bg-[#FAF8F2]', sel === l.id && 'bg-[#F4EFE2] shadow-[inset_3px_0_0_#B8963E]')}>
              <Avatar name={l.name} size={38} color={['#3F6B4A', '#7A5BA8', '#2F6FB0', '#C2477F', '#B8963E'][l.name.length % 5]} />
              <div className="min-w-0 flex-1"><div className="flex justify-between gap-2"><b className="truncate text-[13px]">{l.name}</b><span className={cx('flex-none text-[10px]', unread ? 'font-bold text-[#2E9A57]' : 'text-[#999]')}>{last ? fmtTime(last.at) : ''}</span></div>
                <div className="flex items-center justify-between gap-2"><span className="truncate text-xs text-[#777]">{last ? `${last.from === 'agent' ? 'You: ' : ''}${last.attachment ? `📎 ${last.attachment.name}` : last.text}` : 'No messages yet'}</span>{unread > 0 && <span className="flex-none rounded-full bg-[#2E9A57] px-1.5 text-[10px] font-bold text-white">{unread}</span>}</div></div>
            </button>
          ))}
          {!threads.length && <p className="p-6 text-center text-sm text-[#999]">No conversations.</p>}
        </div>
      </aside>
      {lead ? (
        <div className="chat-bg flex min-w-0 flex-1 flex-col">
          <div className="flex items-center gap-3 border-b border-line bg-white px-4 py-2.5">
            <button onClick={() => setParams({})} className="md:hidden" aria-label="Back"><ArrowLeft size={18} /></button>
            <Avatar name={lead.name} size={36} color="#3F6B4A" />
            <div className="min-w-0 flex-1"><b className="text-sm">{lead.name}</b><p className="text-[11px] text-[#888]">{prettyPhone(lead.phone)} · {STAGE_LABEL[lead.stage]} · {lead.assignedTo === me.id ? 'assigned to you' : `assigned to ${name(lead.assignedTo)}`}</p></div>
            <a href={`tel:${lead.phone}`}><Button size="sm" variant="outline" icon={<Phone size={14} />}>Call</Button></a>
          </div>
          <div ref={scroller} className="scroll-thin flex-1 space-y-2 overflow-y-auto px-4 py-4 md:px-8">
            {msgs.length === 0 && <p className="mx-auto mt-10 max-w-xs rounded-lg bg-white/80 px-4 py-3 text-center text-xs text-[#777]">No messages yet. Start with a saved greeting below.</p>}
            {msgs.map(m => (
              <div key={m.id} className={cx('flex', m.from === 'agent' ? 'justify-end' : 'justify-start')}>
                <div className={cx('max-w-[78%] rounded-xl px-3 py-2 text-[13.5px] shadow-sm md:max-w-[62%]', m.from === 'agent' ? 'rounded-br-sm bg-[#DCF3E2]' : 'rounded-bl-sm bg-white')}>
                  {m.attachment?.kind === 'image' && m.attachment.x != null && <PlotImage x={m.attachment.x} y={m.attachment.y!} label={m.attachment.name} />}
                  {m.attachment?.kind === 'pdf' && <button onClick={() => { const p = plans.find(x => x.id === m.attachment!.planId); if (p) downloadPlan(p) }} className="mb-1.5 flex w-full items-center gap-2.5 rounded-lg bg-white/70 p-2 text-left hover:bg-white"><span className="flex h-10 w-8 items-center justify-center rounded bg-[#C0392B] text-[9px] font-bold text-white">PDF</span><span className="min-w-0"><b className="block truncate text-xs">{m.attachment.name}</b><span className="text-[10px] text-[#777]">Tap to open · Dastoor payment plan</span></span></button>}
                  <p>{m.text}</p>
                  <p className="mt-0.5 flex items-center justify-end gap-1 text-[10px] text-[#8a9a8f]">{m.from === 'agent' && m.userId && m.userId !== me.id ? `${name(m.userId).split(' ')[0]} · ` : ''}{fmtTime(m.at)}{m.from === 'agent' && (msgs.some(x => x.from === 'client' && +new Date(x.at) > +new Date(m.at)) ? <CheckCheck size={13} className="text-[#3a9be0]" /> : <Check size={13} />)}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="border-t border-line bg-white px-3 py-2.5">
            <div className="scroll-thin mb-2 flex gap-1.5 overflow-x-auto">
              <button onClick={() => setPlotPick(true)} className="flex flex-none items-center gap-1 rounded-full bg-[#F2EEE3] px-3 py-1.5 text-xs font-semibold text-brand-700 hover:bg-[#E9E3D3]"><MapPin size={13} />Share plot</button>
              <button onClick={() => leadPlans.length ? setPlanPick(true) : toast('No payment plan for this client yet. Create one first.', 'warn')} className="flex flex-none items-center gap-1 rounded-full bg-[#F2EEE3] px-3 py-1.5 text-xs font-semibold text-brand-700 hover:bg-[#E9E3D3]"><FileText size={13} />Send payment plan</button>
              <Link to={`/admin/payment-plans/new?lead=${lead.id}`} className="flex flex-none items-center gap-1 rounded-full bg-[#F2EEE3] px-3 py-1.5 text-xs font-semibold text-brand-700 hover:bg-[#E9E3D3]"><FileText size={13} />New plan</Link>
              {SAVED.map(([l, t]) => <button key={l} onClick={() => setText(t)} className="flex flex-none items-center gap-1 rounded-full border border-[#E8E3D6] px-3 py-1.5 text-xs text-[#555] hover:bg-[#FAF8F2]"><MessageSquareText size={12} />{l}</button>)}
            </div>
            <div className="flex gap-2"><input value={text} onChange={e => setText(e.target.value)} onKeyDown={e => e.key === 'Enter' && send()} placeholder={LIVE ? "Type a message, or paste the client's reply and press Log reply" : "Type a message…"} className="input flex-1" />{LIVE && <Button variant="outline" onClick={logReply} disabled={!text.trim()} title="Paste what the client answered on WhatsApp to keep it on the record">Log reply</Button>}<Button onClick={send} disabled={!text.trim()} className="bg-[#2E9A57] hover:bg-[#278548]" icon={<Send size={15} />}>Send</Button></div>
          </div>
        </div>
      ) : <div className="hidden flex-1 items-center justify-center md:flex"><Empty icon={<MessageSquareText size={22} />} title="Choose a conversation" sub="Every chat on the company number appears here, saved on the client's record." /></div>}
      {lead && (
        <aside className="scroll-thin hidden w-[260px] flex-none overflow-y-auto border-l border-line bg-white p-4 xl:block">
          <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#9a9f98]">Lead</p>
          <Link to={`/admin/lead/${lead.id}`} className="text-base font-extrabold text-brand-700 hover:underline">{lead.name}</Link>
          <div className="mt-2"><SourceChip source={lead.source} ownSource={lead.ownSource} /></div>
          <div className="mt-4 space-y-3">
            <Field label="Stage"><Select value={lead.stage} onChange={e => { setStage(lead.id, e.target.value as Stage, me.id); toast(`Stage: ${STAGE_LABEL[e.target.value as Stage]}`) }} disabled={lead.stage === 'booked'}>{STAGES.filter(s => s !== 'booked').map(s => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}{lead.stage === 'booked' && <option value="booked">Booked</option>}</Select></Field>
            <div><p className="label">Next follow-up</p><p className="text-sm font-semibold">{lead.nextFollowUp ? dayLabel(lead.nextFollowUp.at) : 'Not set'}</p></div>
            <div><p className="label">Interested in</p><p className="text-sm font-semibold">{lead.interest}</p></div>
            <Button variant="gold" className="w-full" icon={<CalendarDays size={14} />} onClick={() => { const d = new Date(); d.setDate(d.getDate() + ((6 - d.getDay() + 7) % 7 || 7)); d.setHours(11, 0, 0, 0); setFollowUp(lead.id, d.toISOString(), `Site visit · ${lead.interest}`, me.id, 'visit'); if (['new', 'contacted', 'interested'].includes(lead.stage)) setStage(lead.id, 'visit', me.id); toast('Site visit booked for Saturday 11:00') }}>Book visit Saturday 11:00</Button>
          </div>
          <p className="mt-5 text-[11px] leading-relaxed text-[#999]">Every message is saved on the lead, so the owner can read it and it stays with the company if an agent leaves.</p>
        </aside>
      )}
      <Modal open={planPick} onClose={() => setPlanPick(false)} title="Send a payment plan" width={440}>
        <div className="space-y-2">{leadPlans.map(p => <button key={p.id} onClick={() => { sendChat(lead!.id, `Your payment plan for ${p.unitLabel.split(' · ')[0]}`, me.id, { kind: 'pdf', name: `${p.ref}.pdf`, planId: p.id }); setPlanPick(false) }} className="flex w-full items-center gap-3 rounded-xl border border-line px-4 py-3 text-left hover:border-gold-400 hover:bg-gold-50"><FileText size={18} className="text-[#B23B2E]" /><span><b className="text-sm">{p.ref}</b><span className="block text-xs text-[#888]">{p.unitLabel}</span></span></button>)}</div>
      </Modal>
      <Modal open={plotPick} onClose={() => setPlotPick(false)} title="Share a plot from the master plan" width={440}>
        <Field label="Plot number"><input value={plotQ} onChange={e => setPlotQ(e.target.value)} className="input" placeholder="e.g. 44" autoFocus /></Field>
        <div className="mt-3 space-y-1.5">{plotHits.map(u => <button key={u.key} onClick={() => { sendChat(lead!.id, `${u.number} · ${u.category} · Faisal Hills`, me.id, { kind: 'image', name: u.number, x: u.x, y: u.y }); setPlotPick(false); setPlotQ('') }} className="flex w-full items-center justify-between rounded-lg border border-line px-3 py-2.5 text-left text-sm hover:border-gold-400 hover:bg-gold-50"><span><b>{u.number}</b> <span className="text-xs text-[#888]">· {u.category}</span></span><span className="text-xs font-semibold text-gold-700">Send</span></button>)}{plotQ && !plotHits.length && <p className="text-sm text-[#999]">No plot with that number.</p>}</div>
      </Modal>
    </div>
  )
}
