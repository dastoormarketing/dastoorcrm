import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import { addDays, format } from 'date-fns'
import { asset } from './format'
import { calculatePlan } from './calc'
import { plotSnapshot } from './snapshot'
import type { PaymentPlan } from '../data/types'

const G: [number, number, number] = [30, 58, 36]
const GOLD: [number, number, number] = [184, 150, 62]
const cache: Record<string, string> = {}
async function dataUrl(path: string) {
  if (cache[path]) return cache[path]
  const blob = await (await fetch(asset(path))).blob()
  cache[path] = await new Promise<string>(r => { const fr = new FileReader(); fr.onload = () => r(fr.result as string); fr.readAsDataURL(blob) })
  return cache[path]
}
const rs = (n: number) => `PKR ${Math.round(n).toLocaleString('en-PK')}`

/** Builds the two-page branded payment plan, the same layout shown in the preview document. */
export async function buildPlanPdf(plan: PaymentPlan, ctx: { projectName: string; developer: string; agentName: string; floor?: string }) {
  const r = calculatePlan(plan)
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true })
  const W = 210
  const [logoLight, logo] = await Promise.all([dataUrl('brand/logo-light.png'), dataUrl('brand/logo.png')])
  // ---- page 1
  doc.setFillColor(...G); doc.rect(0, 0, W, 30, 'F')
  doc.addImage(logoLight, 'PNG', 14, 8, 47, 14, 'logo-light', 'FAST')
  doc.setTextColor(207, 220, 210); doc.setFontSize(8); doc.text('Plan reference', W - 14, 12, { align: 'right' })
  doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.text(plan.ref, W - 14, 18, { align: 'right' })
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(207, 220, 210)
  doc.text(`Issued ${format(new Date(plan.createdAt), 'd MMM yyyy')} · valid until ${format(addDays(new Date(plan.createdAt), 7), 'd MMM yyyy')}`, W - 14, 23.5, { align: 'right' })
  doc.setFillColor(...GOLD); doc.rect(0, 30, W, 1.6, 'F')
  doc.setTextColor(...GOLD); doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.text(['PAYMENT PLAN', ctx.projectName.toUpperCase()].filter(Boolean).join(' · '), 14, 42, { charSpace: 0.6 })
  doc.setTextColor(...G); doc.setFontSize(20); doc.text(doc.splitTextToSize(plan.unitLabel, W - 28)[0], 14, 51)
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(100, 100, 100)
  // what the property is: type, floor and size, leaving out whatever was not entered
  const about = [plan.category, ctx.floor ? `${ctx.floor} floor` : '', plan.area > 0 ? `${plan.area.toLocaleString('en-PK')} sq ft` : ''].filter(Boolean).join(' · ')
  doc.text(`${about ? `${about}   |   ` : ''}Prepared for ${plan.clientName || 'Client'} by ${ctx.agentName}`, 14, 57.5)
  let y = 63
  // the map picture is a nicety: if it cannot be loaded (e.g. the plan was removed), the PDF is still made
  const snap = plan.mapX != null ? await plotSnapshot(plan.mapX, plan.mapY!, plan.unitLabel.split(' · ')[0], 1100, 560, plan.mapId).catch(() => '') : ''
  if (snap) {
    doc.addImage(snap, 'JPEG', 14, y, W - 28, (W - 28) * 560 / 1100); y += (W - 28) * 560 / 1100 + 3
    doc.setFontSize(7.5); doc.setTextColor(130, 130, 130); doc.text(plan.mapId ? `Location taken from the ${ctx.projectName} plan. Your unit is circled in gold.` : `Location taken from the ${ctx.projectName} master plan. Your plot is circled in gold.`, 14, y + 1.5); y += 7
  } else {
    doc.setFillColor(248, 245, 238); doc.roundedRect(14, y, W - 28, 26, 2, 2, 'F')
    doc.setFontSize(9); doc.setTextColor(...G); doc.setFont('helvetica', 'bold'); doc.text([ctx.projectName, ctx.developer].filter(Boolean).join(' · ') || plan.unitLabel, 20, y + 10)
    doc.setFont('helvetica', 'normal'); doc.setTextColor(90, 90, 90); doc.text(doc.splitTextToSize([plan.unitLabel, ctx.floor ? `${ctx.floor} floor` : '', plan.area > 0 ? `${plan.area.toLocaleString('en-PK')} sq ft` : '', plan.category].filter(Boolean).join(' · '), W - 40)[0], 20, y + 17); y += 33
  }
  const rows: (string | { content: string; styles?: any })[][] = [
    ...(plan.lumpSum
      ? [['Total price', rs(r.gross)], ...(plan.discount ? [['Discount', `− ${rs(plan.discount)}`]] : [])]
      : [['Rate per sq ft', rs(plan.rate)], ...(plan.discount ? [['Discount per sq ft', `− ${rs(plan.discount)}`]] : [])]),
    [{ content: 'Net price', styles: { fontStyle: 'bold' } }, { content: rs(r.net), styles: { fontStyle: 'bold' } }],
    [`Down payment (${plan.downPct}%)`, rs(r.down)],
    ...r.milestones.map(m => [`${m.label} (${m.pct}%)`, rs(m.amount)]),
    ...r.adjustments.map(a => [a.label, rs(a.amount)]),
    [`Balance in ${plan.months} ${plan.frequency === 1 ? 'monthly' : plan.frequency === 3 ? 'quarterly' : 'half-yearly'} instalments`, rs(r.balance)],
    [{ content: `${plan.frequency === 1 ? 'Monthly' : plan.frequency === 3 ? 'Quarterly' : 'Half-yearly'} instalment`, styles: { fontStyle: 'bold' } }, { content: rs(r.instalment), styles: { fontStyle: 'bold' } }],
    ...r.extras.map(e => [`${e.label} (payable separately)`, rs(e.amount)]),
  ]
  autoTable(doc, { startY: y, body: rows as any, theme: 'plain', styles: { fontSize: 9.5, cellPadding: { top: 2.2, bottom: 2.2, left: 3, right: 3 }, textColor: [40, 40, 40] }, columnStyles: { 1: { halign: 'right' } },
    didParseCell: d => { const t = String((d.row.raw as any)[0]?.content ?? (d.row.raw as any)[0]); if (/^Net price|instalment$/i.test(t)) d.cell.styles.fillColor = [246, 242, 230] },
    didDrawCell: d => { doc.setDrawColor(235, 235, 235); doc.line(d.cell.x, d.cell.y + d.cell.height, d.cell.x + d.cell.width, d.cell.y + d.cell.height) }, margin: { left: 14, right: 14 } })
  y = (doc as any).lastAutoTable.finalY + 7
  // payment split bar
  const parts = [{ v: r.down, c: GOLD }, { v: r.balance, c: [127, 178, 140] as [number, number, number] }, ...r.milestones.map(m => ({ v: m.amount, c: G })), ...r.adjustments.map(a => ({ v: a.amount, c: [160, 160, 160] as [number, number, number] }))]
  let x = 14; const bw = W - 28
  for (const p of parts) { const w = r.net ? bw * p.v / r.net : 0; doc.setFillColor(...p.c); doc.rect(x, y, w, 3.5, 'F'); x += w }
  doc.setFontSize(7.5); doc.setTextColor(120, 120, 120)
  doc.text(`${plan.downPct}% down · ${r.net ? Math.round(r.balance / r.net * 100) : 0}% instalments${r.milestones.map(m => ` · ${m.pct}% ${m.label.toLowerCase()}`).join('')}`, 14, y + 8)
  footer(doc, 1)
  // ---- page 2: schedule
  doc.addPage()
  doc.addImage(logo, 'PNG', 14, 10, 40, 12, 'logo', 'FAST')
  doc.setFontSize(8.5); doc.setTextColor(130, 130, 130); doc.text(`${plan.ref} · ${plan.unitLabel}`, W - 14, 18, { align: 'right' })
  doc.setFillColor(...GOLD); doc.rect(14, 25, W - 28, 1.2, 'F')
  doc.setTextColor(...G); doc.setFont('helvetica', 'bold'); doc.setFontSize(14); doc.text(`${plan.months}-instalment schedule`, 14, 35)
  const sched = r.schedule.map(s => [String(s.no).padStart(2, '0'), format(new Date(s.due), 'd MMM yyyy'), s.amount.toLocaleString('en-PK')])
  const half = Math.ceil(sched.length / 2)
  const tableOpts = (body: string[][], left: number) => ({ startY: 40, head: [['No.', 'Due date', 'PKR']], body, theme: 'plain' as const, margin: { left, right: left === 14 ? W / 2 + 2 : 14 }, tableWidth: W / 2 - 18,
    styles: { fontSize: 8.2, cellPadding: 1.35, textColor: [45, 45, 45] as [number, number, number] }, headStyles: { textColor: [140, 140, 140] as [number, number, number], fontStyle: 'normal' as const }, columnStyles: { 2: { halign: 'right' as const } },
    didDrawCell: (d: any) => { doc.setDrawColor(238, 238, 238); doc.line(d.cell.x, d.cell.y + d.cell.height, d.cell.x + d.cell.width, d.cell.y + d.cell.height) } })
  autoTable(doc, tableOpts(sched.slice(0, half), 14)); const y1 = (doc as any).lastAutoTable.finalY
  if (sched.length > half) autoTable(doc, tableOpts(sched.slice(half), W / 2 + 4))
  y = Math.max(y1, (doc as any).lastAutoTable.finalY) + 4
  doc.setFillColor(246, 242, 230); doc.rect(14, y, W - 28, 8, 'F'); doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(...G)
  doc.text('Total of instalments', 17, y + 5.4); doc.text(rs(r.balance), W - 17, y + 5.4, { align: 'right' }); y += 15
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(80, 80, 80)
  const terms = `Terms. Instalments are rounded to the rupee and the final instalment is adjusted so the total matches exactly. Charges marked "payable separately" are not part of the price. ${plan.unitKey && ctx.projectName ? `Rates follow the ${ctx.projectName} price list in force on the issue date. ` : ''}This plan is valid for 7 days.`
  doc.text(doc.splitTextToSize(terms, W - 28), 14, y); y += 16
  doc.text(doc.splitTextToSize(ctx.developer ? `Payment account. Payments are made to the developer's account for ${ctx.projectName} (${ctx.developer}). Ask your Dastoor advisor for the account title and IBAN.` : 'Payment account. Ask your Dastoor advisor for the account title and IBAN before making any payment.', W - 28), 14, y); y += 26
  doc.setDrawColor(150, 150, 150); doc.line(14, y, 74, y); doc.line(90, y, 150, y)
  doc.setFontSize(8); doc.setTextColor(130, 130, 130); doc.text('Client signature', 14, y + 4.5); doc.text(`For Dastoor · ${ctx.agentName}`, 90, y + 4.5)
  footer(doc, 2)
  return doc
}

function footer(doc: jsPDF, page: number) {
  doc.setDrawColor(230, 230, 230); doc.line(14, 284, 196, 284)
  doc.setFontSize(7.5); doc.setTextColor(150, 150, 150)
  doc.text('Dastoor Marketing & Builders', 14, 289); doc.text(`Page ${page} of 2`, 196, 289, { align: 'right' })
}
