/** Small CSV reader (quotes, commas and new lines inside quotes; also ; and tab separated). */
export function parseCsv(text: string): string[][] {
  const out: string[][] = []; let row: string[] = []; let cell = ''; let q = false
  const t = text.replace(/^\uFEFF/, '')
  for (let i = 0; i < t.length; i++) {
    const c = t[i]
    if (q) { if (c === '"' && t[i + 1] === '"') { cell += '"'; i++ } else if (c === '"') q = false; else cell += c }
    else if (c === '"') q = true
    else if (c === ',' || c === ';' || c === '\t') { row.push(cell); cell = '' }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(cell); out.push(row); row = []; cell = '' }
    else cell += c
  }
  if (cell || row.length) { row.push(cell); out.push(row) }
  return out
}

const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

/**
 * Reads a date the way people type it in Pakistan: 2019-03-25, 25/03/2019, 25-03-19, 25 Mar 2019, Mar 25 2019.
 * Day comes before month for numeric dates. Returns "yyyy-MM-dd" or null.
 */
export function readDate(v: string): string | null {
  const s = (v || '').trim().toLowerCase().replace(/,/g, ' ').replace(/\s+/g, ' ')
  if (!s) return null
  const ok = (y: number, m: number, d: number) => {
    if (y < 100) y += y < 70 ? 2000 : 1900
    const dt = new Date(y, m - 1, d)
    if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null
    return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
  }
  let x = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/)
  if (x) return ok(+x[1], +x[2], +x[3])
  x = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/)
  if (x) return ok(+x[3], +x[2], +x[1])
  x = s.match(/^(\d{1,2})[ -]([a-z]{3})[a-z]*[ -](\d{2,4})$/)
  if (x && MON.includes(x[2])) return ok(+x[3], MON.indexOf(x[2]) + 1, +x[1])
  x = s.match(/^([a-z]{3})[a-z]* (\d{1,2}) (\d{2,4})$/)
  if (x && MON.includes(x[1])) return ok(+x[3], MON.indexOf(x[1]) + 1, +x[2])
  return null
}

/** "1,25,000", "PKR 4500.50", "Rs. 900" → whole rupees; null if there is no number. */
export function readAmount(v: string): number | null {
  const m = (v || '').replace(/,/g, '').match(/\d+(\.\d+)?/) // first number, so "Rs. 4,500" is not read as ".4500"
  if (!m) return null
  const n = Math.round(parseFloat(m[0]))
  return Number.isFinite(n) ? n : null
}
