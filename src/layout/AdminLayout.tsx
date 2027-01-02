import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Bell, ChevronDown, ExternalLink, KeyRound, LogOut, Map as MapIcon, Menu, Search, ShieldAlert, User as UserIcon, X } from 'lucide-react'
import { useMe, useProjects, useStore } from '../store/useStore'
import { NAV, canAccess } from './nav'
import { Avatar, Button, Field, Input, Loading, Modal, StageBadge, Toasts, cx } from '../components/ui'
import { LIVE } from '../lib/supabase'
import { ROLE_LABEL, onBuiltinPlan } from '../data/types'
import { ago, asset, prettyPhone } from '../lib/format'
import { useAllUnits } from '../lib/units'

export default function AdminLayout() {
  const me = useMe()
  const booting = useStore(s => s.booting)
  const investorId = useStore(s => s.investorSessionId)
  const schemaOld = useStore(s => s.schemaOld)
  const loc = useLocation()
  const [mobileNav, setMobileNav] = useState(false)
  useEffect(() => setMobileNav(false), [loc.pathname])
  useTimedRules(me?.role === 'owner' || me?.role === 'manager')
  if (booting) return <Loading />
  if (!me && investorId) return <Navigate to="/investor" replace /> // investors only have their own page
  if (!me) return <Navigate to="/admin/login" replace state={{ from: loc.pathname + loc.search }} />
  const section = loc.pathname.replace(/^\/admin\/?/, '').split('/')[0]
  const allowed = canAccess(me.role, section)
  return (
    <div className="flex h-dvh overflow-hidden bg-paper">
      <Sidebar className="hidden xl:flex" />
      {mobileNav && <div className="fixed inset-0 z-40 flex xl:hidden" onClick={() => setMobileNav(false)}><div className="absolute inset-0 bg-black/40" /><Sidebar className="relative z-10 flex" onClose={() => setMobileNav(false)} /></div>}
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onMenu={() => setMobileNav(true)} />
        <main className="scroll-thin flex-1 overflow-y-auto">
          {schemaOld && me.role === 'owner' && <div className="flex items-start gap-2.5 border-b border-[#F0CFC9] bg-[#FDF3F1] px-5 py-3 text-[13px] text-[#8a2a1f]"><ShieldAlert size={17} className="mt-0.5 flex-none" /><span><b>The database needs one update.</b> New towns and high-rises, uploaded plans, bills and investors cannot be saved until the file <b>supabase/schema.sql</b> is run once more in Supabase (SQL editor → paste the file → Run), then reload this page. Everything else keeps working as before.</span></div>}
          {allowed ? <Outlet /> : <NoAccess />}
        </main>
      </div>
      <Toasts />
    </div>
  )
}

/**
 * Runs the timed assignment rules (overnight leads shared at 9 am, leads not contacted in time moved on)
 * once a minute while an owner or manager has the dashboard open. In live mode /api/cron does the same
 * on the server, so it also works when nobody is signed in.
 */
function useTimedRules(on: boolean) {
  const run = useStore(s => s.runTimedRules)
  useEffect(() => {
    if (!on) return
    const t0 = setTimeout(run, 4000)
    const t = setInterval(run, 60000)
    return () => { clearTimeout(t0); clearInterval(t) }
  }, [on, run])
}

function NoAccess() {
  const me = useMe()!
  return <div className="flex h-full flex-col items-center justify-center p-10 text-center"><div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F9E1DE] text-[#A2271B]"><ShieldAlert /></div><h2 className="text-xl font-extrabold text-brand-700">This area isn't part of your role</h2><p className="mt-1 max-w-md text-sm text-[#6d746e]">You're signed in as {ROLE_LABEL[me.role].toLowerCase()}. Ask the owner if you need access.</p><Link to="/admin/overview" className="mt-5"><Button>Back to overview</Button></Link></div>
}

function useBadges() {
  const me = useMe()
  const leads = useStore(s => s.leads); const chats = useStore(s => s.chats); const tasks = useStore(s => s.tasks); const approvals = useStore(s => s.approvals)
  return useMemo(() => {
    if (!me) return {}
    const mine = (id?: string | null) => me.role === 'owner' || me.role === 'manager' || id === me.id
    const myLeadIds = new Set(leads.filter(l => mine(l.assignedTo)).map(l => l.id))
    return {
      inbox: leads.filter(l => !l.assignedTo && l.stage !== 'lost').length,
      chats: new Set(chats.filter(c => c.from === 'client' && !c.read && myLeadIds.has(c.leadId)).map(c => c.leadId)).size,
      overdue: tasks.filter(t => !t.done && new Date(t.due) < new Date() && (me.role === 'agent' ? t.userId === me.id : true)).length,
      approvals: me.role === 'owner' ? approvals.filter(a => a.status === 'pending').length : 0,
    } as Record<string, number>
  }, [me, leads, chats, tasks, approvals])
}

