import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { format } from 'date-fns'
import { ArrowLeft, Copy, HandCoins, KeyRound, Link2, Pencil, Trash2, TrendingUp, UserCheck, UserX, Wallet, X } from 'lucide-react'
import { Badge, Button, Card, Confirm, Field, Input, Modal, PageHeader, Select, Textarea } from '../../components/ui'
import InvestorView from '../../components/InvestorView'
import CredentialsModal, { type Creds } from '../../components/Credentials'
import { useMe, useStore } from '../../store/useStore'
import { investorAccount, makePassword } from '../../lib/investors'
import { fmtDate, normalizePhone, pkr, prettyPhone } from '../../lib/format'
import { LIVE, callApi } from '../../lib/supabase'
import { asRemote } from '../../lib/sync'
import { INVESTOR_PURPOSES, type InvestorMoneyKind, type MoneyEntry } from '../../data/types'

const money = (v: string) => { const d = v.replace(/\D/g, ''); return d ? Number(d).toLocaleString('en-PK') : '' }

/** One investor: profile, login, money in and out, linked projects, and the account exactly as the investor sees it. */
export default function InvestorDetail() {
  const { id } = useParams()
  const me = useMe()!
  const nav = useNavigate()
  const { investors, expenseProjects, projectExpenses, updateInvestor, deleteInvestor, addInvestorMoney, removeInvestorMoney, updateExpenseProject, toast } = useStore()
  const inv = investors.find(i => i.id === id)
  const [edit, setEdit] = useState(false); const [pf, setPf] = useState({ name: '', phone: '', email: '', address: '', purpose: '', notes: '' })
  const [entry, setEntry] = useState<null | InvestorMoneyKind>(null); const [ef, setEf] = useState({ amount: '', date: '', note: '' })
  const [creds, setCreds] = useState<Creds | null>(null)
  const [confirm, setConfirm] = useState<null | 'password' | 'toggle' | 'delete'>(null)
  const [delMoney, setDelMoney] = useState<null | { kind: InvestorMoneyKind; entry: MoneyEntry }>(null)
  const [busy, setBusy] = useState(false)
  if (!inv) return <div className="p-10 text-center text-sm">Investor not found. <Link to="/admin/investors" className="text-gold-700 underline">Back</Link></div>
  const a = investorAccount(inv, expenseProjects, projectExpenses)
  const free = expenseProjects.filter(p => !p.investorId)
  const run = async (fn: () => Promise<void>) => { setBusy(true); try { await fn() } catch (e: any) { toast(e?.message || 'That did not work', 'err') } finally { setBusy(false) } }

  const saveProfile = () => {
    if (pf.name.trim().length < 2) return toast('Enter the name', 'warn')
    updateInvestor(inv.id, { name: pf.name.trim(), phone: pf.phone.trim() ? normalizePhone(pf.phone) : '', email: pf.email.trim().toLowerCase(), address: pf.address.trim(), purpose: pf.purpose.trim(), notes: pf.notes.trim() })
    setEdit(false); toast('Profile saved')
  }
  const saveEntry = () => {
    const amount = +ef.amount.replace(/\D/g, '') || 0
    if (!amount) return toast('Enter the amount', 'warn')
    addInvestorMoney(inv.id, entry!, { date: new Date(`${ef.date}T12:00:00`).toISOString(), amount, note: ef.note.trim() || undefined }, me.id)
    toast(entry === 'contributions' ? `${pkr(amount)} received from ${inv.name}` : entry === 'profits' ? `Profit of ${pkr(amount)} added to the account of ${inv.name}` : `${pkr(amount)} paid to ${inv.name}`); setEntry(null)
  }
  const newPassword = () => run(async () => {
    const password = makePassword()
    if (LIVE) await callApi('investors', { action: 'password', id: inv.id, password })
    else updateInvestor(inv.id, { password })
    useStore.getState().log({ userId: me.id, type: 'user', text: `Made a new password for investor ${inv.name}`, target: 'Investors' })
    setCreds({ name: inv.name, loginEmail: inv.loginEmail, password })
  })
  const toggle = () => run(async () => {
    const active = !inv.active
    if (LIVE) { await callApi('investors', { action: active ? 'reactivate' : 'deactivate', id: inv.id }); asRemote(() => updateInvestor(inv.id, { active })) }
    else updateInvestor(inv.id, { active })
    toast(active ? `${inv.name} can sign in again` : `${inv.name} can no longer sign in`)
  })
  const remove = () => run(async () => {
    if (LIVE) {
      await callApi('investors', { action: 'delete', id: inv.id })
      asRemote(() => useStore.setState(s => ({ investors: s.investors.filter(i => i.id !== inv.id), expenseProjects: s.expenseProjects.map(p => p.investorId === inv.id ? { ...p, investorId: undefined } : p) })))
      useStore.getState().log({ userId: me.id, type: 'user', text: `Deleted the investor profile of ${inv.name}`, target: 'Investors' })
    } else deleteInvestor(inv.id, me.id)
    toast(`${inv.name} deleted`); nav('/admin/investors')
  })

  return (
    <div className="mx-auto max-w-[1400px] p-5 lg:p-8">
      <Link to="/admin/investors" className="mb-3 inline-flex items-center gap-1.5 text-sm text-[#7b827c] hover:text-brand-700"><ArrowLeft size={15} /> Investors</Link>
      <PageHeader title={<span className="flex items-center gap-3">{inv.name}{inv.active ? <Badge tone="green">Login active</Badge> : <Badge tone="red">Login off</Badge>}</span>}
        sub={<span className="flex flex-wrap gap-x-3 gap-y-1">{inv.phone && <span>{prettyPhone(inv.phone)}</span>}{inv.email && <span>{inv.email}</span>}{inv.address && <span>{inv.address}</span>}{inv.purpose && <span>Money for: {inv.purpose}</span>}<span>Profile made {fmtDate(inv.createdAt)}</span></span>}
        actions={<>
          <Button variant="outline" icon={<Pencil size={14} />} onClick={() => { setPf({ name: inv.name, phone: inv.phone ? prettyPhone(inv.phone) : '', email: inv.email || '', address: inv.address || '', purpose: inv.purpose || '', notes: inv.notes || '' }); setEdit(true) }}>Edit profile</Button>
          <Button variant="outline" icon={<Wallet size={15} />} onClick={() => { setEf({ amount: '', date: format(new Date(), 'yyyy-MM-dd'), note: '' }); setEntry('payouts') }}>Paid back</Button>
          <Button variant="outline" icon={<TrendingUp size={15} />} onClick={() => { setEf({ amount: '', date: format(new Date(), 'yyyy-MM-dd'), note: '' }); setEntry('profits') }}>Add profit</Button>
          <Button variant="gold" icon={<HandCoins size={15} />} onClick={() => { setEf({ amount: '', date: format(new Date(), 'yyyy-MM-dd'), note: '' }); setEntry('contributions') }}>Money received</Button>
        </>} />

      <div className="mb-5 grid gap-5 lg:grid-cols-[1.1fr_1fr]">
        <Card title="Login for the investor">
          <div className="flex items-center gap-3 rounded-lg border border-line bg-[#FAF9F6] px-3 py-2.5">
            <div className="min-w-0 flex-1"><p className="text-[11px] font-bold uppercase tracking-wide text-[#8b8f88]">Login (email)</p><p className="select-all break-all font-mono text-sm font-semibold text-brand-700">{inv.loginEmail}</p></div>
            <button onClick={() => navigator.clipboard?.writeText(inv.loginEmail).then(() => toast('Login copied'), () => {})} className="rounded-lg p-2 text-brand-700 hover:bg-brand-50" aria-label="Copy login"><Copy size={16} /></button>
          </div>
          <p className="mt-2 text-xs text-[#8b8f88]">They sign in on the same website as the team and see only their own account, read-only. The password was shown when the profile was made; if it is lost, make a new one.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant="outline" icon={<KeyRound size={13} />} disabled={busy} onClick={() => setConfirm('password')}>New password</Button>
            <Button size="sm" variant="outline" icon={inv.active ? <UserX size={13} /> : <UserCheck size={13} />} disabled={busy} onClick={() => setConfirm('toggle')}>{inv.active ? 'Turn login off' : 'Turn login on'}</Button>
            <Button size="sm" variant="ghost" className="text-[#B23B2E] hover:bg-[#FDF3F1]" icon={<Trash2 size={13} />} disabled={busy} onClick={() => setConfirm('delete')}>Delete investor</Button>
          </div>
          {inv.notes && <div className="mt-4 border-t border-line pt-3"><p className="label">Your notes (not shown to the investor)</p><p className="whitespace-pre-wrap text-sm text-[#4d564f]">{inv.notes}</p></div>}
        </Card>
        <Card title="Projects built with this investor's money" action={`${a.projects.length} linked`}>
          {a.projects.map(({ project: p, money: m }) => (
            <div key={p.id} className="mb-2 flex items-center gap-3 rounded-lg border border-line px-3 py-2 text-sm">
              <Link to={`/admin/projects/${p.id}`} className="min-w-0 flex-1 truncate font-semibold text-brand-700 hover:underline">{p.name}</Link>
              <span className="num text-xs text-[#666]">{m.sold ? `sold · share ${pkr(m.investorShare)}` : `spent ${pkr(m.cost)}`}</span>
              <button onClick={() => { updateExpenseProject(p.id, { investorId: undefined }); toast(`${p.name} is no longer linked to ${inv.name}`) }} className="rounded p-1 text-[#999] hover:bg-[#FDF3F1] hover:text-[#B23B2E]" aria-label="Unlink project" title="Unlink"><X size={14} /></button>
            </div>
          ))}
          {!a.projects.length && <p className="mb-3 text-sm text-[#8b8f88]">No project yet. Link one here, or choose this investor when you create a project in Project expenses.</p>}
          {free.length > 0
            ? <Field label="Link a project"><Select value="" onChange={e => { const p = free.find(x => x.id === e.target.value); if (p) { updateExpenseProject(p.id, { investorId: inv.id }); toast(`${p.name} linked to ${inv.name}`) } }}><option value="">Choose a project…</option>{free.map(p => <option key={p.id} value={p.id}>{p.name}{p.status === 'completed' ? ' (completed)' : ''}</option>)}</Select></Field>
            : <p className="flex items-center gap-1.5 text-xs text-[#8b8f88]"><Link2 size={13} /> Every project already has an investor. Create a new one in Project expenses.</p>}
        </Card>
      </div>

      <p className="mb-3 text-xs font-bold uppercase tracking-[.14em] text-[#8b8f88]">The account, as {inv.name} sees it</p>
      <InvestorView investor={inv} projects={expenseProjects} expenses={projectExpenses} onRemoveMoney={(kind, entry) => setDelMoney({ kind, entry })} />

      <Modal open={edit} onClose={() => setEdit(false)} title="Edit profile" width={500} footer={<><Button variant="outline" onClick={() => setEdit(false)}>Cancel</Button><Button onClick={saveProfile}>Save</Button></>}>
        <div className="space-y-3">
          <Field label="Name"><Input value={pf.name} onChange={e => setPf({ ...pf, name: e.target.value })} /></Field>
          <div className="grid gap-3 sm:grid-cols-2"><Field label="Mobile"><Input value={pf.phone} onChange={e => setPf({ ...pf, phone: e.target.value })} /></Field><Field label="Email" hint="For your records. The login stays the same."><Input value={pf.email} onChange={e => setPf({ ...pf, email: e.target.value })} /></Field></div>
          <Field label="Address"><Input value={pf.address} onChange={e => setPf({ ...pf, address: e.target.value })} /></Field>
          <Field label="What is the money for?"><Input value={pf.purpose} onChange={e => setPf({ ...pf, purpose: e.target.value })} list="investor-purposes" placeholder="e.g. Construction" /><datalist id="investor-purposes">{INVESTOR_PURPOSES.map(p => <option key={p} value={p} />)}</datalist></Field>
          <Field label="Notes (only you see these)"><Textarea value={pf.notes} onChange={e => setPf({ ...pf, notes: e.target.value })} /></Field>
        </div>
      </Modal>
      <Modal open={!!entry} onClose={() => setEntry(null)} title={entry === 'contributions' ? `Money received from ${inv.name}` : entry === 'profits' ? `Add profit for ${inv.name}` : `Paid back to ${inv.name}`} width={440} footer={<><Button variant="outline" onClick={() => setEntry(null)}>Cancel</Button><Button onClick={saveEntry}>Save</Button></>}>
        <div className="space-y-3">
          {entry === 'payouts' && <p className="rounded-lg bg-cream px-3 py-2 text-xs text-[#6d6550]">Investment left: <b>{pkr(a.balance)}</b>, of which {pkr(a.inProjects)} is in running projects and <b>{pkr(a.free)}</b> is not in use.</p>}
          {entry === 'contributions' && <p className="rounded-lg bg-cream px-3 py-2 text-xs text-[#6d6550]">Add one entry for every payment you receive, each with its own date.</p>}
          {entry === 'profits' && <p className="rounded-lg bg-[#EEF6F0] px-3 py-2 text-xs text-[#1F6B37]">This amount is added to the account and shown everywhere as <b>profit</b>, separate from the money the investor gave. Use it when, for example, a plot bought with their money is sold.{a.projects.length > 0 && <> The share of a project recorded as sold in Project expenses is added by itself: do not enter that again here.</>}</p>}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={entry === 'profits' ? 'Profit amount (PKR)' : 'Amount (PKR)'}><Input value={ef.amount} onChange={e => setEf({ ...ef, amount: money(e.target.value) })} inputMode="numeric" placeholder="e.g. 5,000,000" autoFocus /></Field>
            <Field label="Date"><Input type="date" value={ef.date} max={format(new Date(), 'yyyy-MM-dd')} onChange={e => setEf({ ...ef, date: e.target.value })} /></Field>
          </div>
          <Field label={entry === 'profits' ? 'Profit from (the investor sees it)' : 'Note (the investor sees it)'}><Input value={ef.note} onChange={e => setEf({ ...ef, note: e.target.value })} placeholder={entry === 'contributions' ? 'e.g. Bank transfer, second payment' : entry === 'profits' ? 'e.g. Profit from the sale of Plot 214' : 'e.g. By cheque'} /></Field>
        </div>
      </Modal>
      <Confirm open={confirm === 'password'} onClose={() => setConfirm(null)} title="Make a new password?" confirmLabel="Make new password" body={<>The current password of <b>{inv.name}</b> stops working. You get the new one on the next screen to give to them.</>} onConfirm={newPassword} />
      <Confirm open={confirm === 'toggle'} onClose={() => setConfirm(null)} danger={inv.active} title={inv.active ? 'Turn this login off?' : 'Turn this login on again?'} confirmLabel={inv.active ? 'Turn off' : 'Turn on'} body={inv.active ? <><b>{inv.name}</b> will not be able to sign in. The account and its figures are kept.</> : <><b>{inv.name}</b> will be able to sign in again with the same login.</>} onConfirm={toggle} />
      <Confirm open={confirm === 'delete'} onClose={() => setConfirm(null)} danger title="Delete this investor?" confirmLabel="Delete investor" body={<>Delete <b>{inv.name}</b>, their login and the record of the money they gave ({pkr(a.invested)})? Their projects and expenses are kept but no longer linked to an investor. This cannot be undone.</>} onConfirm={remove} />
      <Confirm open={!!delMoney} onClose={() => setDelMoney(null)} danger title="Delete this entry?" confirmLabel="Delete" body={delMoney && <>Remove <b>{pkr(delMoney.entry.amount)}</b> {delMoney.kind === 'contributions' ? 'received' : delMoney.kind === 'profits' ? 'of profit added' : 'paid back'} on {fmtDate(delMoney.entry.date)}? The deletion is recorded in the activity log.</>} onConfirm={() => { removeInvestorMoney(inv.id, delMoney!.kind, delMoney!.entry.id, me.id); toast('Entry deleted') }} />
      <CredentialsModal creds={creds} onClose={() => setCreds(null)} />
    </div>
  )
}
