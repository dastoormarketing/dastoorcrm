import { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { Button, Modal } from './ui'

export type Creds = { name: string; loginEmail: string; password: string; fresh?: boolean }

/** Shows a login once, so the owner can hand it to the person. The password is not shown again afterwards. */
export default function CredentialsModal({ creds, onClose }: { creds: Creds | null; onClose: () => void }) {
  const [copied, setCopied] = useState('')
  if (!creds) return null
  const site = `${location.origin}${import.meta.env.BASE_URL}`.replace(/\/$/, '')
  const copy = async (what: string, text: string) => {
    try { await navigator.clipboard.writeText(text); setCopied(what); setTimeout(() => setCopied(''), 1800) } catch { /* the text can still be selected by hand */ }
  }
  const all = `Dastoor Marketing & Builders · investor login\nWebsite: ${site}\nLogin: ${creds.loginEmail}\nPassword: ${creds.password}`
  const row = (label: string, value: string, key: string) => (
    <div className="flex items-center gap-3 rounded-lg border border-line bg-[#FAF9F6] px-3 py-2.5">
      <div className="min-w-0 flex-1"><p className="text-[11px] font-bold uppercase tracking-wide text-[#8b8f88]">{label}</p><p className="select-all break-all font-mono text-[15px] font-semibold text-brand-700">{value}</p></div>
      <button onClick={() => copy(key, value)} className="flex-none rounded-lg p-2 text-brand-700 hover:bg-brand-50" aria-label={`Copy ${label.toLowerCase()}`}>{copied === key ? <Check size={16} className="text-[#1F8A4C]" /> : <Copy size={16} />}</button>
    </div>
  )
  return (
    <Modal open onClose={onClose} title={creds.fresh ? `Login created for ${creds.name}` : `New password for ${creds.name}`} width={480} footer={<><Button variant="outline" icon={copied === 'all' ? <Check size={15} /> : <Copy size={15} />} onClick={() => copy('all', all)}>{copied === 'all' ? 'Copied' : 'Copy all'}</Button><Button onClick={onClose}>Done</Button></>}>
      <div className="space-y-3">
        <p className="text-sm text-[#4d564f]">Give these to {creds.name}. They sign in on the same website as the team and see only their own account, without being able to change anything.</p>
        {row('Website', site, 'site')}
        {row('Login (email)', creds.loginEmail, 'login')}
        {row('Password', creds.password, 'pw')}
        <p className="rounded-lg bg-gold-50 px-3 py-2 text-xs text-gold-700">Write the password down now: it is not shown again. If it is lost, make a new one with "New password" on the investor's page.</p>
      </div>
    </Modal>
  )
}
