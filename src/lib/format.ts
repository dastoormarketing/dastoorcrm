import { saveFile } from './saveFile'
import { format, formatDistanceToNowStrict, isToday, isYesterday, isTomorrow } from 'date-fns'

export const asset = (p: string) => `${import.meta.env.BASE_URL}${p.replace(/^\//, '')}`

const nf = new Intl.NumberFormat('en-PK', { maximumFractionDigits: 0 })
export const n0 = (v: number) => nf.format(Math.round(v || 0))
export const pkr = (v: number) => `PKR ${n0(v)}`

/** Compact rupees the way people say them in Pakistan: Lac and Crore. */
export function pkrShort(v: number) {
  const a = Math.abs(v)
  if (a >= 1e7) return `${(v / 1e7).toFixed(a >= 1e8 ? 1 : 2).replace(/\.0+$/, '')} Cr`
  if (a >= 1e5) return `${(v / 1e5).toFixed(1).replace(/\.0$/, '')} Lac`
  return n0(v)
}

export const fmtDate = (d: string | number | Date) => format(new Date(d), 'd MMM yyyy')
export const fmtShort = (d: string | number | Date) => format(new Date(d), 'd MMM')
export const fmtTime = (d: string | number | Date) => format(new Date(d), 'h:mm a')
export const fmtDateTime = (d: string | number | Date) => format(new Date(d), 'd MMM, h:mm a')
export const ago = (d: string | number | Date) => formatDistanceToNowStrict(new Date(d), { addSuffix: true })
export function dayLabel(d: string | number | Date) {
  const x = new Date(d)
  if (isToday(x)) return `Today ${fmtTime(x)}`
  if (isYesterday(x)) return `Yesterday ${fmtTime(x)}`
  if (isTomorrow(x)) return `Tomorrow ${fmtTime(x)}`
  return fmtDateTime(x)
}
export const isoDay = (d: Date | number | string) => format(new Date(d), 'yyyy-MM-dd')

/** Pakistani mobile numbers in one shape (+92 3xx xxxxxxx) so duplicates are caught. */
export function normalizePhone(p: string) {
  let d = (p || '').replace(/\D/g, '')
  if (d.startsWith('0092')) d = d.slice(4)
  else if (d.startsWith('92')) d = d.slice(2)
  else if (d.startsWith('0')) d = d.slice(1)
  return d ? `+92${d}` : ''
}
export function prettyPhone(p: string) {
  const d = normalizePhone(p).replace('+92', '')
  return d.length === 10 ? `+92 ${d.slice(0, 3)} ${d.slice(3)}` : p
}
export const maskPhone = (p: string) => { const s = prettyPhone(p); return s.slice(0, 8) + ' •••' + s.slice(-3) }

export const uid = (p = 'id') => `${p}_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-3)}`
export const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(s => s[0]).join('').toUpperCase()

export function downloadCSV(name: string, rows: (string | number)[][]) {
  const csv = rows.map(r => r.map(c => { const s = String(c ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }).join(',')).join('\n')
  void saveFile(name, new Blob([csv], { type: 'text/csv' }))
}