function Sidebar({ className, onClose }: { className?: string; onClose?: () => void }) {
  const me = useMe()!
  const badges = useBadges()
  return (
    <aside className={cx('w-[248px] flex-none flex-col bg-gradient-to-b from-[#22462C] via-[#1A3621] to-[#132A19] px-3 py-5 text-[#cfdcd2]', className)}>
      <div className="mb-6 flex items-center justify-between px-2">
        <Link to="/admin/overview"><img src={asset('brand/logo-light.png')} alt="Dastoor Marketing & Builders" className="h-10" /></Link>
        {onClose && <button onClick={onClose} className="rounded-lg p-1 text-white/70 hover:bg-white/10 xl:hidden" aria-label="Close menu"><X size={18} /></button>}
      </div>
      <nav className="scroll-thin -mx-1 flex-1 space-y-4 overflow-y-auto px-1">
        {NAV.map(g => {
          const items = g.items.filter(i => i.roles.includes(me.role))
          if (!items.length) return null
          return (
            <div key={g.group}>
              <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-[.16em] text-[#86a08c]">{g.group}</p>
              {items.map(i => {
                const label = me.role === 'pm' && i.to === 'projects' ? 'My projects' : i.label
                const b = i.badge ? badges[i.badge] : 0
                return (
                  <NavLink key={i.to} to={`/admin/${i.to}`} className={({ isActive }) => cx('group mb-0.5 flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13.5px] font-medium transition', isActive ? 'bg-white/10 text-white shadow-[inset_3px_0_0_#B8963E]' : 'text-[#d5e0d8] hover:bg-white/5 hover:text-white')}>
                    <i.icon size={17} strokeWidth={1.9} />{label}
                    {b > 0 && <span className={cx('ml-auto rounded-full px-1.5 text-[10px] font-bold text-white', i.badge === 'overdue' ? 'bg-[#C0392B]' : 'bg-gold-500')}>{b}</span>}
                  </NavLink>
                )
              })}
            </div>
          )
        })}
      </nav>
      <div className="mt-3 border-t border-white/10 px-2 pt-4">
        <div className="flex items-center gap-2.5"><Avatar user={me} size={32} /><div className="min-w-0"><p className="truncate text-[13px] font-semibold text-white">{me.name}</p><p className="text-[11px] text-[#9fb5a5]">{ROLE_LABEL[me.role]}</p></div></div>
      </div>
    </aside>
  )
}

function Topbar({ onMenu }: { onMenu: () => void }) {
  const me = useMe()!
  return (
    <header className="flex h-16 flex-none items-center gap-3 border-b border-line bg-white px-4 xl:px-6">
      <button onClick={onMenu} className="rounded-lg p-2 text-brand-700 hover:bg-brand-50 xl:hidden" aria-label="Open menu"><Menu size={20} /></button>
      <GlobalSearch />
      <div className="ml-auto flex items-center gap-1.5">
        <Notifications />
        <UserMenu />
      </div>
    </header>
  )
}

function GlobalSearch() {
  const me = useMe()!
  const nav = useNavigate()
  const [q, setQ] = useState(''); const [open, setOpen] = useState(false)
  const leads = useStore(s => s.leads)
  const units = useAllUnits()
  const projects = useProjects()
  const planProject = projects.find(p => p.hasMap)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { const f = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }; document.addEventListener('mousedown', f); return () => document.removeEventListener('mousedown', f) }, [])
  useEffect(() => { const k = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key === 'k') { e.preventDefault(); box.current?.querySelector('input')?.focus() } }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [])
  const sales = ['owner', 'manager', 'agent'].includes(me.role)
  const term = q.trim().toLowerCase()
  const leadHits = !term || !sales ? [] : leads.filter(l => (me.role === 'agent' ? l.assignedTo === me.id : true) && (l.name.toLowerCase().includes(term) || l.phone.replace(/\D/g, '').includes(term.replace(/\D/g, '') || '¤'))).slice(0, 5)
  const unitHits = !term || me.role === 'pm' ? [] : units.filter(u => !onBuiltinPlan(u) && u.number.toLowerCase().includes(term)).slice(0, 4)
  const plotNo = /^\d{1,4}[a-z]?$/i.test(term) ? term.toUpperCase() : ''
  const plotCount = plotNo ? units.filter(u => onBuiltinPlan(u) && u.number === `Plot ${plotNo}`).length : 0
  const go = (to: string) => { setOpen(false); setQ(''); nav(to) }
  const hasResults = leadHits.length || unitHits.length || plotCount
  return (
    <div ref={box} className="relative w-full max-w-md">
      <div className="flex items-center gap-2 rounded-lg bg-[#F4F2EC] px-3 py-2 text-sm text-[#8b8f88] focus-within:bg-white focus-within:ring-2 focus-within:ring-gold-500/30">
        <Search size={16} />
        <input value={q} onChange={e => { setQ(e.target.value); setOpen(true) }} onFocus={() => setOpen(true)} placeholder={me.role === 'pm' ? 'Search…' : 'Search plots, units, clients…'} className="w-full bg-transparent text-[#18211C] outline-none placeholder:text-[#9a9f98]" />
        <kbd className="hidden whitespace-nowrap rounded border border-[#dcd8cd] px-1.5 text-[10px] sm:block">Ctrl K</kbd>
      </div>
      {open && term && (
        <div className="animate-pop absolute left-0 right-0 top-12 z-30 overflow-hidden rounded-xl border border-line bg-white shadow-pop">
          {!hasResults && <p className="px-4 py-5 text-sm text-[#8b8f88]">No matches for "{q}".</p>}
          {plotCount > 0 && <button onClick={() => go(`/admin/master-plans?p=${planProject?.id || ''}&q=${encodeURIComponent(plotNo)}`)} className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm hover:bg-brand-50"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gold-100 text-gold-700"><MapIcon size={16} /></span><span><b>Plot {plotNo}</b> on the {planProject?.name || ''} master plan<span className="block text-xs text-[#8b8f88]">{plotCount} match{plotCount > 1 ? 'es' : ''} across blocks</span></span></button>}
          {leadHits.length > 0 && <p className="border-t border-line bg-[#FAF9F6] px-4 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[#9a9f98]">Clients</p>}
          {leadHits.map(l => <button key={l.id} onClick={() => go(`/admin/lead/${l.id}`)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm hover:bg-brand-50"><Avatar name={l.name} size={28} color="#6C8E75" /><span className="min-w-0 flex-1"><b>{l.name}</b><span className="block text-xs text-[#8b8f88]">{prettyPhone(l.phone)} · {l.interest}</span></span><StageBadge stage={l.stage} /></button>)}
          {unitHits.length > 0 && <p className="border-t border-line bg-[#FAF9F6] px-4 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[#9a9f98]">Units</p>}
          {unitHits.map(u => <button key={u.key} onClick={() => go(`/admin/inventory?unit=${encodeURIComponent(u.key)}`)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm hover:bg-brand-50"><span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-50 text-[10px] font-bold text-brand-600">{u.category[0]}</span><span><b>{u.number}</b><span className="block text-xs text-[#8b8f88]">{projects.find(p => p.id === u.projectId)?.name} · {u.area.toLocaleString()} sq ft</span></span></button>)}
        </div>
      )}
    </div>
  )
}

function Notifications() {
  const me = useMe()!
  const nav = useNavigate()
  const all = useStore(s => s.notifications); const markRead = useStore(s => s.markRead); const markAll = useStore(s => s.markAllRead)
  const list = all.filter(n => n.to === me.id).slice(0, 12)
  const unread = list.filter(n => !n.read).length
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { const f = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }; document.addEventListener('mousedown', f); return () => document.removeEventListener('mousedown', f) }, [])
  const tone = { alert: 'bg-[#F9E1DE] text-[#A2271B]', approval: 'bg-gold-100 text-gold-700', lead: 'bg-[#E1ECF7] text-[#1F5590]', info: 'bg-brand-50 text-brand-600', duplicate: 'bg-[#FCEFD9] text-[#9A5B05]' }
  return (
    <div ref={box} className="relative">
      <button onClick={() => setOpen(o => !o)} className="relative rounded-lg p-2 text-[#5d665f] hover:bg-brand-50" aria-label="Notifications"><Bell size={19} />{unread > 0 && <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#C0392B] px-1 text-[9px] font-bold text-white">{unread}</span>}</button>
      {open && (
        <div className="animate-pop fixed inset-x-3 top-[60px] z-30 overflow-hidden rounded-xl border border-line bg-white shadow-pop sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-[360px]">
          <div className="flex items-center justify-between border-b border-line px-4 py-3"><b className="text-sm text-brand-700">Notifications</b>{unread > 0 && <button onClick={() => markAll(me.id)} className="text-xs font-semibold text-gold-600 hover:underline">Mark all read</button>}</div>
          <div className="scroll-thin max-h-[420px] overflow-y-auto">
            {list.length === 0 && <p className="px-4 py-8 text-center text-sm text-[#8b8f88]">You're all caught up.</p>}
            {list.map(n => (
              <button key={n.id} onClick={() => { markRead(n.id); setOpen(false); if (n.link) nav(n.link) }} className={cx('flex w-full gap-3 border-b border-[#F2EFE8] px-4 py-3 text-left hover:bg-[#FAF8F2]', !n.read && 'bg-[#FBF7EC]')}>
                <span className={cx('mt-0.5 flex h-8 w-8 flex-none items-center justify-center rounded-lg text-[11px] font-bold', tone[n.kind])}>{n.kind === 'approval' ? 'PKR' : n.kind === 'alert' ? '!' : n.kind === 'duplicate' ? '2×' : n.kind === 'lead' ? 'L' : 'i'}</span>
                <span className="min-w-0 flex-1 text-[13px]"><span className={cx(!n.read && 'font-semibold')}>{n.text}</span><span className="block text-[11px] text-[#9a9f98]">{ago(n.at)}</span></span>
                {!n.read && <span className="mt-1.5 h-2 w-2 flex-none rounded-full bg-gold-500" />}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function UserMenu() {
  const me = useMe()!
  const logout = useStore(s => s.logout); const updateUser = useStore(s => s.updateUser); const toast = useStore(s => s.toast)
  const nav = useNavigate()
  const [open, setOpen] = useState(false); const [pw, setPw] = useState(false)
  const [form, setForm] = useState({ cur: '', next: '', again: '' }); const [err, setErr] = useState('')
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { const f = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }; document.addEventListener('mousedown', f); return () => document.removeEventListener('mousedown', f) }, [])
  const [busy, setBusy] = useState(false)
  const save = async () => {
    if (!LIVE && form.cur !== me.password) return setErr('Current password is not correct.')
    if (form.next.length < (LIVE ? 8 : 6)) return setErr(`Use at least ${LIVE ? 8 : 6} characters.`)
    if (form.next !== form.again) return setErr('The new passwords do not match.')
    if (LIVE) {
      setBusy(true)
      const { liveChangePassword } = await import('../lib/live')
      const problem = await liveChangePassword(me.email, form.cur, form.next)
      setBusy(false)
      if (problem) return setErr(problem)
    } else updateUser(me.id, { password: form.next })
    setPw(false); setForm({ cur: '', next: '', again: '' }); setErr(''); toast('Password changed')
  }
  return (
    <div ref={box} className="relative">
      <button onClick={() => setOpen(o => !o)} className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-brand-50"><Avatar user={me} size={30} /><span className="hidden text-left text-[13px] leading-tight sm:block"><b className="block text-brand-700">{me.name}</b><span className="text-[11px] text-[#8b8f88]">{ROLE_LABEL[me.role]}</span></span><ChevronDown size={15} className="text-[#8b8f88]" /></button>
      {open && (
        <div className="animate-pop absolute right-0 top-12 z-30 w-56 overflow-hidden rounded-xl border border-line bg-white py-1 shadow-pop">
          <div className="border-b border-line px-4 py-3 text-xs text-[#8b8f88]"><UserIcon size={13} className="mr-1 inline" />{me.email}</div>
          <button onClick={() => { setOpen(false); setPw(true) }} className="flex w-full items-center gap-2 px-4 py-2.5 text-sm hover:bg-brand-50"><KeyRound size={15} /> Change password</button>
          <button onClick={async () => { setOpen(false); if (LIVE) await (await import('../lib/live')).liveSignOut(); else logout(); nav('/admin/login') }} className="flex w-full items-center gap-2 px-4 py-2.5 text-sm text-[#A2271B] hover:bg-[#FDF3F1]"><LogOut size={15} /> Sign out</button>
        </div>
      )}
      <Modal open={pw} onClose={() => setPw(false)} title="Change password" width={420} footer={<><Button variant="outline" onClick={() => setPw(false)}>Cancel</Button><Button onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save password'}</Button></>}>
        <div className="space-y-3">
          <Field label="Current password"><Input type="password" value={form.cur} onChange={e => setForm({ ...form, cur: e.target.value })} /></Field>
          <Field label="New password"><Input type="password" value={form.next} onChange={e => setForm({ ...form, next: e.target.value })} /></Field>
          <Field label="Repeat new password"><Input type="password" value={form.again} onChange={e => setForm({ ...form, again: e.target.value })} /></Field>
          {err && <p className="text-sm font-medium text-[#A2271B]">{err}</p>}
        </div>
      </Modal>
    </div>
  )
}
