import { day, get, shift, type Db } from '../domain.ts'
import { records, type Entry } from './access.ts'
export const reportRoutes: Record<string, string> = {
  dashboard: 'summary',
  license: 'licenceReport',
  insurance: 'insuranceReport',
  fitness: 'fitnessReport',
  emission: 'emissionReport',
  'company-wise': 'company',
  'project-wise': 'project',
  'location-wise': 'location',
  'running-details': 'runReport',
  'abnormal-detections': 'signalReport',
}
export function reportURL(path: string, search: string) {
  const params = new URLSearchParams(search),
    out = new URLSearchParams()
  for (const k of ['project', 'date', 'month']) if (params.get(k)) out.set(k, params.get(k)!)
  return '/fleetops/?' + out.toString() + '#reports/' + (reportRoutes[path] || 'summary')
}
export function openSignals(d: Db) {
  const closed = new Set(
    records(d, 'event')
      .filter((e) => e.state === 'Closed')
      .map((x) => x.source),
  )
  const to = (x: Entry, name: string, when: string, reason: string) => ({
    id: x.id,
    project: x.project,
    vehicle: x.vehicle,
    name,
    when,
    reason,
    kind: x.kind,
  })
  return [
    ...records(d, 'position')
      .filter((x) => x.flags)
      .map((x) => to(x, get(d.vehicles, x.vehicle)?.assetLabel! || '', x.timestamp, x.flags)),
    ...records(d, 'voucher')
      .filter((x) => x.flag !== 'Normal' && !['Reversed', 'Approved'].includes(x.state))
      .map((x) => to(x, x.ref, x.date, x.flag)),
    ...records(d, 'document')
      .filter((x) => x.state !== 'Renewed' && x.expires <= shift(day(), +x.reminder))
      .map((x) => to(x, x.ref, x.expires, x.type + ' renewal')),
  ].filter((x) => !closed.has(x.id))
}
export const safeCell = (value: unknown) =>
  /data:(?:image|application)\/|;base64,/i.test(String(value)) ? '[attachment]' : String(value ?? '')
export function reportView(d: Db, project: string, period: string): Db {
  const site = (x: { project?: string }) => !project || x.project === project
  const runs = d.runs.filter((r) => site(r) && day(r.start).startsWith(period))
  const vehicles = d.vehicles.filter((v) => site(v) || runs.some((r) => r.vehicle === v.id))
  return {
    ...d,
    projects: d.projects.filter((p) => !project || p.id === project),
    vehicles,
    runs,
    fuel: d.fuel.filter((x) => site(x) && x.day.startsWith(period)),
    jobs: d.jobs.filter((x) => site(x) && (x.done || x.due).startsWith(period)),
    moves: d.moves.filter((x) => site(x) && x.day.startsWith(period)),
    office: d.office && {
      ...d.office,
      entries: d.office.entries.filter((x) => {
        if (x.kind === 'privacy' || x.kind === 'event') return true
        if (!site({ project: x.project })) return false
        const date = x.kind === 'document' ? x.expires : x.timestamp || x.date
        return ['budget', 'order', 'receiptNote'].includes(x.kind) || date.startsWith(period)
      }),
    },
  }
}
