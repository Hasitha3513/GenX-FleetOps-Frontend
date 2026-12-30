import { lazy } from 'react'
export const TransferDesk = lazy(() =>
  import('../../features/stores').then((m) => ({ default: m.TransferDesk })),
)
export const ProjectDirectory = lazy(() =>
  import('../../features/projects').then((m) => ({ default: m.ProjectDirectory })),
)
export const ProjectSettings = lazy(() =>
  import('../../features/projects').then((m) => ({ default: m.ProjectSettings })),
)
export const ProjectShortcut = lazy(() =>
  import('../../features/projects').then((m) => ({ default: m.ProjectShortcut })),
)
export const StorageWorkspace = lazy(() =>
  import('../../features/projects').then((m) => ({ default: m.StorageWorkspace })),
)
export const Rules = lazy(() =>
  import('../../features/administration').then((m) => ({ default: m.Rules })),
)
export const Overview = lazy(() =>
  import('../../features/overview').then((m) => ({ default: m.Overview })),
)
export const Checks = lazy(() => import('../../features/analytics').then((m) => ({ default: m.Checks })))
export const Boards = lazy(() => import('../../features/analytics').then((m) => ({ default: m.Boards })))
export const Backup = lazy(() =>
  import('../../features/administration').then((m) => ({ default: m.Backup })),
)
export const Plant = lazy(() => import('../../features/plant').then((m) => ({ default: m.Plant })))
export const Patterns = lazy(() => import('../../features/plant').then((m) => ({ default: m.Patterns })))
export const Suppliers = lazy(() =>
  import('../../features/suppliers').then((m) => ({ default: m.Suppliers })),
)
export const HR = lazy(() => import('../../features/hr').then((m) => ({ default: m.HR })))
export const Desk = lazy(() => import('../../features/operations').then((m) => ({ default: m.Desk })))
export const Driver = lazy(() => import('../../features/running').then((m) => ({ default: m.Driver })))
export const Dashboard = lazy(() =>
  import('../../features/analytics').then((m) => ({ default: m.Dashboard })),
)
export const RunForm = lazy(() => import('../../features/running').then((m) => ({ default: m.RunForm })))
export const Code = lazy(() => import('../../features/running').then((m) => ({ default: m.Code })))
export const Scan = lazy(() => import('../../features/running').then((m) => ({ default: m.Scan })))
export const Running = lazy(() => import('../../features/running').then((m) => ({ default: m.Running })))
export const Review = lazy(() => import('../../features/running').then((m) => ({ default: m.Review })))
export const Fleet = lazy(() => import('../../features/plant').then((m) => ({ default: m.Fleet })))
export const VehicleForm = lazy(() =>
  import('../../features/plant').then((m) => ({ default: m.VehicleForm })),
)
export const ProjectForm = lazy(() =>
  import('../../features/projects').then((m) => ({ default: m.ProjectForm })),
)
export const Assign = lazy(() => import('../../features/plant').then((m) => ({ default: m.Assign })))
export const People = lazy(() => import('../../features/plant').then((m) => ({ default: m.People })))
export const VehicleDetail = lazy(() =>
  import('../../features/plant').then((m) => ({ default: m.VehicleDetail })),
)
export const FuelPage = lazy(() => import('../../features/fuel').then((m) => ({ default: m.FuelPage })))
export const FuelForm = lazy(() => import('../../features/fuel').then((m) => ({ default: m.FuelForm })))
export const Inventory = lazy(() =>
  import('../../features/stores').then((m) => ({ default: m.Inventory })),
)
export const MoveForm = lazy(() =>
  import('../../features/stores').then((m) => ({ default: m.MoveForm })),
)
export const Stores = lazy(() => import('../../features/stores').then((m) => ({ default: m.Stores })))
export const StoreForm = lazy(() =>
  import('../../features/stores').then((m) => ({ default: m.StoreForm })),
)
export const Maintenance = lazy(() =>
  import('../../features/maintenance').then((m) => ({ default: m.Maintenance })),
)
export const JobForm = lazy(() =>
  import('../../features/maintenance').then((m) => ({ default: m.JobForm })),
)
export const Access = lazy(() =>
  import('../../features/administration').then((m) => ({ default: m.Access })),
)
