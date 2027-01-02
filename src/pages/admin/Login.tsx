import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, Check, Eye, EyeOff, ShieldCheck } from 'lucide-react'
import { useMe, useStore } from '../../store/useStore'
import { asset } from '../../lib/format'
import { Button, Loading, Modal, Toasts, cx } from '../../components/ui'
import { ROLE_LABEL, type User } from '../../data/types'
import { LIVE } from '../../lib/supabase'

const DEMO_CODE = '481205'

export default function Login() {
  const me = useMe()
  const users = useStore(s => s.users)
  const login = useStore(s => s.login); const logout = useStore(s => s.logout); const loginInvestor = useStore(s => s.loginInvestor)
  const investorId = useStore(s => s.investorSessionId)
  const demoInvestor = useStore(s => s.investors.find(i => i.active && i.password))
  const nav = useNavigate(); const loc = useLocation() as any
  const [email, setEmail] = useState(''); const [pw, setPw] = useState(''); const [show, setShow] = useState(false)
  const [remember, setRemember] = useState(true)
  const [err, setErr] = useState(''); const [attempts, setAttempts] = useState(0)
  const [otpFor, setOtpFor] = useState<User | null>(null)
  const [forgot, setForgot] = useState(false); const [forgotMsg, setForgotMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const booting = useStore(s => s.booting)
  if (booting) return <Loading />
  if (investorId) return <Navigate to="/investor" replace /> // an investor has their own page
  if (me && !otpFor) return <Navigate to={loc.state?.from || '/admin/overview'} replace />

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (attempts >= 5) return setErr('Too many attempts. Wait a few minutes or ask the owner to reset your password.')
    if (LIVE) {
      if (!email.trim() || !pw) return setErr('Enter your mobile number or email and your password.')
      setBusy(true); setErr('')
      const { liveSignIn } = await import('../../lib/live')
      const problem = await liveSignIn(email, pw, remember)
      setBusy(false)
      if (problem) { setAttempts(a => a + 1); return setErr(problem) }
      return nav(useStore.getState().investorSessionId ? '/investor' : loc.state?.from || '/admin/overview', { replace: true })
    }
    const u = login(email, pw)
    if (!u && loginInvestor(email, pw)) return nav('/investor', { replace: true })
    if (!u) { setAttempts(a => a + 1); return setErr(users.find(x => x.email === email.trim().toLowerCase() && !x.active) ? 'This account has been deactivated.' : 'Mobile number, email or password is not correct.') }
    setErr('')
    if (u.role === 'owner' || u.role === 'manager') { logout(); setOtpFor(u) } // second step for owner and manager
    else nav(loc.state?.from || '/admin/overview', { replace: true })
  }
  const demo = users.filter(u => ['u_owner', 'u_mgr', 'u_sana', 'u_admin', 'u_pm1'].includes(u.id))

  return (
    <div className="flex min-h-screen bg-white">
      <div className="relative hidden w-[46%] flex-col justify-between overflow-hidden bg-brand-700 p-12 text-[#cfdcd2] lg:flex">
        <img src={asset('brand/icon-light.png')} alt="" className="pointer-events-none absolute -bottom-32 -right-40 h-[640px] opacity-[0.08]" />
        <img src={asset('brand/logo-light.png')} alt="Dastoor Marketing & Builders" className="relative h-14 self-start" />
        <div className="relative">
          <h1 className="text-4xl font-extrabold leading-tight text-white">Sales Command<br />Centre</h1>
          <p className="mt-4 max-w-sm text-[15px]">Plots, payment plans, every client conversation and every rupee spent, in one secure place for the Dastoor team.</p>
        </div>
        <p className="relative text-xs text-[#8fa898]">© Dastoor Marketing &amp; Builders · Authorised staff only</p>
      </div>
      <div className="flex flex-1 items-center justify-center px-6 py-12">
        <div className="w-full max-w-[400px]">
          <img src={asset('brand/logo.png')} alt="Dastoor" className="mb-8 h-11 lg:hidden" />
          {!otpFor ? (
            <>
              <h2 className="text-[28px] font-extrabold text-brand-700">Sign in</h2>
              <p className="mt-1 text-sm text-[#7b827c]">Use the mobile number or email your account was created with.</p>
              <form onSubmit={submit} className="mt-7 space-y-4">
                <label className="block"><span className="label">Mobile number or email</span><input className="input py-2.5" value={email} onChange={e => setEmail(e.target.value)} placeholder="owner@dastoor.pk or 0300 1234567" autoComplete="username" autoFocus /></label>
                <label className="block"><span className="label">Password</span>
                  <div className="relative"><input className="input py-2.5 pr-10" type={show ? 'text' : 'password'} value={pw} onChange={e => setPw(e.target.value)} placeholder="••••••••" autoComplete="current-password" /><button type="button" onClick={() => setShow(s => !s)} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8b8f88]" aria-label={show ? 'Hide password' : 'Show password'}>{show ? <EyeOff size={17} /> : <Eye size={17} />}</button></div>
                </label>
                <div className="flex items-center justify-between gap-3 text-[13px]">
                  <label className="flex cursor-pointer items-center gap-2"><input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)} className="h-4 w-4 accent-[#1E3A24]" />Remember this device for 30 days</label>
                  <button type="button" onClick={() => setForgot(true)} className="flex-none whitespace-nowrap font-semibold text-gold-600 hover:underline">Forgot password?</button>
                </div>
                {err && <p className="rounded-lg bg-[#FDF3F1] px-3 py-2 text-sm font-medium text-[#A2271B]">{err}</p>}
                <Button size="lg" className="w-full" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</Button>
              </form>
              {!LIVE && <div className="mt-8 rounded-xl border border-dashed border-[#d8cfb5] bg-gold-50 p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-gold-700">Demo accounts · password demo123</p>
                <div className="mt-3 grid grid-cols-1 gap-1.5">
                  {demo.map(u => (
                    <button key={u.id} type="button" onClick={() => { setEmail(u.email); setPw('demo123'); setErr('') }} className={cx('flex items-center justify-between rounded-lg px-3 py-2 text-left text-[13px] transition hover:bg-white', email === u.email && 'bg-white ring-1 ring-gold-300')}>
                      <span><b className="text-brand-700">{ROLE_LABEL[u.role]}</b> <span className="text-[#8b8f88]">· {u.name}</span></span>{email === u.email && <Check size={15} className="text-gold-600" />}
                    </button>
                  ))}
                  {demoInvestor && <button type="button" onClick={() => { setEmail(demoInvestor.loginEmail); setPw(demoInvestor.password!); setErr('') }} className={cx('flex items-center justify-between rounded-lg px-3 py-2 text-left text-[13px] transition hover:bg-white', email === demoInvestor.loginEmail && 'bg-white ring-1 ring-gold-300')}>
                    <span><b className="text-brand-700">Investor</b> <span className="text-[#8b8f88]">· {demoInvestor.name} (sees only their own account)</span></span>{email === demoInvestor.loginEmail && <Check size={15} className="text-gold-600" />}
                  </button>}
                </div>
              </div>}
            </>
          ) : <OtpStep user={otpFor} onBack={() => setOtpFor(null)} onDone={() => { useStore.setState({ sessionUserId: otpFor.id }); nav(loc.state?.from || '/admin/overview', { replace: true }) }} />}
        </div>
      </div>
      {LIVE ? (
        <Modal open={forgot} onClose={() => { setForgot(false); setForgotMsg('') }} title="Reset your password" width={420} footer={forgotMsg ? <Button onClick={() => { setForgot(false); setForgotMsg('') }}>OK</Button> : <><Button variant="outline" onClick={() => setForgot(false)}>Cancel</Button><Button disabled={busy} onClick={async () => { setBusy(true); const { liveForgot } = await import('../../lib/live'); const problem = await liveForgot(email); setBusy(false); setForgotMsg(problem || 'If that account exists, a reset link is on its way to its email. Open it on this device.') }}>Email me a reset link</Button></>}>
          {forgotMsg ? <p className="text-sm text-[#4d564f]">{forgotMsg}</p> : <div className="space-y-3"><p className="text-sm text-[#4d564f]">We'll email a link to choose a new password. You can also ask the owner to reset it from <b>Settings → Team accounts</b>.</p><label className="block"><span className="label">Mobile number or email</span><input className="input" value={email} onChange={e => setEmail(e.target.value)} autoFocus /></label></div>}
        </Modal>
      ) : (
        <Modal open={forgot} onClose={() => setForgot(false)} title="Reset your password" width={420} footer={<Button onClick={() => setForgot(false)}>OK</Button>}>
          <p className="text-sm text-[#4d564f]">Ask the owner to reset it from <b>Settings → Team accounts</b>. In the live version (connected to Supabase), a reset link is emailed to you instead.</p>
        </Modal>
      )}
      <Toasts />
    </div>
  )
}

