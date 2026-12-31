import { addMonths } from 'date-fns'

export type Milestone = { id: string; label: string; pct: number }
export type Adjustment = { id: string; label: string; amount: number }
export type Extra = { id: string; label: string; kind: 'pct' | 'fixed'; value: number }

export type PlanInput = {
  area: number
  rate: number
  discount: number // PKR per sq ft (a total in PKR when lumpSum is used)
  /** a total price typed directly instead of area × rate */
  lumpSum?: number
  downPct: number
  months: number // number of instalments
  frequency: 1 | 3 | 6 // months between instalments
  startDate: string
  milestones: Milestone[]
  adjustments: Adjustment[]
  extras: Extra[]
}

export type Instalment = { no: number; due: string; amount: number }

export type PlanResult = {
  gross: number
  discountTotal: number
  net: number
  down: number
  milestones: { label: string; pct: number; amount: number }[]
  adjustments: { label: string; amount: number }[]
  balance: number
  instalment: number
  lastInstalment: number
  schedule: Instalment[]
  extras: { label: string; amount: number }[]
  extrasTotal: number
  check: { ok: boolean; message: string }
  errors: string[]
}

/**
 * The same arithmetic Dastoor's existing plans use:
 * net = area × (rate − discount), or total price − discount when a total is typed; down payment and milestones are % of net;
 * the rest is split into equal instalments rounded down to the rupee, and the
 * last instalment absorbs the rounding so the total is exact.
 */
export function calculatePlan(p: PlanInput): PlanResult {
  const errors: string[] = []
  const area = +p.area || 0, rate = +p.rate || 0, disc = +p.discount || 0
  const byTotal = p.lumpSum != null
  const lump = Math.round(+(p.lumpSum || 0))
  if (byTotal) {
    if (lump <= 0) errors.push('Enter the total price.')
    else if (disc < 0 || disc >= lump) errors.push('Discount must be less than the price.')
  } else {
    if (area <= 0) errors.push('Enter the area.')
    if (rate <= 0) errors.push('Enter the rate.')
    if (disc < 0 || disc >= rate) errors.push('Discount must be less than the rate.')
  }
  const gross = byTotal ? Math.max(0, lump) : Math.round(area * rate)
  const discountTotal = Math.round(byTotal ? disc : area * disc)
  const net = gross - discountTotal
  const down = Math.round(net * (+p.downPct || 0) / 100)
  const ms = p.milestones.map(m => ({ label: m.label || 'Milestone', pct: +m.pct || 0, amount: Math.round(net * (+m.pct || 0) / 100) }))
  const adj = p.adjustments.map(a => ({ label: a.label || 'Adjustment', amount: Math.round(+a.amount || 0) }))
  const pctTotal = (+p.downPct || 0) + ms.reduce((s, m) => s + m.pct, 0)
  if (pctTotal > 100) errors.push('Down payment and milestones add up to more than 100%.')
  const balance = net - down - ms.reduce((s, m) => s + m.amount, 0) - adj.reduce((s, a) => s + a.amount, 0)
  if (balance < 0) errors.push('Payments add up to more than the net price.')
  const n = Math.max(0, Math.floor(+p.months || 0))
  if (balance > 0 && n === 0) errors.push('Choose the number of instalments.')
  const instalment = n > 0 ? Math.floor(balance / n) : 0
  const lastInstalment = n > 0 ? balance - instalment * (n - 1) : 0
  const start = p.startDate ? new Date(p.startDate) : new Date()
  const schedule: Instalment[] = []
  for (let i = 0; i < n; i++) {
    schedule.push({ no: i + 1, due: addMonths(start, i * (p.frequency || 1)).toISOString(), amount: i === n - 1 ? lastInstalment : instalment })
  }
  const extras = p.extras.map(e => ({ label: e.label || 'Charge', amount: e.kind === 'pct' ? Math.round(net * (+e.value || 0) / 100) : Math.round(+e.value || 0) }))
  const sumParts = down + ms.reduce((s, m) => s + m.amount, 0) + adj.reduce((s, a) => s + a.amount, 0) + schedule.reduce((s, i) => s + i.amount, 0)
  const ok = errors.length === 0 && sumParts === net
  return {
    gross, discountTotal, net, down, milestones: ms, adjustments: adj, balance, instalment, lastInstalment, schedule,
    extras, extrasTotal: extras.reduce((s, e) => s + e.amount, 0),
    check: { ok, message: ok ? `${n > 1 ? `${n - 1} × ${instalment.toLocaleString('en-PK')} + ` : ''}${lastInstalment.toLocaleString('en-PK')} = ${balance.toLocaleString('en-PK')}. All parts add back to the net price.` : (errors[0] || 'Totals do not add up.') },
    errors,
  }
}
