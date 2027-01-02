import { useEffect, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { Eye, KeyRound, LogOut, RefreshCw } from 'lucide-react'
import { Button, Field, Input, Loading, Modal, Toasts } from '../components/ui'
import InvestorView from '../components/InvestorView'
import { useStore } from '../store/useStore'
import { asset, fmtDateTime } from '../lib/format'
import { LIVE } from '../lib/supabase'

/**
 * What an investor sees after signing in: their own account and nothing else, read-only.
 * In live mode the figures come from the investor_portal() database function, refreshed every minute.
 */
export default function InvestorPortal() {
  const nav = useNavigate()
  const booting = useStore(s => s.booting)
  const staff = useStore(s => s.sessionUserId)
  const investorId = useStore(s => s.investorSessionId)
  const investor = useStore(s => s.investors.find(i => i.id === s.investorSessionId))
  const projects = useStore(s => s.expenseProjects); const expenses = useStore(s => s.projectExpenses)
  const toast = useStore(s => s.toast)
  const [at, setAt] = useState(new Date()); const [loading, setLoading] = useState(false)
  const [pw, setPw] = useState(false); const [form, setForm] = useState({ cur: '', next: '', again: '' }); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false)

  const refresh = async (quiet = false) => {
    if (!LIVE) { setAt(new Date()); return }
    if (!quiet) setLoading(true)
    const ok = await (await import('../lib/live')).loadInvestorPortal().catch(() => true) // a network hiccup is not a sign-out
    setLoading(false)
    if (ok) setAt(new Date())
    else { await (await import('../lib/live')).liveSignOut(); nav('/admin/login', { replace: true }) } // the login was turned off
  }
  useEffect(() => {
    if (!LIVE || !investorId) return
    const t = setInterval(() => { if (!document.hidden) void refresh(true) }, 60000)
    const f = () => { if (!document.hidden) void refresh(true) }
    document.addEventListener('visibilitychange', f)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', f) }
  }, [investorId]) // eslint-disable-line

  if (booting) return <Loading text="Loading your account…" />
  if (staff) return <Navigate to="/admin/overview" replace />
  if (!investor) return <Navigate to="/admin/login" replace />

  const signOut = async () => { if (LIVE) await (await import('../lib/live')).liveSignOut(); else useStore.getState().logout(); nav('/admin/login', { replace: true }) }
  const changePw = async () => {
    const min = LIVE ? 8 : 6
    if (!LIVE && form.cur !== investor.password) return setErr('Current password is not correct.')
    if (form.next.length < min) return setErr(`Use at least ${min} characters.`)
    if (form.next !== form.again) return setErr('The new passwords do not match.')
    if (LIVE) {
      setBusy(true)
      const problem = await (await import('../lib/live')).liveChangePassword(investor.loginEmail, form.cur, form.next)
      setBusy(false)
      if (problem) return setErr(problem)
    } else useStore.getState().updateInvestor(investor.id, { password: form.next })
    setPw(false); setForm({ cur: '', next: '', again: '' }); setErr(''); toast('Password changed')
  }

  return (
    <div className="min-h-screen bg-paper">
      <header className="bg-gradient-to-r from-[#22462C] to-[#1A3621] text-white">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-3 px-5 py-4 lg:px-8">
          <img src={asset('brand/logo-light.png')} alt="Dastoor Marketing & Builders" className="h-10" />
          <div className="ml-auto flex items-center gap-1.5">
            <button onClick={() => { setForm({ cur: '', next: '', again: '' }); setErr(''); setPw(true) }} className="flex items-center gap-1.5 rounded-lg px-3 py-2 text-[13px] font-medium text-[#d5e0d8] hover:bg-white/10"><KeyRound size={15} /><span className="hidden sm:inline">Change password</span></button>
            <button onClick={signOut} className="flex items-center gap-1.5 rounded-lg px-3 py-2 text-[13px] font-medium text-[#d5e0d8] hover:bg-white/10"><LogOut size={15} /> Sign out</button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-[1200px] p-5 lg:p-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div><p className="text-xs font-bold uppercase tracking-[.16em] text-gold-700">Investor account</p><h1 className="text-2xl font-extrabold text-brand-700">{investor.name}</h1>
            <p className="mt-1 flex items-start gap-1.5 text-sm text-[#6d746e]"><Eye size={14} className="mt-[3px] flex-none" /> You can see everything about your investment here. Only Dastoor can change the figures.</p></div>
          <div className="flex items-center gap-3 text-xs text-[#8b8f88]">Updated {fmtDateTime(at)}<Button size="sm" variant="outline" icon={<RefreshCw size={13} className={loading ? 'animate-spin' : ''} />} disabled={loading} onClick={() => refresh()}>Refresh</Button></div>
        </div>
        <InvestorView investor={investor} projects={projects} expenses={expenses} forInvestor />
        <p className="mt-8 text-center text-xs text-[#9a9f98]">Questions about a figure? Contact Dastoor Marketing &amp; Builders.</p>
      </main>
      <Modal open={pw} onClose={() => setPw(false)} title="Change password" width={420} footer={<><Button variant="outline" onClick={() => setPw(false)}>Cancel</Button><Button onClick={changePw} disabled={busy}>{busy ? 'Saving…' : 'Save password'}</Button></>}>
        <div className="space-y-3">
          <Field label="Current password"><Input type="password" value={form.cur} onChange={e => setForm({ ...form, cur: e.target.value })} /></Field>
          <Field label="New password"><Input type="password" value={form.next} onChange={e => setForm({ ...form, next: e.target.value })} /></Field>
          <Field label="Repeat new password"><Input type="password" value={form.again} onChange={e => setForm({ ...form, again: e.target.value })} /></Field>
          {err && <p className="text-sm font-medium text-[#A2271B]">{err}</p>}
        </div>
      </Modal>
      <Toasts />
    </div>
  )
}
