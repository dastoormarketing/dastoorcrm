import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import { format } from 'date-fns'
import { asset, prettyPhone } from './format'
import { saveFile } from './saveFile'
import { useStore } from '../store/useStore'
import type { Bill, BillItem } from '../data/types'

const G: [number, number, number] = [30, 58, 36]
const GOLD: [number, number, number] = [184, 150, 62]
const rs = (n: number) => `PKR ${Math.round(n).toLocaleString('en-PK')}`

let logoCache = ''
async function logoLight() {
  if (!logoCache) {
    const blob = await (await fetch(asset('brand/logo-light.png'))).blob()
    logoCache = await new Promise<string>(r => { const fr = new FileReader(); fr.onload = () => r(fr.result as string); fr.readAsDataURL(blob) })
  }
  return logoCache
}

/** The figures of a bill: each line is quantity × rate; the discount comes off the total; paid is what was received. */
export function billTotals(b: { items: BillItem[]; discount: number; paid: number }) {
  const lines = b.items.map(i => Math.round((+i.qty || 0) * (+i.rate || 0)))
  const subtotal = lines.reduce((t, v) => t + v, 0)
  const discount = Math.max(0, Math.round(+b.discount || 0))
  const total = subtotal - discount
  const paid = Math.max(0, Math.round(+b.paid || 0))
  return { lines, subtotal, discount, total, paid, balance: total - paid }
}

/** Rupees in words the way they are written in Pakistan (lakh and crore), e.g. "Two Lakh Thirty Thousand". */
export function rupeesInWords(n: number): string {
  n = Math.round(Math.abs(n))
  if (!n) return 'Zero'
  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen']
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety']
  const below1000 = (v: number): string => [v >= 100 ? `${ones[Math.floor(v / 100)]} Hundred` : '', v % 100 < 20 ? ones[v % 100] : `${tens[Math.floor((v % 100) / 10)]}${v % 10 ? ` ${ones[v % 10]}` : ''}`].filter(Boolean).join(' ')
  const crore = Math.floor(n / 1e7), lakh = Math.floor(n % 1e7 / 1e5), thousand = Math.floor(n % 1e5 / 1e3), rest = n % 1e3
  return [crore ? `${rupeesInWords(crore)} Crore` : '', lakh ? `${below1000(lakh)} Lakh` : '', thousand ? `${below1000(thousand)} Thousand` : '', rest ? below1000(rest) : ''].filter(Boolean).join(' ')
}

