import {
  ShieldCheck,
  LayoutDashboard,
  Truck,
  FolderClosed,
  UsersRound,
  Contact,
  ScanLine,
  ClipboardList,
  Wrench,
  Fuel,
  ListChecks,
  Boxes,
} from 'lucide-react'
export const groups: { name: string; links: [string, string, typeof Truck][] }[] = [
  {
    name: 'Workspace',
    links: [
      ['overview', 'Super Admin', ShieldCheck],
      ['dashboard', 'Dashboard', LayoutDashboard],
      ['plants', 'Master Plant', Truck],
      ['projects', 'Projects', FolderClosed],
      ['hr', 'Human resources', UsersRound],
      ['suppliers', 'Suppliers', Contact],
    ],
  },
  {
    name: 'Operations',
    links: [
      ['field', 'Driver desk', ScanLine],
      ['runs', 'Running charts', ClipboardList],
      ['maintenance', 'Maintenance', Wrench],
      ['fuel', 'Fuel management', Fuel],
    ],
  },
  {
    name: 'Resources',
    links: [
      ['reports', 'Reports', ClipboardList],
      ['signals', 'Telematics', ScanLine],
      ['finance', 'Finance', ClipboardList],
      ['safety', 'Safety', ListChecks],
      ['contracts', 'Hire accounts', Contact],
      ['dispatch', 'Dispatch', Truck],
      ['inventory', 'Inventory', Boxes],
    ],
  },
]
