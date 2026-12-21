import { useState } from 'react'
import { Database, KeyRound, Pencil, Plus, RotateCcw, UserX, UserCheck } from 'lucide-react'
import { Avatar, Badge, Button, Card, Confirm, Field, Input, Modal, PageHeader, Select, Tabs, cx } from '../../components/ui'
import { useMe, useStore } from '../../store/useStore'
import { ROLE_LABEL, type Role, type User } from '../../data/types'
import { SALES_PROJECTS } from '../../data/seed'
import { n0, normalizePhone } from '../../lib/format'
import { LIVE, callApi } from '../../lib/supabase'
import { asRemote } from '../../lib/sync'

const COLORS = ['#3F6B4A', '#B8963E', '#2F6FB0', '#7A5BA8', '#1F8A70', '#B23B2E', '#9A7A2C']
const MIN_PW = LIVE ? 8 : 6

export default function SettingsPage() {
  const me = useMe()!
  const { users, priceList, towerUnits, rules, docs, addUser, updateUser, updatePrice, resetDemo, loadStartingData, toast } = useStore()
  const [tab, setTab] = useState<'team' | 'prices' | 'data'>('team')
  const [add, setAdd] = useState(false); const [f, setF] = useState({ name: '', email: '', phone: '', role: 'agent' as Role, password: '' })
  const [edit, setEdit] = useState<User | null>(null); const [limit, setLimit] = useState('')
  const [info, setInfo] = useState<User | null>(null); const [infoF, setInfoF] = useState({ name: '', phone: '', capacity: '' })
  const [pw, setPw] = useState<User | null>(null); const [newPw, setNewPw] = useState('')
  const [deact, setDeact] = useState<User | null>(null)
  const [reset, setReset] = useState(false)
  const [busy, setBusy] = useState(false)
  const [prices, setPrices] = useState<Record<string, { rate: string; discount: string }>>({})

  const run = async (fn: () => Promise<void>) => { setBusy(true); try { await fn() } catch (e: any) { toast(e.message, 'err') } finally { setBusy(false) } }

  const create = () => run(async () => {
    if (f.name.trim().length < 2 || !f.email.includes('@') || normalizePhone(f.phone).length < 12) return toast('Enter the name, a valid email and mobile number', 'warn')
    if (users.some(u => u.email.toLowerCase() === f.email.trim().toLowerCase())) return toast('This email is already used', 'warn')
    if (users.some(u => normalizePhone(u.phone) === normalizePhone(f.phone))) return toast('This mobile number is already used', 'warn')
    if (f.password.length < MIN_PW) return toast(`The first password needs at least ${MIN_PW} characters`, 'warn')
    const profile = { name: f.name.trim(), email: f.email.trim().toLowerCase(), phone: normalizePhone(f.phone), role: f.role, color: COLORS[users.length % COLORS.length], discountLimit: f.role === 'manager' ? 500 : 0, capacity: 25 }
    if (LIVE) {
      const out = await callApi<{ profile: User }>('admin-users', { action: 'create', password: f.password, profile })
      asRemote(() => useStore.setState(s => ({ users: s.users.some(u => u.id === out.profile.id) ? s.users : [...s.users, out.profile] })))
      useStore.getState().log({ userId: me.id, type: 'user', text: `Created account for ${profile.name} (${profile.role})`, target: 'Users' })
    } else addUser({ ...profile, password: f.password }, me.id)
    setAdd(false); toast(`Account created for ${f.name}. Share the email and password with them.`)
  })
  const resetPassword = () => run(async () => {
    if (newPw.length < MIN_PW) return toast(`At least ${MIN_PW} characters`, 'warn')
    if (LIVE) await callApi('admin-users', { action: 'password', id: pw!.id, password: newPw })
    else updateUser(pw!.id, { password: newPw })
    useStore.getState().log({ userId: me.id, type: 'user', text: `Reset the password of ${pw!.name}`, target: 'Users' })
    setPw(null); toast('Password reset · share it with them privately')
  })
  const setActive = (u: User, active: boolean) => run(async () => {
    if (LIVE) await callApi('admin-users', { action: active ? 'reactivate' : 'deactivate', id: u.id })
    updateUser(u.id, active ? { active: true } : { active: false, onDuty: false })
    toast(active ? `${u.name} reactivated` : `${u.name} deactivated`)
  })
  const saveInfo = () => {
    if (infoF.name.trim().length < 2 || normalizePhone(infoF.phone).length < 12) return toast('Enter the name and a valid mobile number', 'warn')
    if (users.some(u => u.id !== info!.id && normalizePhone(u.phone) === normalizePhone(infoF.phone))) return toast('This mobile number is already used', 'warn')
    updateUser(info!.id, { name: infoF.name.trim(), phone: normalizePhone(infoF.phone), capacity: Math.max(1, +infoF.capacity || 25) }); setInfo(null); toast('Saved')
  }
  const missing = [!priceList.length && 'price list', !towerUnits.length && 'tower units', !rules.length && 'assignment rules', !docs.some(d => d.file) && 'original documents'].filter(Boolean) as string[]

  return (
    <div className="mx-auto max-w-[1200px] p-5 lg:p-8">
      <PageHeader title="Settings" sub="Team accounts, price list and discount limits" />
      <Tabs value={tab} onChange={setTab} tabs={[{ id: 'team', label: 'Team accounts', count: users.length }, { id: 'prices', label: 'Price list' }, { id: 'data', label: LIVE ? 'Starting data' : 'Demo data' }]} />
      {tab === 'team' && <Card className="mt-5" pad={false} title="Team accounts" action={<Button size="sm" icon={<Plus size={14} />} onClick={() => { setF({ name: '', email: '', phone: '', role: 'agent', password: '' }); setAdd(true) }}>Add person</Button>}>
        <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr><th className="th pl-5">Person</th><th className="th">Role</th><th className="th">Sign-in</th><th className="th text-right">Discount limit</th><th className="th">Status</th><th className="th pr-5 text-right">Actions</th></tr></thead>
          <tbody>{users.map(u => <tr key={u.id} className={cx(!u.active && 'opacity-50')}><td className="td pl-5"><span className="flex items-center gap-2.5"><Avatar user={u} size={30} /><span><b>{u.name}</b><span className="block text-xs text-[#888]">{u.phone}</span></span></span></td><td className="td">{ROLE_LABEL[u.role]}</td><td className="td text-[#666]">{u.email}</td><td className="td num text-right">{u.role === 'owner' ? 'No limit' : ['agent', 'manager'].includes(u.role) ? `PKR ${n0(u.discountLimit)}/sq ft` : '—'}</td><td className="td">{u.active ? <Badge tone="green">Active</Badge> : <Badge tone="red">Deactivated</Badge>}</td>
            <td className="td pr-5"><div className="flex justify-end gap-1">
              <Button size="sm" variant="ghost" icon={<Pencil size={13} />} onClick={() => { setInfo(u); setInfoF({ name: u.name, phone: u.phone, capacity: String(u.capacity) }) }}>Edit</Button>
              {['agent', 'manager'].includes(u.role) && <Button size="sm" variant="ghost" onClick={() => { setEdit(u); setLimit(String(u.discountLimit)) }}>Limit</Button>}
              {u.id !== me.id && <Button size="sm" variant="ghost" icon={<KeyRound size={13} />} onClick={() => { setPw(u); setNewPw('') }}>Password</Button>}
              {u.id !== me.id && (u.active ? <Button size="sm" variant="ghost" icon={<UserX size={13} />} className="text-[#A2271B]" onClick={() => setDeact(u)}>Deactivate</Button> : <Button size="sm" variant="ghost" icon={<UserCheck size={13} />} disabled={busy} onClick={() => setActive(u, true)}>Reactivate</Button>)}
            </div></td></tr>)}</tbody></table></div>
        <p className="border-t border-line px-5 py-3 text-xs text-[#999]">To change your own password, use the menu under your name at the top right.</p>
      </Card>}
      {tab === 'prices' && <Card className="mt-5" title="Price list" action="Only the owner can change rates. Every change is logged." pad={false}>
        {!priceList.length ? <p className="px-5 pb-5 text-sm text-[#888]">No price list yet. Load it from the <button className="font-semibold text-gold-700 underline" onClick={() => setTab('data')}>Starting data</button> tab.</p> : <>
        <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr><th className="th pl-5">Project</th><th className="th">Category</th><th className="th">Rate / sq ft (PKR)</th><th className="th">List discount / sq ft</th><th className="th">Default terms</th><th className="th pr-5" /></tr></thead>
          <tbody>{priceList.map(p => { const v = prices[p.id] || { rate: String(p.rate), discount: String(p.discount) }; const dirty = +v.rate !== p.rate || +v.discount !== p.discount; return (
            <tr key={p.id}><td className="td pl-5 font-semibold">{SALES_PROJECTS.find(x => x.id === p.projectId)?.name}</td><td className="td">{p.category}</td>
              <td className="td"><Input value={v.rate} onChange={e => setPrices({ ...prices, [p.id]: { ...v, rate: e.target.value.replace(/\D/g, '') } })} className="w-32 py-1.5" /></td>
              <td className="td"><Input value={v.discount} onChange={e => setPrices({ ...prices, [p.id]: { ...v, discount: e.target.value.replace(/\D/g, '') } })} className="w-28 py-1.5" /></td>
              <td className="td text-xs text-[#777]">{p.downPct}% down · {p.months} months{p.possessionPct ? ` · ${p.possessionPct}% possession` : ''}</td>
              <td className="td pr-5 text-right">{dirty && <Button size="sm" onClick={() => { if (!+v.rate) return toast('Enter a rate', 'warn'); updatePrice(p.id, { rate: +v.rate, discount: +v.discount }, me.id); const { [p.id]: _, ...rest } = prices; setPrices(rest); toast('Price updated · new plans use this rate') }}>Save</Button>}</td></tr>) })}</tbody></table></div>
        <p className="border-t border-line px-5 py-3 text-xs text-[#999]">Faisal Hills plot rates are starting values: check them before sending plans. Faisal Jewel and The Hills Residences rates come from the uploaded payment plans.</p></>}
      </Card>}
      {tab === 'data' && (LIVE ? <Card className="mt-5" title="Starting data">
        <p className="max-w-2xl text-sm text-[#555]">Fills an empty database with the standard price list, the Faisal Jewel and Hills Residences units (all marked available), the six standard assignment rules and the original developer payment plans. Anything that already exists is left alone, so it is safe to press again.</p>
        {missing.length ? <p className="mt-3 text-sm font-semibold text-[#9A5B05]">Not loaded yet: {missing.join(', ')}.</p> : <p className="mt-3 text-sm font-semibold text-[#1F6B37]">Everything is loaded.</p>}
        <Button className="mt-4" icon={<Database size={15} />} disabled={!missing.length} onClick={() => { loadStartingData(me.id); toast('Starting data loaded') }}>Load starting data</Button>
        <p className="mt-5 max-w-2xl text-xs text-[#888]">Plot statuses on the Faisal Hills master plan start as available. Mark sold and booked plots from the master plan, or import them all at once from Inventory → Import statuses.</p>
      </Card> : <Card className="mt-5" title="Demo data"><p className="max-w-xl text-sm text-[#555]">This copy runs on sample data saved in this browser, so every button can be tried safely. Resetting puts back the original sample leads, expenses and plans for everyone using this browser.</p><Button className="mt-4" variant="outline" icon={<RotateCcw size={15} />} onClick={() => setReset(true)}>Reset demo data</Button></Card>)}

      <Modal open={add} onClose={() => setAdd(false)} title="Add a person" width={480} footer={<><Button variant="outline" onClick={() => setAdd(false)}>Cancel</Button><Button onClick={create} disabled={busy}>{busy ? 'Creating…' : 'Create account'}</Button></>}>
        <div className="space-y-3"><Field label="Full name"><Input value={f.name} onChange={e => setF({ ...f, name: e.target.value })} autoFocus /></Field>
          <div className="grid gap-3 sm:grid-cols-2"><Field label="Email" hint="They sign in with this or the mobile number"><Input type="email" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} /></Field><Field label="Mobile"><Input value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} placeholder="03xx xxxxxxx" /></Field></div>
          <div className="grid gap-3 sm:grid-cols-2"><Field label="Role"><Select value={f.role} onChange={e => setF({ ...f, role: e.target.value as Role })}>{(['manager', 'agent', 'admin', 'pm', 'owner'] as Role[]).map(r => <option key={r} value={r}>{ROLE_LABEL[r]}{r === 'owner' ? ' (full access)' : ''}</option>)}</Select></Field><Field label="First password" hint={`At least ${MIN_PW} characters`}><Input value={f.password} onChange={e => setF({ ...f, password: e.target.value })} /></Field></div>
          <p className="text-xs text-[#888]">{f.role === 'pm' ? 'Project managers only see the construction projects you give them.' : f.role === 'admin' ? 'Admins record office expenses and keep inventory and documents up to date.' : f.role === 'agent' ? 'Agents work their own leads and can add leads they find.' : f.role === 'owner' ? 'A second owner sees and can change everything, including money and accounts.' : 'Managers run the sales team but cannot change prices or export data.'}</p></div>
      </Modal>
      <Modal open={!!info} onClose={() => setInfo(null)} title={`Edit · ${info?.name}`} width={420} footer={<><Button variant="outline" onClick={() => setInfo(null)}>Cancel</Button><Button onClick={saveInfo}>Save</Button></>}>
        <div className="space-y-3">
          <Field label="Full name"><Input value={infoF.name} onChange={e => setInfoF({ ...infoF, name: e.target.value })} /></Field>
          <Field label="Mobile" hint="Used to sign in with the mobile number"><Input value={infoF.phone} onChange={e => setInfoF({ ...infoF, phone: e.target.value })} /></Field>
          {info?.role === 'agent' && <Field label="Capacity (open leads)" hint="Share-in-turn gives new leads to agents below this first"><Input value={infoF.capacity} onChange={e => setInfoF({ ...infoF, capacity: e.target.value.replace(/\D/g, '') })} /></Field>}
          <p className="text-xs text-[#888]">The sign-in email can't be changed here. Create a new account if it must change.</p>
        </div>
      </Modal>
      <Modal open={!!edit} onClose={() => setEdit(null)} title={`Discount limit · ${edit?.name}`} width={420} footer={<><Button variant="outline" onClick={() => setEdit(null)}>Cancel</Button><Button onClick={() => { updateUser(edit!.id, { discountLimit: +limit || 0 }); setEdit(null); toast('Limit saved') }}>Save</Button></>}>
        <Field label="Extra discount allowed without approval (PKR per sq ft)" hint="Above this, the plan goes to the owner for approval."><Input value={limit} onChange={e => setLimit(e.target.value.replace(/\D/g, ''))} /></Field>
      </Modal>
      <Modal open={!!pw} onClose={() => setPw(null)} title={`Reset password · ${pw?.name}`} width={420} footer={<><Button variant="outline" onClick={() => setPw(null)}>Cancel</Button><Button onClick={resetPassword} disabled={busy}>{busy ? 'Saving…' : 'Reset'}</Button></>}>
        <Field label="New password" hint={`At least ${MIN_PW} characters`}><Input value={newPw} onChange={e => setNewPw(e.target.value)} autoFocus /></Field>
      </Modal>
      <Confirm open={!!deact} onClose={() => setDeact(null)} danger title={`Deactivate ${deact?.name}?`} confirmLabel="Deactivate" body={<>They are signed out and can no longer sign in. Their open leads go back to the lead inbox so nothing is lost.</>} onConfirm={() => setActive(deact!, false)} />
      <Confirm open={reset} onClose={() => setReset(false)} danger title="Reset all demo data?" confirmLabel="Reset" body="Leads, plans, expenses and changes made in this browser will go back to the original sample data." onConfirm={() => { resetDemo(); toast('Demo data reset') }} />
    </div>
  )
}
