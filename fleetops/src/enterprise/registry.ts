import { dispatchOps } from './dispatchOps.ts'
import { procurement } from './procurement.ts'
import { workshopOps } from './workshopOps.ts'
import { commercial } from './commercial.ts'
import { connections } from './connections.ts'
import { reliabilityOps } from './reliabilityOps.ts'
import { mobileStock } from './mobileStock.ts'
import { advanced } from './advanced.ts'
import { observationFeatures } from './observations.ts'
import { financeFeatures } from './finance.ts'
import { workshopFeatures } from './workshop.ts'
import { supplyFeatures } from './supply.ts'
import { sitesFeatures } from './sites.ts'
import { fieldFeatures } from './running.ts'
import type { Feature } from './workflow.ts'
export const features: Feature[] = [
  ...observationFeatures,
  ...financeFeatures,
  ...workshopFeatures,
  ...supplyFeatures,
  ...sitesFeatures,
  ...fieldFeatures,
  ...advanced,
  ...mobileStock,
  ...reliabilityOps,
  ...connections,
  ...commercial,
  ...workshopOps,
  ...procurement,
  ...dispatchOps,
]
export const areas: Record<string, string> = {
  reports: 'Reports',
  signals: 'Telematics',
  finance: 'Finance',
  safety: 'Safety',
  workshop: 'Workshop',
  supply: 'Purchasing & stock',
  energy: 'Fuel control',
  portal: 'Owner portal',
  contracts: 'Hire accounts',
  dispatch: 'Dispatch',
  field: 'Driver desk',
  review: 'Daily control',
}
