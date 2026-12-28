import { Card, cx } from './ui'
import { yearMonthTotals } from '../lib/metrics'
import { pkr, pkrShort } from '../lib/format'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/**
 * Spending per month for every year that has entries, newest year first.
 * Clicking a month or a year total calls onPick with "yyyy-MM" or "yyyy".
 */
export default function PeriodTotals({ rows, onPick, selected, title = 'Totals by year and month' }: {
  rows: { date: string; amount: number }[]; onPick?: (period: string) => void; selected?: string; title?: string
}) {
  const years = yearMonthTotals(rows)
  const grand = years.reduce((s, y) => s + y.total, 0)
  return (
    <Card title={title} action={years.length ? `${years.length} year${years.length === 1 ? '' : 's'} · ${pkr(grand)}` : undefined} pad={false}>
      {years.length ? <div className="overflow-x-auto">
        <table className="w-full text-[13px]">
          <thead><tr><th className="th pl-5">Year</th>{MONTHS.map(m => <th key={m} className="th text-right">{m}</th>)}<th className="th pr-5 text-right">Total</th></tr></thead>
          <tbody>{years.map(y => <tr key={y.year} className="hover:bg-[#FAF9F6]">
            <td className="td pl-5 font-bold text-brand-700">{y.year}</td>
            {y.months.map((v, i) => { const key = `${y.year}-${String(i + 1).padStart(2, '0')}`; return <td key={i} className="td num p-0 text-right">
              {v ? <button onClick={() => onPick?.(key)} title={`${MONTHS[i]} ${y.year}: ${pkr(v)}`} className={cx('w-full px-2 py-2.5 text-right hover:bg-gold-50 hover:text-gold-700', selected === key && 'bg-gold-50 font-bold text-gold-700')}>{pkrShort(v)}</button> : <span className="block px-2 py-2.5 text-[#ccc]">–</span>}
            </td> })}
            <td className="td num pr-5 text-right"><button onClick={() => onPick?.(String(y.year))} className={cx('font-extrabold text-brand-700 hover:underline', selected === String(y.year) && 'text-gold-700')}>{pkrShort(y.total)}</button></td>
          </tr>)}</tbody>
        </table>
      </div> : <p className="p-5 text-sm text-[#999]">Nothing recorded yet.</p>}
    </Card>
  )
}
