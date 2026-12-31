/**
 * The sync layer refuses to delete many rows at once (a safety net against a bug emptying a list).
 * A deliberate bulk removal, such as deleting a whole project with its units, wraps the change in `bulk`.
 */
let depth = 0
export function bulk(fn: () => void) { depth++; try { fn() } finally { depth-- } }
export const bulkAllowed = () => depth > 0
