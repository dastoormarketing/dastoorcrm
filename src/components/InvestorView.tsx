import { useState } from 'react'
import { ChevronDown, HandCoins, HardHat, PiggyBank, Trash2, TrendingUp, Wallet } from 'lucide-react'
import { Badge, Bar, Card, Stat, cx } from './ui'
import { INVESTOR_SHARE, investorAccount } from '../lib/investors'
import { byCategory } from '../lib/metrics'
import { fmtDate, pkr, pkrShort } from '../lib/format'
import type { ExpenseProject, Investor, InvestorMoneyKind, MoneyEntry, ProjectExpense } from '../data/types'

const pct = Math.round(INVESTOR_SHARE * 100)

/**
 * An investor's account, read-only: what they gave, what their projects cost so far, what was sold and their
 * share of the profit. The same view is shown to the investor (their own page) and to the owner.
 */
export default function InvestorView({ investor, projects, expenses, forInvestor, onRemoveMoney }: {
  investor: Investor; projects: ExpenseProject[]; expenses: ProjectExpense[]; forInvestor?: boolean
  /** owner only: lets a wrong entry be deleted */
  onRemoveMoney?: (kind: InvestorMoneyKind, entry: MoneyEntry) => void
}) {
  const a = investorAccount(investor, projects, expenses)
  const [open, setOpen] = useState('')
  const your = forInvestor ? 'Your' : 'Their'
  const sold = a.projects.filter(x => x.money.sold), running = a.projects.filter(x => !x.money.sold)
  const entries = (list: MoneyEntry[]) => [...(list || [])].sort((x, y) => +new Date(y.date) - +new Date(x.date))
  // every profit on the account: what the owner added by hand, and the share of each project recorded as sold
  const profitRows = [
    ...(investor.profits || []).map(m => ({ ...m, auto: false })),
    ...sold.filter(x => x.money.investorShare > 0).map(x => ({ id: x.project.id, date: x.project.sale!.date, amount: x.money.investorShare, note: `${pct}% of the profit of ${x.project.name}`, auto: true })),
  ].sort((x, y) => +new Date(y.date) - +new Date(x.date))
  const lists: [string, MoneyEntry[], string, InvestorMoneyKind][] = [[forInvestor ? 'Money you gave' : 'Money given', investor.contributions, 'No money recorded yet.', 'contributions'], [forInvestor ? 'Paid back to you' : 'Paid back', investor.payouts, 'Nothing has been paid back yet.', 'payouts']]
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label={forInvestor ? 'Money you gave' : 'Money given'} value={pkrShort(a.invested)} sub={`${(investor.contributions || []).length} payment${(investor.contributions || []).length === 1 ? '' : 's'} · ${pkr(a.invested)}`} icon={<HandCoins size={16} />} />
        <Stat label={`${your} profit so far`} value={pkrShort(a.profit)} sub={profitRows.length ? `${profitRows.length} profit entr${profitRows.length === 1 ? 'y' : 'ies'} · ${pkr(a.profit)}` : 'No profit added yet'} tone={a.profit > 0 ? 'up' : a.profit < 0 ? 'down' : 'neutral'} icon={<TrendingUp size={16} />} />
        <Stat label={forInvestor ? 'Paid back to you' : 'Paid back'} value={pkrShort(a.paidOut)} sub={`${(investor.payouts || []).length} payment${(investor.payouts || []).length === 1 ? '' : 's'}`} icon={<Wallet size={16} />} />
        <Stat label="Investment left" value={pkrShort(a.balance)} sub={`${pkrShort(a.inProjects)} in running projects · ${pkrShort(a.free)} not in use`} tone={a.balance < 0 ? 'down' : 'neutral'} icon={<PiggyBank size={16} />} />
      </div>
      <p className="rounded-lg bg-cream px-4 py-3 text-xs text-[#6d6550]">Investment left = money given + profit − money paid back. Profit is added to the account by Dastoor after a deal, and is always shown as profit. When a project is recorded as sold, the profit (sale price − everything spent on it) is split {pct}% to {forInvestor ? 'you' : 'the investor'} and {100 - pct}% to Dastoor. If a project sells for less than it cost, Dastoor carries the whole loss: {forInvestor ? 'your' : 'the investor\'s'} money is not reduced.</p>

      <Card title={`Projects built with ${forInvestor ? 'your' : 'this'} money`} action={`${running.length} running · ${sold.length} sold`} pad={false}>
        {!a.projects.length && <p className="px-5 pb-6 text-sm text-[#8b8f88]">No project is linked to this account yet.</p>}
        <div className="divide-y divide-line">
          {a.projects.map(({ project: p, money: m }) => {
            const rows = expenses.filter(e => e.projectId === p.id).sort((x, y) => +new Date(y.date) - +new Date(x.date))
            const cats = byCategory(rows)
            const isOpen = open === p.id
            return (
              <div key={p.id}>
                <button onClick={() => setOpen(isOpen ? '' : p.id)} className="flex w-full flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4 text-left hover:bg-[#FAF9F6]">
                  <span className="flex h-9 w-9 flex-none items-center justify-center rounded-lg text-white" style={{ background: p.color || '#1E3A24' }}><HardHat size={17} /></span>
                  <span className="min-w-[160px] flex-1"><b className="text-brand-700">{p.name}</b><span className="block text-xs text-[#888]">{p.location}{p.location ? ' · ' : ''}started {fmtDate(p.startDate)}</span></span>
                  {m.sold ? <Badge tone="dark">Sold</Badge> : <Badge tone={p.status === 'active' ? 'green' : p.status === 'completed' ? 'blue' : 'amber'}>{p.status === 'active' ? 'Under construction' : p.status === 'completed' ? 'Completed · not sold yet' : 'On hold'}</Badge>}
                  <span className="text-right text-xs text-[#888]">{m.sold ? 'Total spent' : 'Spent so far'}<b className="num block text-sm text-brand-700">{pkr(m.cost)}</b></span>
                  {m.sold && <span className="text-right text-xs text-[#888]">{your} share<b className={cx('num block text-sm', m.investorShare < 0 ? 'text-[#B23B2E]' : 'text-[#1F8A4C]')}>{pkr(m.investorShare)}</b></span>}
                  <ChevronDown size={16} className={cx('text-[#999] transition', isOpen && 'rotate-180')} />
                </button>
                {isOpen && (
                  <div className="border-t border-line bg-[#FCFBF8] px-5 py-4">
                    {m.sold && (
                      <div className="mb-4 grid gap-2 rounded-lg border border-line bg-white p-4 text-sm sm:grid-cols-2 lg:grid-cols-5">
                        {[['Sold for', pkr(m.price), p.sale?.date ? `on ${fmtDate(p.sale.date)}` : ''], ['Total spent', pkr(m.cost), `${rows.length} entries`], [m.profit < 0 ? 'Loss' : 'Profit', pkr(m.profit), 'sale − spending'], [`${your} ${pct}%`, pkr(m.investorShare), `added to ${forInvestor ? 'your' : 'their'} account`], [`Dastoor ${100 - pct}%`, pkr(m.companyShare), 'company income']].map(([l, v, s]) => <div key={l}><p className="text-[11px] text-[#888]">{l}</p><p className="num font-extrabold text-brand-700">{v}</p><p className="text-[11px] text-[#999]">{s}</p></div>)}
                      </div>
                    )}
                    {rows.length ? (
                      <div className="grid gap-5 lg:grid-cols-[1fr_1.4fr]">
                        <div><p className="label">Where the money went</p><div className="space-y-2">{cats.map(c => <div key={c.category} className="text-sm"><div className="mb-1 flex justify-between"><span>{c.category}</span><span className="num"><b>{pkrShort(c.total)}</b> <span className="text-xs text-[#999]">{(c.total / m.cost * 100).toFixed(0)}%</span></span></div><Bar value={c.total} max={cats[0].total} color={p.color || '#3F6B4A'} h={6} /></div>)}</div></div>
                        <div><p className="label">Latest spending</p>
                          <div className="scroll-thin max-h-72 overflow-auto rounded-lg border border-line bg-white"><table className="w-full text-[13px]"><tbody>{rows.slice(0, 150).map(e => <tr key={e.id} className="border-b border-[#F2EFE8] last:border-0"><td className="whitespace-nowrap px-3 py-1.5 text-[#888]">{fmtDate(e.date)}</td><td className="px-3 py-1.5">{e.description || e.category}<span className="block text-[11px] text-[#999]">{e.category}</span></td><td className="num whitespace-nowrap px-3 py-1.5 text-right font-semibold">{pkr(e.amount)}</td></tr>)}</tbody></table></div>
                          {rows.length > 150 && <p className="mt-1 text-[11px] text-[#999]">Showing the latest 150 of {rows.length} entries.</p>}
                        </div>
                      </div>
                    ) : <p className="text-sm text-[#8b8f88]">Nothing has been spent on this project yet.</p>}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2 2xl:grid-cols-3">
        {lists.map(([title, list, none, kind]) => (
          <Card key={title} title={title} action={pkr((list || []).reduce((t, m) => t + m.amount, 0))} pad={false}>
            {(list || []).length ? <div className="overflow-x-auto"><table className="w-full text-sm"><tbody>{entries(list).map(m => <tr key={m.id} className="border-t border-line"><td className="td pl-5 text-[#666]">{fmtDate(m.date)}</td><td className="td whitespace-normal">{m.note || ''}</td><td className={cx('td num text-right font-semibold', !onRemoveMoney && 'pr-5')}>{pkr(m.amount)}</td>{onRemoveMoney && <td className="td w-10 pr-4 text-right"><button onClick={() => onRemoveMoney(kind, m)} className="rounded p-1.5 text-[#999] hover:bg-[#FDF3F1] hover:text-[#B23B2E]" aria-label="Delete entry"><Trash2 size={14} /></button></td>}</tr>)}</tbody></table></div> : <p className="px-5 pb-5 text-sm text-[#8b8f88]">{none}</p>}
          </Card>
        ))}
        <Card title={forInvestor ? 'Your profit' : 'Profit'} action={pkr(a.profit)} pad={false} className="lg:col-span-2 2xl:col-span-1">
          {profitRows.length ? <div className="overflow-x-auto"><table className="w-full text-sm"><tbody>{profitRows.map(m => <tr key={m.id} className="border-t border-line"><td className="td pl-5 text-[#666]">{fmtDate(m.date)}</td><td className="td whitespace-normal"><Badge tone="green" className="mr-2">Profit</Badge>{m.note || ''}{m.auto && <span className="block text-[11px] text-[#999]">From the sale of the project</span>}</td><td className={cx('td num text-right font-semibold text-[#1F8A4C]', !onRemoveMoney && 'pr-5')}>{pkr(m.amount)}</td>{onRemoveMoney && <td className="td w-10 pr-4 text-right">{!m.auto && <button onClick={() => onRemoveMoney('profits', m)} className="rounded p-1.5 text-[#999] hover:bg-[#FDF3F1] hover:text-[#B23B2E]" aria-label="Delete entry"><Trash2 size={14} /></button>}</td>}</tr>)}</tbody></table></div> : <p className="px-5 pb-5 text-sm text-[#8b8f88]">No profit has been added yet.</p>}
        </Card>
      </div>
    </div>
  )
}
