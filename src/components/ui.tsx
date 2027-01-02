import { useEffect, type ReactNode, type ButtonHTMLAttributes, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { createPortal } from 'react-dom'
import clsx from 'clsx'
import { AlertTriangle, CheckCircle2, Globe, MessageCircle, UserPlus, X, Building2, Inbox } from 'lucide-react'
import { useStore } from '../store/useStore'
import type { LeadSource, Stage, UnitStatus, User } from '../data/types'
import { SOURCE_LABEL, STAGE_LABEL, UNIT_STATUS_LABEL } from '../data/types'
import { initials } from '../lib/format'

export const cx = clsx

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'gold' | 'outline' | 'ghost' | 'danger' | 'soft'; size?: 'sm' | 'md' | 'lg'; icon?: ReactNode }
export function Button({ variant = 'primary', size = 'md', icon, className, children, ...p }: BtnProps) {
  return (
    <button {...p} className={cx('inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-gold-500/25',
      size === 'sm' && 'px-2.5 py-1.5 text-xs', size === 'md' && 'px-3.5 py-2 text-sm', size === 'lg' && 'px-5 py-3 text-[15px]',
      variant === 'primary' && 'bg-brand-700 text-white shadow-sm hover:bg-brand-600 active:bg-brand-800',
      variant === 'gold' && 'bg-gold-500 text-white shadow-sm hover:bg-gold-600',
      variant === 'outline' && 'border border-[#D6DBD3] bg-white text-brand-700 hover:bg-brand-50',
      variant === 'ghost' && 'text-brand-700 hover:bg-brand-50',
      variant === 'soft' && 'bg-[#F2EFE6] text-brand-700 hover:bg-[#EAE5D7]',
      variant === 'danger' && 'bg-[#B23B2E] text-white hover:bg-[#9A2F23]', className)}>
      {icon}{children}
    </button>
  )
}

export function Badge({ tone = 'gray', children, className }: { tone?: 'green' | 'gray' | 'amber' | 'red' | 'blue' | 'gold' | 'purple' | 'dark'; children: ReactNode; className?: string }) {
  return <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold', {
    green: 'bg-[#E3F1E6] text-[#1F6B37]', gray: 'bg-[#F0EEE8] text-[#6f746d]', amber: 'bg-[#FCEFD9] text-[#9A5B05]', red: 'bg-[#F9E1DE] text-[#A2271B]',
    blue: 'bg-[#E1ECF7] text-[#1F5590]', gold: 'bg-gold-100 text-gold-700', purple: 'bg-[#EEE6F7] text-[#6A3FA0]', dark: 'bg-brand-700 text-white',
  }[tone], className)}>{children}</span>
}

