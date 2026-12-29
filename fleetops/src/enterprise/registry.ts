import { supplyFeatures } from './supply.ts'
import { sitesFeatures } from './sites.ts'
import { fieldFeatures } from './running.ts'
import type { Feature } from './workflow.ts'
export const features: Feature[] = [...supplyFeatures, ...sitesFeatures, ...fieldFeatures]
export const areas: Record<string, string> = {
  supply: 'Purchasing & stock',
  energy: 'Fuel control',
  portal: 'Owner portal',
  contracts: 'Hire accounts',
  dispatch: 'Dispatch',
  field: 'Driver desk',
  review: 'Daily control',
}
