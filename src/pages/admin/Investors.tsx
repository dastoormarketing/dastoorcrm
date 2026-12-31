import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { format } from 'date-fns'
import { Building2, HandCoins, PiggyBank, Plus, TrendingUp, Users } from 'lucide-react'
import { Avatar, Badge, Button, Card, Empty, Field, Input, Modal, PageHeader, Stat, Textarea } from '../../components/ui'
import CredentialsModal, { type Creds } from '../../components/Credentials'
import { useMe, useStore } from '../../store/useStore'
import { INVESTOR_SHARE, investorAccount, makePassword, projectMoney } from '../../lib/investors'
import { fmtDate, normalizePhone, pkr, pkrShort, prettyPhone, uid } from '../../lib/format'
import { LIVE, callApi } from '../../lib/supabase'
import { asRemote } from '../../lib/sync'
import type { Investor } from '../../data/types'

const money = (v: string) => { const d = v.replace(/\D/g, ''); return d ? Number(d).toLocaleString('en-PK') : '' }
const blank = () => ({ name: '', phone: '', email: '', address: '', notes: '', amount: '', date: format(new Date(), 'yyyy-MM-dd') })

/** Investors: who gave how much, what their projects cost, and how sold projects were shared. Owner only. */
export default function Investors() {
  const me = useMe()!
  const nav = useNavigate()
  const { investors, expenseProjects, projectExpenses, addInvestor, toast } = useStore()
  const [add, setAdd] = useState(false); const [f, setF] = useState(blank()); const [busy, setBusy] = useState(false); const [err, setErr] = useState('')
  const [creds, setCreds] = useState<(Creds & { id: string }) | null>(null)
  const accounts = investors.map(inv => ({ inv, a: investorAccount(inv, expenseProjects, projectExpenses) }))
  const sold = expenseProjects.filter(p => p.sale).map(p => ({ p, m: projectMoney(p, projectExpenses) })).sort((x, y) => +new Date(y.p.sale!.date) - +new Date(x.p.sale!.date))
  const income = sold.reduce((t, x) => t + x.m.companyShare, 0)
  const pct = Math.round(INVESTOR_SHARE * 100)

  const create = async () => {
    const name = f.name.trim(), email = f.email.trim().toLowerCase(), amount = +f.amount.replace(/\D/g, '') || 0
    if (name.length < 2) return setErr('Enter the investor\'s name.')
    if (email && !/^\S+@\S+\.\S+$/.test(email)) return setErr('That email address does not look right. Leave it empty if they have none.')
    if (email && investors.some(i => i.loginEmail.toLowerCase() === email)) return setErr('Another investor already uses this email.')
    setErr(''); setBusy(true)
    const password = makePassword()
    const contributions = amount > 0 ? [{ date: new Date(`${f.date}T12:00:00`).toISOString(), amount, note: 'First investment' }] : []
    const profile = { name, phone: f.phone.trim() ? normalizePhone(f.phone) : '', email, address: f.address.trim(), notes: f.notes.trim() }
    try {
      let inv: Investor
      if (LIVE) {
        const out = await callApi<{ investor: Investor }>('investors', { action: 'create', password, investor: { ...profile, contributions } })
        inv = out.investor
        asRemote(() => useStore.setState(s => ({ investors: s.investors.some(i => i.id === inv.id) ? s.investors : [...s.investors, inv] })))
        useStore.getState().log({ userId: me.id, type: 'user', text: `Created an investor profile for ${name}`, target: 'Investors' })
      } else {
        // the login starts with the first name: abdul@…, then abdul2@… if that one is taken
        const first = name.toLowerCase().replace(/[^a-z0-9 ]+/g, '').trim().split(/\s+/)[0]?.slice(0, 24) || 'investor'
        let made = `${first}@investor.dastoor.pk`
        for (let n = 2; investors.some(i => i.loginEmail.toLowerCase() === made); n++) made = `${first}${n}@investor.dastoor.pk`
        inv = addInvestor({ ...profile, loginEmail: email || made, password, contributions: contributions.map(c => ({ ...c, id: uid('m') })), payouts: [] }, me.id)
      }
      setAdd(false); setF(blank()); setCreds({ id: inv.id, name: inv.name, loginEmail: inv.loginEmail, password, fresh: true })
    } catch (e: any) { setErr(e?.message || 'Could not create the profile.') } finally { setBusy(false) }
  }

  return (
    <div className="mx-auto max-w-[1400px] p-5 lg:p-8">
      <PageHeader title="Investors" sub="People who give money for construction projects. Each has a login to see their own account, and sold projects are shared with them automatically."
        actions={<Button variant="gold" icon={<Plus size={16} />} onClick={() => { setF(blank()); setErr(''); setAdd(true) }}>New investor</Button>} />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Investors" value={investors.length} sub={`${investors.filter(i => i.active).length} with an active login`} icon={<Users size={16} />} />
        <Stat label="Money received" value={pkrShort(accounts.reduce((t, x) => t + x.a.invested, 0))} sub={`${pkrShort(accounts.reduce((t, x) => t + x.a.paidOut, 0))} paid back so far`} icon={<HandCoins size={16} />} />
        <Stat label="Held for investors now" value={pkrShort(accounts.reduce((t, x) => t + x.a.balance, 0))} sub={`${pkrShort(accounts.reduce((t, x) => t + x.a.inProjects, 0))} of it is in running projects`} icon={<PiggyBank size={16} />} />
        <Stat label="Dastoor income from sold projects" value={pkrShort(income)} sub={`${sold.length} project${sold.length === 1 ? '' : 's'} sold`} tone={income > 0 ? 'up' : income < 0 ? 'down' : 'neutral'} icon={<TrendingUp size={16} />} />
      </div>

      {!investors.length ? <Card className="mt-5"><Empty icon={<Users size={22} />} title="No investors yet" sub="Create a profile with the investor's name and the money they gave. A login is made for them at once, and you get the email and password to hand over." action={<Button variant="gold" onClick={() => { setF(blank()); setErr(''); setAdd(true) }}>New investor</Button>} /></Card> : (
        <div className="mt-5 grid gap-5 lg:grid-cols-2 2xl:grid-cols-3">
          {accounts.map(({ inv, a }) => (
            <Link key={inv.id} to={`/admin/investors/${inv.id}`} className="card group block p-5 transition hover:-translate-y-0.5 hover:shadow-pop">
              <div className="flex items-start gap-3"><Avatar name={inv.name} size={40} color="#9A7A2C" /><div className="min-w-0 flex-1"><h3 className="truncate text-lg font-extrabold text-brand-700 group-hover:underline">{inv.name}</h3><p className="truncate text-xs text-[#888]">{inv.phone ? prettyPhone(inv.phone) : inv.loginEmail}</p></div>{!inv.active && <Badge tone="red">Login off</Badge>}</div>
              <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                <div><p className="text-[11px] text-[#888]">Money given</p><p className="num font-extrabold text-brand-700">{pkrShort(a.invested)}</p></div>
                <div><p className="text-[11px] text-[#888]">Investment left</p><p className="num font-extrabold text-brand-700">{pkrShort(a.balance)}</p></div>
                <div><p className="text-[11px] text-[#888]">In running projects</p><p className="num font-semibold">{pkrShort(a.inProjects)}</p></div>
                <div><p className="text-[11px] text-[#888]">Profit share so far</p><p className={`num font-semibold ${a.profit < 0 ? 'text-[#B23B2E]' : a.profit > 0 ? 'text-[#1F8A4C]' : ''}`}>{pkrShort(a.profit)}</p></div>
              </div>
              <p className="mt-4 flex items-center gap-1.5 border-t border-line pt-3 text-xs text-[#888]"><Building2 size={13} />{a.projects.length ? `${a.projects.length} project${a.projects.length === 1 ? '' : 's'}: ${a.projects.map(x => x.project.name).join(', ')}` : 'No project linked yet'}</p>
            </Link>
          ))}
        </div>
      )}

      <Card className="mt-5" title="Sold projects and how the profit was shared" action={`Dastoor income ${pkr(income)}`} pad={false}>
        {sold.length ? (
          <div className="overflow-x-auto"><table className="w-full text-sm">
            <thead><tr><th className="th pl-5">Project</th><th className="th">Investor</th><th className="th text-right">Sold for</th><th className="th text-right">Spent</th><th className="th text-right">Profit</th><th className="th text-right">Investor's share</th><th className="th pr-5 text-right">Dastoor income</th></tr></thead>
            <tbody>
              {sold.map(({ p, m }) => { const inv = investors.find(i => i.id === p.investorId); return (
                <tr key={p.id} onClick={() => nav(`/admin/projects/${p.id}`)} className="cursor-pointer hover:bg-[#FAF9F6]">
                  <td className="td pl-5"><b className="text-brand-700">{p.name}</b><p className="text-[11px] text-[#999]">Sold {fmtDate(p.sale!.date)}{p.sale!.buyer ? ` to ${p.sale!.buyer}` : ''}</p></td>
                  <td className="td">{inv ? inv.name : <span className="text-[#999]">Dastoor's own money</span>}</td>
                  <td className="td num text-right">{pkr(m.price)}</td><td className="td num text-right">{pkr(m.cost)}</td>
                  <td className={`td num text-right font-semibold ${m.profit < 0 ? 'text-[#B23B2E]' : ''}`}>{pkr(m.profit)}</td>
                  <td className="td num text-right">{inv ? `${pkr(m.investorShare)} · ${pct}%` : '—'}</td>
                  <td className={`td num pr-5 text-right font-extrabold ${m.companyShare < 0 ? 'text-[#B23B2E]' : 'text-[#1F8A4C]'}`}>{pkr(m.companyShare)}</td>
                </tr>) })}
              <tr className="bg-[#FAF8F2] font-bold text-brand-700"><td className="td pl-5" colSpan={4}>Total</td><td className="td num text-right">{pkr(sold.reduce((t, x) => t + x.m.profit, 0))}</td><td className="td num text-right">{pkr(sold.reduce((t, x) => t + x.m.investorShare, 0))}</td><td className="td num pr-5 text-right">{pkr(income)}</td></tr>
            </tbody>
          </table></div>
        ) : <p className="px-5 pb-6 text-sm text-[#8b8f88]">No project has been sold yet. Open a project in Project expenses and use "Record sale": the profit is worked out and split {pct} / {100 - pct} with its investor at once. A loss stays with Dastoor.</p>}
      </Card>

      <Modal open={add} onClose={() => !busy && setAdd(false)} title="New investor profile" width={520} footer={<><Button variant="outline" onClick={() => setAdd(false)} disabled={busy}>Cancel</Button><Button onClick={create} disabled={busy}>{busy ? 'Creating…' : 'Create profile and login'}</Button></>}>
        <div className="space-y-3">
          <Field label="Name"><Input value={f.name} onChange={e => setF({ ...f, name: e.target.value })} placeholder="Full name" autoFocus /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Mobile (optional)"><Input value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} placeholder="0300 1234567" /></Field>
            <Field label="Email (optional)" hint="Used as their login. Without one, a login starting with their first name is made."><Input type="email" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} placeholder="name@example.com" /></Field>
          </div>
          <Field label="Address"><Input value={f.address} onChange={e => setF({ ...f, address: e.target.value })} /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Money given (PKR)" hint="More payments can be added later."><Input value={f.amount} onChange={e => setF({ ...f, amount: money(e.target.value) })} inputMode="numeric" placeholder="e.g. 30,000,000" /></Field>
            <Field label="Received on"><Input type="date" value={f.date} max={format(new Date(), 'yyyy-MM-dd')} onChange={e => setF({ ...f, date: e.target.value })} /></Field>
          </div>
          <Field label="Notes (only you see these)"><Textarea value={f.notes} onChange={e => setF({ ...f, notes: e.target.value })} placeholder="Anything about the agreement, CNIC, bank details…" /></Field>
          {err && <p className="text-sm font-medium text-[#A2271B]">{err}</p>}
          <p className="rounded-lg bg-cream px-3 py-2 text-xs text-[#6d6550]">A login is created straight away. On the next screen you get the login email and a password to give to the investor. They can only look at their own account.</p>
        </div>
      </Modal>
      <CredentialsModal creds={creds} onClose={() => { const id = creds!.id; setCreds(null); nav(`/admin/investors/${id}`) }} />
    </div>
  )
}
