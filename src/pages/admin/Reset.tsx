import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { KeyRound } from 'lucide-react'
import { Button } from '../../components/ui'
import { LIVE, supabase } from '../../lib/supabase'
import { asset } from '../../lib/format'

/** Opened from the "reset your password" email (live mode). */
export default function Reset() {
  const nav = useNavigate()
  const [ready, setReady] = useState(false)
  const [pw, setPw] = useState(''); const [again, setAgain] = useState('')
  const [err, setErr] = useState(''); const [done, setDone] = useState(false); const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!LIVE) return
    supabase.auth.getSession().then(({ data }) => { if (data.session) setReady(true) })
    const { data } = supabase.auth.onAuthStateChange((e, session) => { if (session && (e === 'PASSWORD_RECOVERY' || e === 'SIGNED_IN')) setReady(true) })
    return () => data.subscription.unsubscribe()
  }, [])
  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (pw.length < 8) return setErr('Use at least 8 characters.')
    if (pw !== again) return setErr('The two passwords do not match.')
    setBusy(true)
    const { error } = await supabase.auth.updateUser({ password: pw })
    setBusy(false)
    if (error) return setErr(error.message)
    await supabase.auth.signOut()
    setDone(true)
  }
  return (
    <div className="flex min-h-screen items-center justify-center bg-paper px-6">
      <div className="card w-full max-w-[400px] p-7">
        <img src={asset('brand/logo.png')} alt="Dastoor" className="mb-6 h-10" />
        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-50 text-brand-600"><KeyRound size={20} /></span>
        <h1 className="mt-3 text-2xl font-extrabold text-brand-700">Choose a new password</h1>
        {done ? <><p className="mt-2 text-sm text-[#4d564f]">Your password is changed. Sign in with the new one.</p><Button className="mt-5 w-full" onClick={() => nav('/admin/login', { replace: true })}>Go to sign in</Button></>
          : !ready ? <p className="mt-2 text-sm text-[#7b827c]">Checking your reset link… If nothing happens, the link has expired. <Link to="/admin/login" className="font-semibold text-gold-700 underline">Request a new one</Link>.</p>
          : <form onSubmit={save} className="mt-5 space-y-3">
            <label className="block"><span className="label">New password</span><input type="password" className="input" value={pw} onChange={e => setPw(e.target.value)} autoFocus autoComplete="new-password" /></label>
            <label className="block"><span className="label">Repeat new password</span><input type="password" className="input" value={again} onChange={e => setAgain(e.target.value)} autoComplete="new-password" /></label>
            {err && <p className="text-sm font-medium text-[#A2271B]">{err}</p>}
            <Button className="w-full" disabled={busy}>{busy ? 'Saving…' : 'Save password'}</Button>
          </form>}
      </div>
    </div>
  )
}
