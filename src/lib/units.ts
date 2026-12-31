import { useEffect, useMemo, useState } from 'react'
import { asset } from './format'
import { useStore } from '../store/useStore'
import { LIVE } from './supabase'
import { BUILTIN_PLAN_ID, PLOT_AREAS, PLOT_CATEGORIES, rng } from '../data/seed'
import type { Unit, UnitStatus } from '../data/types'

export const MAP_W = 5280
export const MAP_H = 3360
export const MAP_SRC = () => asset('masterplan/faisal-hills.jpg')

type RawPlot = [string, number, number, number] // number, x, y, size category
let cache: Unit[] | null = null
let pending: Promise<Unit[]> | null = null

/** Plots read from the real Faisal Hills master plan: number, position and size colour. */
export function loadPlots(): Promise<Unit[]> {
  if (cache) return Promise.resolve(cache)
  if (!pending) pending = fetch(asset('masterplan/faisal-hills-plots.json')).then(r => r.json()).then((raw: RawPlot[]) => {
    const r = rng(44)
    cache = raw.map(([num, x, y, k], i) => {
      const v = r()
      // demo: invented statuses; live: every plot starts available and real changes come from the database
      const status: UnitStatus = LIVE ? 'available' : v < 0.55 ? 'available' : v < 0.6 ? 'hold' : v < 0.8 ? 'booked' : 'sold'
      // a number the master plan reader could not read comes through as "0"
      return { key: `fh:${i}`, projectId: 'fh', number: num && num !== '0' ? `Plot ${num}` : 'Plot (no number)', category: PLOT_CATEGORIES[k], area: PLOT_AREAS[k], status, x, y, corner: !LIVE && v > 0.93 }
    })
    return cache
  })
  return pending
}

export function grid(x: number, y: number) {
  return `${'ABCDEFGHJKLM'[Math.min(11, Math.floor(x / (MAP_W / 12)))]}${Math.min(8, Math.floor(y / (MAP_H / 8)) + 1)}`
}

export function usePlots(wanted = true) {
  const [plots, setPlots] = useState<Unit[] | null>(cache)
  useEffect(() => { if (wanted && !cache) loadPlots().then(setPlots) }, [wanted])
  return plots
}

/** Every unit of every project with today's status (seed status + changes made in the app). */
export function useAllUnits() {
  // the built-in master plan's plots belong to the project marked hasMap; they go when that project is deleted
  const builtin = useStore(s => s.salesProjects.some(p => p.hasMap && p.id === BUILTIN_PLAN_ID))
  const loaded = usePlots(builtin)
  const plots = builtin ? loaded : null
  const tower = useStore(s => s.towerUnits)
  const overrides = useStore(s => s.unitOverrides)
  return useMemo(() => {
    const all = [...(plots || []), ...tower]
    const nowT = Date.now()
    return all.map(u => {
      const o = overrides[u.key]
      if (!o) return u
      if (o.status === 'hold' && o.until && new Date(o.until).getTime() < nowT) return { ...u, status: 'available' as UnitStatus }
      return { ...u, status: o.status }
    })
  }, [plots, tower, overrides])
}

export function unitTitle(u: Unit, projects: { id: string; name: string }[]) {
  return `${u.number} · ${projects.find(p => p.id === u.projectId)?.name || ''}`
}