export function FacebookIcon({ size = 12 }: { size?: number }) { return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor"><path d="M14 8V6.5c0-.8.5-1 1-1h2V2h-3c-3 0-4 2-4 4.3V8H7.5v3.5H10V22h4V11.5h2.9l.4-3.5H14z" /></svg> }
export function InstagramIcon({ size = 12 }: { size?: number }) { return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" fill="currentColor" /></svg> }

export function SourceChip({ source, ownSource }: { source: LeadSource; ownSource?: string }) {
  const map = {
    facebook: ['bg-[#E4ECFA] text-[#2851A3]', <FacebookIcon />], instagram: ['bg-[#FBE4EF] text-[#B0266A]', <InstagramIcon />], whatsapp: ['bg-[#DFF5E6] text-[#1B7A3E]', <MessageCircle size={12} />],
    website: ['bg-[#ECECEC] text-[#555]', <Globe size={12} />], portal: ['bg-[#E6EEF2] text-[#3D5B6B]', <Building2 size={12} />], own: ['bg-gold-100 text-gold-700', <UserPlus size={12} />],
  } as const
  const [c, i] = map[source]
  return <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold', c)}>{i}{source === 'own' ? (ownSource ? `Own · ${ownSource}` : 'Own lead') : SOURCE_LABEL[source]}</span>
}
export function StageBadge({ stage }: { stage: Stage }) {
  const t = ({ new: 'blue', contacted: 'gray', interested: 'green', visit: 'amber', negotiation: 'gold', booked: 'dark', lost: 'red' } as const)[stage]
  return <Badge tone={t}>{STAGE_LABEL[stage]}</Badge>
}
export function StatusBadge({ status }: { status: UnitStatus }) {
  const t = ({ available: 'green', hold: 'amber', booked: 'blue', sold: 'gray' } as const)[status]
  return <Badge tone={t}>{UNIT_STATUS_LABEL[status]}</Badge>
}

export function Avatar({ user, name, size = 28, color }: { user?: User | null; name?: string; size?: number; color?: string }) {
  const n = user?.name || name || '?'
  return <span className="inline-flex flex-none items-center justify-center rounded-full font-bold text-white" style={{ width: size, height: size, fontSize: Math.max(9, size * 0.36), background: color || user?.color || '#3F6B4A' }}>{initials(n.replace(/^Engr\.\s*/, ''))}</span>
}

export function Card({ title, action, children, className, pad = true }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={cx('card', pad && 'p-5', className)}>
      {(title || action) && <div className={cx('mb-4 flex items-center justify-between gap-3', !pad && 'px-5 pt-5')}><h3 className="text-[15px] font-bold text-brand-700">{title}</h3>{action && <div className="text-xs text-[#8b8f88]">{action}</div>}</div>}
      {children}
    </section>
  )
}

export function Stat({ label, value, sub, tone = 'neutral', icon, onClick }: { label: string; value: ReactNode; sub?: ReactNode; tone?: 'up' | 'down' | 'neutral'; icon?: ReactNode; onClick?: () => void }) {
  return (
    <div onClick={onClick} className={cx('card relative p-4', onClick && 'cursor-pointer transition hover:-translate-y-0.5 hover:shadow-pop')}>
      <div className="flex items-start justify-between gap-2"><p className="text-xs font-medium text-[#7b827c]">{label}</p>{icon && <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-50 text-brand-600">{icon}</span>}</div>
      <p className="num mt-1 text-2xl font-extrabold tracking-tight text-brand-700">{value}</p>
      {sub && <p className={cx('mt-0.5 text-xs font-medium', tone === 'up' && 'text-[#1F8A4C]', tone === 'down' && 'text-[#B23B2E]', tone === 'neutral' && 'text-[#8b8f88]')}>{sub}</p>}
    </div>
  )
}

export function PageHeader({ title, sub, actions }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="text-2xl font-extrabold text-brand-700">{title}</h1>{sub && <p className="mt-1 text-sm text-[#6d746e]">{sub}</p>}</div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function Field({ label, children, hint, className }: { label: string; children: ReactNode; hint?: ReactNode; className?: string }) {
  return <label className={cx('block', className)}><span className="label">{label}</span>{children}{hint && <span className="mt-1 block text-[11px] text-[#8b8f88]">{hint}</span>}</label>
}
export const Input = (p: InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={cx('input', p.className)} />
export const Textarea = (p: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea {...p} className={cx('input min-h-[80px]', p.className)} />
export const Select = ({ children, ...p }: SelectHTMLAttributes<HTMLSelectElement>) => <select {...p} className={cx('input cursor-pointer pr-8', p.className)}>{children}</select>

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={e => { e.stopPropagation(); onChange(!on) }} className={cx('relative inline-flex h-5 w-9 flex-none rounded-full transition', on ? 'bg-brand-500' : 'bg-[#D9D5CA]')}>
      <span className={cx('absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all', on ? 'left-[18px]' : 'left-0.5')} />
    </button>
  )
}

export function Tabs<T extends string>({ value, onChange, tabs }: { value: T; onChange: (v: T) => void; tabs: { id: T; label: ReactNode; count?: number }[] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {tabs.map(t => (
        <button key={t.id} onClick={() => onChange(t.id)} className={cx('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold transition', value === t.id ? 'border-brand-700 bg-brand-700 text-white' : 'border-[#E2DED4] bg-white text-[#555] hover:border-brand-300')}>
          {t.label}{t.count !== undefined && <span className={cx('rounded-full px-1.5 text-[10px]', value === t.id ? 'bg-white/20' : 'bg-[#F0EEE8]')}>{t.count}</span>}
        </button>
      ))}
    </div>
  )
}

export function Modal({ open, onClose, title, children, footer, width = 520 }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; width?: number }) {
  useEffect(() => { if (!open) return; const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [open, onClose])
  if (!open) return null
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#122016]/50 p-4 backdrop-blur-[2px]" onMouseDown={onClose}>
      <div className="animate-pop flex max-h-[92dvh] w-full flex-col rounded-2xl bg-white shadow-pop" style={{ maxWidth: width }} onMouseDown={e => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="flex items-center justify-between border-b border-line px-6 py-4"><h2 className="text-lg font-extrabold text-brand-700">{title}</h2><button onClick={onClose} className="rounded-lg p-1.5 text-[#8b8f88] hover:bg-[#F2EFE6]" aria-label="Close"><X size={18} /></button></div>
        <div className="scroll-thin overflow-y-auto px-6 py-5">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-line bg-[#FAF9F6] px-6 py-3.5 rounded-b-2xl">{footer}</div>}
      </div>
    </div>, document.body)
}

export function Drawer({ open, onClose, title, children, width = 440 }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; width?: number }) {
  useEffect(() => { if (!open) return; const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [open, onClose])
  if (!open) return null
  return createPortal(
    <div className="fixed inset-0 z-40 bg-[#122016]/30" onMouseDown={onClose}>
      <aside className="absolute right-0 top-0 flex h-full w-full flex-col bg-white shadow-pop" style={{ maxWidth: width, animation: 'pop .2s ease-out' }} onMouseDown={e => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-line px-5 py-4"><div className="min-w-0 text-lg font-extrabold text-brand-700">{title}</div><button onClick={onClose} className="rounded-lg p-1.5 text-[#8b8f88] hover:bg-[#F2EFE6]" aria-label="Close"><X size={18} /></button></div>
        <div className="scroll-thin flex-1 overflow-y-auto">{children}</div>
      </aside>
    </div>, document.body)
}

export function Empty({ icon, title, sub, action }: { icon?: ReactNode; title: string; sub?: string; action?: ReactNode }) {
  return <div className="flex flex-col items-center justify-center px-6 py-14 text-center"><div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-500">{icon || <Inbox size={22} />}</div><p className="font-bold text-brand-700">{title}</p>{sub && <p className="mt-1 max-w-sm text-sm text-[#7b827c]">{sub}</p>}{action && <div className="mt-4">{action}</div>}</div>
}

export function Toasts() {
  const toasts = useStore(s => s.toasts); const dismiss = useStore(s => s.dismissToast)
  return createPortal(
    <div className="pointer-events-none fixed bottom-5 right-5 z-[60] flex flex-col items-end gap-2">
      {toasts.map(t => (
        <div key={t.id} onClick={() => dismiss(t.id)} className="animate-pop pointer-events-auto flex max-w-sm cursor-pointer items-center gap-2.5 rounded-xl bg-brand-800 px-4 py-3 text-sm font-medium text-white shadow-pop">
          {t.tone === 'ok' ? <CheckCircle2 size={17} className="text-[#7fe0a0]" /> : <AlertTriangle size={17} className={t.tone === 'warn' ? 'text-gold-300' : 'text-[#ff9b8f]'} />}{t.text}
        </div>
      ))}
    </div>, document.body)
}

export function Loading({ text = 'Loading the dashboard…' }: { text?: string }) {
  return <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-paper text-sm text-[#7b827c]"><span className="h-8 w-8 animate-spin rounded-full border-[3px] border-brand-100 border-t-brand-600" />{text}</div>
}

export function Bar({ value, max, color = '#3F6B4A', h = 8 }: { value: number; max: number; color?: string; h?: number }) {
  return <div className="w-full overflow-hidden rounded-full bg-[#EFECE4]" style={{ height: h }}><div className="h-full rounded-full transition-all" style={{ width: `${max ? Math.min(100, (value / max) * 100) : 0}%`, background: color }} /></div>
}

export function Confirm({ open, onClose, onConfirm, title, body, confirmLabel = 'Confirm', danger }: { open: boolean; onClose: () => void; onConfirm: () => void; title: string; body: ReactNode; confirmLabel?: string; danger?: boolean }) {
  return <Modal open={open} onClose={onClose} title={title} width={440} footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button variant={danger ? 'danger' : 'primary'} onClick={() => { onConfirm(); onClose() }}>{confirmLabel}</Button></>}><div className="text-sm text-[#4d564f]">{body}</div></Modal>
}
