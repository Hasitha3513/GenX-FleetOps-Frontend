import type { Db } from '../domain.ts'
import type { PlantType } from './plants.ts'
export type Group = PlantType['group']
export type Branch = { id: string; name: string; group: Group; parent: string; enabled: boolean }
export const groups: Group[] = ['Vehicle', 'Equipment', 'Tool']
// A numeric reference reuses the original type, inspection class and sequence.
const lines = [
  'V|Cycles|Bicycle|BC Bicycle,EB Electric Bicycle,CB Cargo Bicycle',
  'V|Motor bikes|Motorcycle|MC Motorcycle,SC Scooter,EM Electric Motorcycle,DB Dirt Bike',
  'V|Light vehicles|Car|CR Car,SD Sedan,HB Hatchback,SW Station Wagon,SUV SUV,EV Electric Car',
  'V|Light vehicles|Utility|0,5,MPV Passenger MPV,TW Three Wheeler,CV Cargo Van',
  'V|Passenger transport|Bus|MB Minibus,BS Bus,CO Coach,SB School Bus',
  'V|Heavy vehicles|Truck|8,2,FT Flatbed Truck,TT Tractor Head,CT Container Truck,RT Refrigerated Truck,LT Low Bed Truck',
  'V|Heavy vehicles|Tanker|7,WT Water Tanker,FB Fuel Bowser,BT Bitumen Tanker',
  'V|Heavy vehicles|Concrete transport|TM Transit Mixer,PM Pump Truck',
  'V|Trailers|Trailer|TR Trailer,ST Semi Trailer,LB Low Bed Trailer,DTL Dump Trailer',
  'V|Special vehicles|Service|AM Ambulance,FE Fire Engine,RC Recovery Truck,GC Garbage Compactor,SV Service Van',
  'V|Other vehicles|General|9',
  'E|Earthmoving|Excavator|1,WE Wheel Excavator,ME Mini Excavator,LE Long Reach Excavator',
  'E|Earthmoving|Loader|6,BL Backhoe Loader,SL Skid Steer Loader,TL Track Loader',
  'E|Earthmoving|Grading and dozing|MG Motor Grader,BD Bulldozer,WD Wheel Dozer,MS Motor Scraper',
  'E|Earthmoving|Hauling|AD Articulated Dump Truck,RD Rigid Haul Truck',
  'E|Road construction|Compaction|4,VR Vibratory Roller,PTR Pneumatic Tyre Roller,DR Tandem Roller,PC Plate Compactor',
  'E|Road construction|Paving|AP Asphalt Paver,CP Concrete Paver,RM Road Milling Machine,DS Bitumen Distributor,RS Road Sweeper',
  'E|Concrete plant|Batching|BP Concrete Batching Plant,MBP Mobile Batching Plant,CS Cement Silo',
  'E|Concrete plant|Mixing and placing|3,SP Stationary Concrete Pump,CM Pan Mixer,PV Concrete Vibrator',
  'E|Asphalt plant|Mix production|ABP Asphalt Batch Plant,DMP Drum Mix Plant,MAP Mobile Asphalt Plant',
  'E|Asphalt plant|Storage and processing|BTK Bitumen Tank,AH Aggregate Heater,BE Bitumen Emulsion Plant',
  'E|Crushers|Crushing|JC Jaw Crusher,CC Cone Crusher,IC Impact Crusher,MCU Mobile Crusher,VSI Vertical Shaft Impactor',
  'E|Crushers|Screening and washing|VS Vibrating Screen,AC Aggregate Conveyor,SWS Sand Washing Plant',
  'E|Lifting and handling|Crane|TC Tower Crane,MCR Mobile Crane,CCL Crawler Crane,GCN Gantry Crane',
  'E|Lifting and handling|Material handling|FL Forklift,TH Telehandler,BML Boom Lift,SCL Scissor Lift',
  'E|Power and utilities|Power and air|DG Diesel Generator,GN Generator,ACP Air Compressor,WM Welding Machine',
  'E|Power and utilities|Pumps|WP Water Pump,DWP Dewatering Pump,SSP Submersible Pump',
  'E|Agriculture|Farm machinery|AT Agricultural Tractor,CH Combine Harvester,PTL Power Tiller',
  'E|Drilling and piling|Foundation|RG Drilling Rig,PR Piling Rig,PH Pile Hammer',
  'T|Power tools|Portable tools|10,ED Electric Drill,AG Angle Grinder,RH Rotary Hammer,SA Circular Saw',
  'T|Hand tools|Workshop|HM Hammer,WR Wrench,SK Socket Set,JK Hydraulic Jack',
  'T|Survey and testing|Survey|TS Total Station,LV Auto Level,GL GPS Receiver,LD Laser Distance Meter',
  'T|Survey and testing|Testing|MM Multimeter,TSL Slump Cone,CTM Compression Testing Machine',
]
export function catalog() {
  const nodes: Branch[] = [],
    types: PlantType[] = [],
    legacy: string[] = []
  for (const line of lines) {
    const [g, name, family, entries] = line.split('|'),
      group = groups['VET'.indexOf(g)]
    const add = (id: string, name: string, parent = '') => {
      if (!nodes.some((n) => n.id === id)) nodes.push({ id, name, parent, group, enabled: true })
      return id
    }
    const root = add(g + '-' + name, name),
      id = add(root + '-' + family, family, root)
    for (const item of entries.split(',')) {
      if (/^\d+$/.test(item)) {
        legacy[+item] = id
        continue
      }
      const prefix = item.split(' ')[0]
      types.push({
        id: 'std-' + prefix,
        name: item.slice(prefix.length + 1),
        prefix,
        digits: 3,
        next: 1,
        group,
        family: id,
        enabled: true,
        img:
          family === 'Excavator'
            ? 1
            : family === 'Loader'
              ? 6
              : family === 'Truck'
                ? 8
                : family === 'Tanker'
                  ? 7
                  : family === 'Compaction'
                    ? 4
                    : 9,
      })
    }
  }
  return { nodes, types, legacy }
}
export const pathOf = (d: Db, t: PlantType) => {
  const family = d.categories?.find((x) => x.id === t.family)
  const category = d.categories?.find((x) => x.id === family?.parent)
  return { category, family }
}
export function available(d: Db, t: PlantType) {
  const { category, family } = pathOf(d, t)
  return !!(t.enabled && category?.enabled && family?.enabled)
}
export function setBranch(d: Db, item: Branch) {
  const list = d.categories!,
    old = list.find((x) => x.id === item.id),
    name = item.name.trim()
  if (
    !item.id ||
    !name ||
    name.length > 70 ||
    !groups.includes(item.group) ||
    typeof item.enabled !== 'boolean'
  )
    throw Error('Enter a valid category name.')
  if (old && (old.group !== item.group || old.parent !== item.parent))
    throw Error('Keep the existing parent.')
  if (item.parent && !list.some((x) => x.group === item.group && !x.parent && x.id === item.parent))
    throw Error('Choose a valid category.')
  if (
    list.some(
      (x) =>
        x.id !== item.id &&
        x.parent === item.parent &&
        x.group === item.group &&
        x.name.toLowerCase() === name.toLowerCase(),
    )
  )
    throw Error('Name already used in this branch.')
  if (old) Object.assign(old, { name, enabled: item.enabled })
  else list.push({ ...item, name })
}
export function migrateCatalog(d: Db) {
  if (d.categories) return
  const { nodes, types, legacy } = catalog()
  d.categories = nodes
  for (const t of d.plantTypes!) {
    const n = Number(t.id.slice(4))
    if (t.id === 'type' + n && legacy[n] && nodes.find((x) => x.id === legacy[n])?.group === t.group)
      t.family = legacy[n]
    else {
      const root = 'custom-' + t.group
      if (!nodes.some((x) => x.id === root)) {
        setBranch(d, {
          id: root,
          parent: '',
          name: 'Custom ' + t.group.toLowerCase() + (t.group === 'Equipment' ? '' : 's'),
          group: t.group,
          enabled: true,
        })
        setBranch(d, {
          id: root + '-other',
          parent: root,
          name: 'General',
          group: t.group,
          enabled: true,
        })
      }
      t.family = root + '-other'
    }
  }
  const key = (s: string) => s.toUpperCase().replace(/[ -]/g, '')
  for (const t of types)
    if (
      !d.plantTypes!.some((x) => x.id === t.id || x.prefix === t.prefix || key(x.name) === key(t.name))
    )
      d.plantTypes!.push(t)
}
