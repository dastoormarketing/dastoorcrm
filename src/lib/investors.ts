/**
 * Investor money. An investor gives money; Dastoor builds projects with it and records every expense on the
 * project. When a project is sold, the profit (sale price minus everything spent on it) is split 50 / 50:
 * half goes to the investor's account, half is Dastoor's income. A loss is Dastoor's alone: the investor's
 * money is never reduced by a project that sold for less than it cost.
 */
import type { ExpenseProject, Investor, ProjectExpense } from '../data/types'

/** The investor's share of the profit of a project built with their money. */
export const INVESTOR_SHARE = 0.5

const sum = (rows: { amount: number }[]) => rows.reduce((t, r) => t + (+r.amount || 0), 0)

export type ProjectMoney = { cost: number; sold: boolean; price: number; profit: number; investorShare: number; companyShare: number }

/** The investor's part of a profit. Of a loss it is nothing: Dastoor carries losses alone. */
export const investorCut = (profit: number) => profit > 0 ? Math.round(profit * INVESTOR_SHARE) : 0

/** What a project cost and, once sold, what it made and how that is shared. */
export function projectMoney(p: ExpenseProject, expenses: ProjectExpense[]): ProjectMoney {
  const cost = sum(expenses.filter(e => e.projectId === p.id))
  const sold = !!p.sale
  const price = p.sale?.price || 0
  const profit = sold ? price - cost : 0
  const investorShare = p.investorId ? investorCut(profit) : 0
  return { cost, sold, price, profit, investorShare, companyShare: profit - investorShare }
}

export type InvestorAccount = {
  invested: number        // everything the investor gave
  paidOut: number         // everything paid back to them
  inProjects: number      // spent so far on their projects that are not sold yet
  projectProfit: number   // their share of the profit of projects recorded as sold
  addedProfit: number     // profit the owner added by hand (plot deals and the like)
  profit: number          // both together
  balance: number         // what Dastoor holds for them: invested + profit − paid out
  free: number            // the part of the balance that is not tied up in running projects
  projects: { project: ExpenseProject; money: ProjectMoney }[]
}

export function investorAccount(inv: Investor, projects: ExpenseProject[], expenses: ProjectExpense[]): InvestorAccount {
  const mine = projects.filter(p => p.investorId === inv.id).map(project => ({ project, money: projectMoney(project, expenses) }))
  const invested = sum(inv.contributions || []), paidOut = sum(inv.payouts || [])
  const inProjects = mine.filter(x => !x.money.sold).reduce((t, x) => t + x.money.cost, 0)
  const projectProfit = mine.reduce((t, x) => t + x.money.investorShare, 0), addedProfit = sum(inv.profits || [])
  const profit = projectProfit + addedProfit
  const balance = invested + profit - paidOut
  return { invested, paidOut, inProjects, projectProfit, addedProfit, profit, balance, free: balance - inProjects, projects: mine }
}

/** A password that is easy to read out and type: no look-alike characters. */
export function makePassword(length = 10) {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789'
  const r = new Uint32Array(length); crypto.getRandomValues(r)
  return Array.from(r, n => chars[n % chars.length]).join('')
}