function OtpStep({ user, onBack, onDone }: { user: User; onBack: () => void; onDone: () => void }) {
  const [d, setD] = useState(['', '', '', '', '', '']); const [err, setErr] = useState('')
  const refs = useRef<(HTMLInputElement | null)[]>([])
  useEffect(() => refs.current[0]?.focus(), [])
  const set = (i: number, v: string) => {
    const digits = v.replace(/\D/g, '')
    if (digits.length > 1) { const arr = digits.slice(0, 6).split(''); setD([...arr, ...Array(6 - arr.length).fill('')]); refs.current[Math.min(5, arr.length)]?.focus(); return }
    const n = [...d]; n[i] = digits; setD(n); if (digits && i < 5) refs.current[i + 1]?.focus()
  }
  const verify = () => { if (d.join('') === DEMO_CODE) onDone(); else setErr('That code is not correct.') }
  useEffect(() => { if (d.every(Boolean)) verify() }, [d]) // eslint-disable-line
  return (
    <div>
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600"><ShieldCheck /></span>
      <h2 className="mt-4 text-[26px] font-extrabold text-brand-700">Verify it's you</h2>
      <p className="mt-1 text-sm text-[#7b827c]">{ROLE_LABEL[user.role]} accounts confirm a 6-digit code sent by SMS and WhatsApp to {user.phone.slice(0, 6)} ••• {user.phone.slice(-3)}.</p>
      <div className="mt-6 flex gap-2.5">
        {d.map((v, i) => <input key={i} ref={el => { refs.current[i] = el }} value={v} onChange={e => set(i, e.target.value)} onKeyDown={e => { if (e.key === 'Backspace' && !v && i > 0) refs.current[i - 1]?.focus() }} inputMode="numeric" maxLength={6} className="h-14 w-12 rounded-xl border border-[#d8d3c6] text-center text-xl font-bold text-brand-700 outline-none focus:border-gold-500 focus:ring-4 focus:ring-gold-500/15" aria-label={`Digit ${i + 1}`} />)}
      </div>
      {err && <p className="mt-3 text-sm font-medium text-[#A2271B]">{err}</p>}
      <p className="mt-4 rounded-lg bg-gold-50 px-3 py-2 text-xs text-gold-700">Demo: the code is <b>{DEMO_CODE}</b>. Real codes are sent once the app is connected.</p>
      <Button size="lg" className="mt-5 w-full" onClick={verify}>Verify and continue</Button>
      <button onClick={onBack} className="mt-4 inline-flex items-center gap-1.5 text-sm text-[#7b827c] hover:text-brand-700"><ArrowLeft size={15} /> Use a different account</button>
    </div>
  )
}
