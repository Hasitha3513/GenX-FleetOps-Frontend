# FleetOps · Vehicle maintenance and management

React 19 + TypeScript + Vite. All operations run in the browser. No application server, database, authentication service or telemetry integration is included. The demo uses fictional data. The interface is in English, the currency is LKR and operational dates use Asia/Colombo.

## Run from the VMS repository root

Use Node.js 24 with npm. Run `npm ci` followed by `npm run dev:fleetops` and open the URL ending in `/fleetops/`. Camera access requires permission and HTTPS or localhost. The original VMS is at `/`. Both frontends share one dependency lockfile and have separate HTML entries.

## Try the workflows

1. Dashboard shows the project and period filters, operating ROI, revenue and cost trends, current fleet status and per-vehicle figures. Choose ROI in the chart selector. Select a vehicle to inspect its usage, maintenance and runs. The dashboard CSV contains all filtered vehicle rows. Status and allocation reflect the current state. Historical figures use each original project.
2. With the initial data, choose CP LA-3421, open Vehicle QR and use that code. Select an available driver and confirm the starting meter. Scan the same code in Scan QR, or enter CP LA-3421. Enter a higher end reading. HR defaults to elapsed hours at form opening and permits correction to the engine meter. A driver QR also works. Neither QR type authenticates a user. Use the same browser profile for a complete run.
3. Running charts groups by run start date. Choose Daily or Monthly and filter by driver, vehicle, status or project. Approval starts the next Sri Lankan calendar day after the run ends. Approvals includes five previous-day examples. Approve or return with a reason, then correct and resubmit a returned run. Review names come from Settings.
4. Register an owner in Hire owners before adding a hired vehicle. Create a project and capacity, add vehicles with KM or HR revenue and hire rates, then allocate available vehicles. End open runs before reassigning a vehicle. Ownership and unit are fixed on creation. Rates and project are captured at run start.
5. Fuel management records refills, company-paid tank issues, company-paid external purchases and owner-paid external fuel. Only tank issues reduce the project balance. The price is entered per transaction. Owner statements are monthly and can be exported. A negative statement is a balance due, without automated payment or carry-forward.
6. Create stores and stock items. Use Stock movement to receive, transfer or issue whole units to a vehicle. Item prices are standard costs and movements preserve each transaction price. Schedule maintenance, start it after closing runs and record the final service cost excluding separately issued parts.
7. Settings exports a JSON snapshot, changes the supervisor name or replaces browser data with a blank or seeded workspace after typed confirmation. There is no JSON import. Data can be lost if browser storage is cleared or reaches its quota. No server synchronization, multi-user locking, role enforcement or tamper-resistant auditing exists.

## Calculations

- Approved revenue = approved usage × revenue rate. Gross hire = approved usage × hire rate.
- Hire payable = gross hire less company-paid fuel for hired vehicles. Owner-paid fuel carries no deduction. Issue date determines when fuel is recognized.
- Operating costs = company fuel + net hire payable + completed services + stock issues. The project tank refill itself is excluded, preventing duplicate cost recognition.
- Profit = revenue less operating costs. Operating ROI = profit / operating costs × 100. Zero costs produce no ratio. This model excludes capital acquisition, depreciation, salaries, overheads and taxes. It is an operating measure, not a capital return calculation.
- KPIs are compared to the preceding equal count of months or days. Monthly periods include the current partial month. KM is derived from meter readings, with no GPS or engine connection.

## Project layout

- src/domain.ts holds calculations and operational rules. src/seed.ts creates the sample dataset.
- src/main.tsx handles navigation, summary alerts, local persistence and dialogs. src/ui.tsx contains shared form, table and CSV controls.
- src/charts.tsx, src/fleet.tsx, src/running.tsx and src/resources.tsx implement each workflow. src/style.css defines desktop and handheld layouts.
- tests/operations.test.mjs covers metering, QR patterns, time boundaries, approvals, costs, stock and tank integrity. Generated illustrative vehicle thumbnails and the mark are in ../public/fleetops/.
