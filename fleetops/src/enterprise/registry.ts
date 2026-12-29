import { fieldFeatures } from './running.ts'
import type { Feature } from './workflow.ts'
export const features: Feature[] = [...fieldFeatures]
export const areas: Record<string, string> = { field: 'Driver desk', review: 'Daily control' }
