# FleetOps V11 frontend architecture

## Baseline assessment

V10 combined browser bootstrap, preview selection, routing, persistence, layout and dialogs in an 815-line entry. A domain and inventory cycle coupled lot checks to the module that called them. Presentation files shared the enterprise directory with business rules. Eager loading fetched chart and workflow code on the overview. Existing React components and the Node rules suite provided a stable migration boundary.

## Runtime and ownership

| Source under src | Responsibility |
|---|---|
| main.tsx, app/config | Validate mode before importing the preview. Live loads only the business membership screen. Invalid configuration stops startup. |
| app/Preview.tsx, app/router | Start the hash router, select a preview profile, define sidebar groups and lazy page imports. |
| app/App.tsx, app/applyChange.ts | Provide the scoped snapshot, guard routes and commands, check inventory, enforce periods, stage offline work and append audit events. |
| features | administration, analytics, fuel, hr, maintenance, operations, overview, plant, projects, running, stores and suppliers. Each exposes index.ts. |
| components | Shared labelled controls, table paging, dialogs, feedback, uploads and export permission handling. |
| domain.ts, domain, enterprise | Existing business types, pure rules, registry, policies and report calculations. Shared rounding and Colombo date logic live in domain/values.ts. |
| services/storage | Own legacy keys, snapshot comparison and persistence. Never replace unreadable records automatically. |
| stores | Zustand holds language and low-data preference state. Component-local filters, dialogs and forms stay local. |
| services/api | Typed REST transport and TanStack Query factories. No server requests run in preview. |
| tests | Domain, architecture, contract, component and browser checks. |

The active preview snapshot remains owned by the React application. Each command works on a clone and publishes it only after authorization, validation and a successful storage write. The existing restore path uses the backup validator. Same-origin storage events refresh other tabs. A version comparison cannot guarantee atomic concurrent writes.

## Integration boundary

Use an explicit API base and validated relative resource paths. The transport supports cancellation, a caller-supplied token getter, expiration notification, schema validation and sanitized errors. Create a query client for one authenticated scope. Include tenant and project scope in keys and clear the client on session change. Reads may retry a network or server failure once. Successful mutations invalidate matching keys. Writes never automatically retry.

No endpoint contract, identity provider or backend was introduced. Transport tests inject a fake fetch. MSW remains deferred until there are approved endpoints. Never use the preview role selector as a source of server privileges.

## Migration decisions

Keep React 19, TypeScript strict mode, Vite, Lucide and Recharts. React Router owns hash location while the existing route names remain stable. React Hook Form and Zod start with project creation. Preserve working shared forms and CSS instead of running a second UI framework. Native table controls support explicit sorting and column selection on analytical sheets. Complete conversion of historic forms and live operational workflows remain open.

## Performance measurement

Two local production builds used the same installed dependencies and a new Chromium context at 390 by 900. At the first visible Super Admin hero, resource timing reported 1,137,340 decoded JS bytes for V10 and 469,887 for V11, a 58.7% reduction. These values measure startup script sizes. They do not measure network compression, total application size or response time. The independent VMS root entry still exceeds the Vite chunk warning threshold.