/** A branded one-page bill, invoice, receipt or quotation (longer item lists continue on further pages). */
export async function buildBillPdf(b: Bill, by: string) {
  const t = billTotals(b)
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true })
  const W = 210
  doc.setFillColor(...G); doc.rect(0, 0, W, 30, 'F')
  doc.addImage(await logoLight(), 'PNG', 14, 8, 47, 14, 'logo-light', 'FAST')
  doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(17); doc.text(b.kind.toUpperCase(), W - 14, 15, { align: 'right' })
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(207, 220, 210); doc.text(b.ref, W - 14, 21.5, { align: 'right' })
  doc.setFillColor(...GOLD); doc.rect(0, 30, W, 1.6, 'F')

  // who it is for (left) and the dates (right)
  let y = 43
  doc.setTextColor(...GOLD); doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.text(b.kind === 'Receipt' ? 'RECEIVED FROM' : b.kind === 'Quotation' ? 'PREPARED FOR' : 'BILL TO', 14, y, { charSpace: 0.6 })
  doc.setTextColor(...G); doc.setFontSize(14); doc.text(doc.splitTextToSize(b.clientName || 'Client', 110)[0], 14, y + 7)
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(90, 90, 90)
  let ly = y + 12.5
  if (b.clientPhone) { doc.text(prettyPhone(b.clientPhone), 14, ly); ly += 4.8 }
  if (b.clientAddress) { const lines = doc.splitTextToSize(b.clientAddress, 105).slice(0, 3); doc.text(lines, 14, ly); ly += lines.length * 4.8 }
  const meta: [string, string][] = [['Date', format(new Date(b.date), 'd MMM yyyy')], ...(b.dueDate ? [[b.kind === 'Quotation' ? 'Valid until' : 'Due date', format(new Date(b.dueDate), 'd MMM yyyy')] as [string, string]] : []), ['Number', b.ref]]
  let my = y + 1
  for (const [k, v] of meta) { doc.setFontSize(8); doc.setTextColor(140, 140, 140); doc.text(k, W - 60, my); doc.setFontSize(9.5); doc.setTextColor(40, 40, 40); doc.text(v, W - 14, my, { align: 'right' }); my += 6 }
  y = Math.max(ly, my) + 3
  if (b.subject) { doc.setFillColor(248, 245, 238); doc.roundedRect(14, y, W - 28, 9, 1.5, 1.5, 'F'); doc.setFontSize(9); doc.setTextColor(...G); doc.setFont('helvetica', 'bold'); doc.text(doc.splitTextToSize(`Regarding: ${b.subject}`, W - 36)[0], 18, y + 5.9); doc.setFont('helvetica', 'normal'); y += 13 }

  autoTable(doc, {
    startY: y, margin: { left: 14, right: 14 }, theme: 'plain',
    head: [['#', 'Description', 'Qty', 'Rate (PKR)', 'Amount (PKR)']],
    body: b.items.map((i, k) => [String(k + 1), i.description, (+i.qty || 0).toLocaleString('en-PK'), Math.round(+i.rate || 0).toLocaleString('en-PK'), t.lines[k].toLocaleString('en-PK')]),
    styles: { fontSize: 9.5, cellPadding: { top: 2.6, bottom: 2.6, left: 3, right: 3 }, textColor: [40, 40, 40], valign: 'top' },
    headStyles: { fillColor: G, textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 8.5 },
    columnStyles: { 0: { cellWidth: 10, textColor: [140, 140, 140] }, 2: { halign: 'right', cellWidth: 18 }, 3: { halign: 'right', cellWidth: 32 }, 4: { halign: 'right', cellWidth: 36 } },
    didParseCell: d => { if (d.section === 'head' && d.column.index >= 2) d.cell.styles.halign = 'right' },
    didDrawCell: d => { if (d.section === 'body') { doc.setDrawColor(235, 235, 235); doc.line(d.cell.x, d.cell.y + d.cell.height, d.cell.x + d.cell.width, d.cell.y + d.cell.height) } },
  })
  y = (doc as any).lastAutoTable.finalY + 5
  if (y > 225) { doc.addPage(); y = 20 }

  // totals, right-aligned under the amounts
  const rows: [string, string, boolean?][] = [['Subtotal', rs(t.subtotal)], ...(t.discount ? [['Discount', `− ${rs(t.discount)}`] as [string, string]] : []), ['Total', rs(t.total), true],
    ...(t.paid || b.kind === 'Receipt' ? [[b.kind === 'Receipt' ? 'Amount received' : 'Received', rs(t.paid), b.kind === 'Receipt' && !t.balance] as [string, string, boolean],
      // a receipt for the full amount has nothing left to show
      ...(b.kind === 'Receipt' && !t.balance ? [] : [[t.balance < 0 ? 'Overpaid' : 'Balance due', rs(Math.abs(t.balance)), true] as [string, string, boolean]])] : [])]
  const x0 = W - 14 - 86
  for (const [k, v, bold] of rows) {
    if (bold) { doc.setFillColor(246, 242, 230); doc.rect(x0, y - 4.6, 86, 7.4, 'F') }
    doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(bold ? 10.5 : 9.5); doc.setTextColor(bold ? G[0] : 70, bold ? G[1] : 70, bold ? G[2] : 70)
    doc.text(k, x0 + 3, y); doc.text(v, W - 17, y, { align: 'right' }); y += 7.6
  }
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(110, 110, 110)
  const words = doc.splitTextToSize(`${b.kind === 'Receipt' ? 'Received' : 'Total'} in words: Rupees ${rupeesInWords(b.kind === 'Receipt' ? t.paid : t.total)} only.`, W - 28)
  y += 2; doc.text(words, 14, y); y += words.length * 4.4 + 4
  if (b.notes) { doc.setTextColor(80, 80, 80); const n = doc.splitTextToSize(b.notes, W - 28).slice(0, 12); doc.text(n, 14, y); y += n.length * 4.4 + 4 }

  y = Math.max(y + 16, 250); if (y > 272) { doc.addPage(); y = 40 }
  doc.setDrawColor(150, 150, 150); doc.line(14, y, 74, y); doc.line(W - 74, y, W - 14, y)
  doc.setFontSize(8); doc.setTextColor(130, 130, 130); doc.text(b.kind === 'Receipt' ? 'Received by (client)' : 'Client signature', 14, y + 4.5); doc.text(doc.splitTextToSize(`For Dastoor · ${by}`, 60)[0], W - 74, y + 4.5)
  const pages = doc.getNumberOfPages()
  for (let p = 1; p <= pages; p++) { doc.setPage(p); doc.setDrawColor(230, 230, 230); doc.line(14, 284, 196, 284); doc.setFontSize(7.5); doc.setTextColor(150, 150, 150); doc.text('Dastoor Marketing & Builders', 14, 289); doc.text(`Page ${p} of ${pages}`, 196, 289, { align: 'right' }) }
  return doc
}

export async function downloadBill(b: Bill) {
  const by = useStore.getState().users.find(u => u.id === b.createdBy)?.name || 'Dastoor'
  const doc = await buildBillPdf(b, by)
  await saveFile(`${b.ref} ${b.clientName.replace(/[^\w ]+/g, '').trim() || 'client'}.pdf`, doc.output('blob'))
}
