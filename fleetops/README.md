# FleetOps enterprise frontend

The enterprise UI is the React and TypeScript app under `/fleetops/`. The existing VMS at `/` keeps its own login, routing and API configuration. Its login page links to FleetOps. The SaaS preview uses browser storage. No application server, new API, hosted database or authentication provider ships in this branch.

## Run

Use Node 24 and npm in the repository root.

```sh
npm ci
npm run dev:fleetops
```

Open [FleetOps](http://localhost:5173/fleetops/). Use **Dashboards → Analytics · 12** to open the dashboard switcher. **Search** or **Ctrl K** accepts a plate, person, project, workflow name or requirement ID such as A035. The [implementation register](FEATURES.md) maps all 128 requested items to a working area and describes the limits of the demonstration. Several requirements share the same form, report or business rule.

## FleetOps SaaS

Open [the demo login](http://localhost:5173/fleetops/?saas=1) or select **FleetOps SaaS** in the sidebar. Use `platform` with `FLEETOPS` to administer subscriptions, `owner.ABC` with `ABC` for company administration or `director.METRO` with `METRO` for a multi-company account. [See the phase guide and test procedure](SAAS.md).

## Super Admin preview

Choose **Open FleetOps Super Admin preview** on the VMS login screen or open [Super Admin locally](http://localhost:5173/fleetops/?preview=super-admin). The Super Admin workspace lists all dashboards and modules. Its search accepts a task, an area or a requirement ID. Use **Access & identity → Open Super Admin preview** to return from a personal or project-scoped view.

The display name **Super Admin** uses the existing unrestricted FleetOps `Administrator` identity. That keeps previous audit entries, saved records and independent approval checks intact. The launch link selects the preview profile in the current tab and clears the two optional dashboard filters. It does not create a server account, grant VMS privileges, reset local data or change workspace mode.

## First walkthrough

- Start in **Dashboard** for fleet performance. In **Analytics · 12** switch between CEO, Fleet, Vehicle, Project, Fuel, Maintenance, Inventory, Hire, Financial, Driver, Live tracking and Supervisor. Select a project, month or vehicle where applicable. Expand the operating ledger to reconcile source amounts. The tracking page replays sample GPS coordinates, without online map tiles.
- In **Access & identity**, select a named profile. A preview profile is a test persona. It does not authenticate the operator. Driver and Owner identities derive from the corresponding registers. Create staff profiles with a project assignment to test restricted access. Switch back via the user button at the bottom of the sidebar.
- Choose driver **Ashan Jayasuriya** in fresh samples. Enter plate CP LA-3421 in Scan QR or scan its printed label. Start a run and scan again to finish with a larger meter reading. Camera access requires permission on localhost or HTTPS. English, Sinhala and Tamil choices cover the main driver and scan actions. Other workspaces are primarily in English.
- Run charges use the start date in Colombo. Approval opens on the calendar day after the end. Switch to Supervisor to approve a previous-day sample or return it with a reason. Review the exceptions and monthly totals in Daily control. Closed months restrict changes to covered transactions. An independent reviewer must reopen them.
- In a workflow, click **New record**, save, then **Open** in the record list. For linked actions create their prerequisites first. A purchase request precedes a quote, PO, goods receipt and invoice check. Create as Storekeeper and approve as Administrator when required. Receipt and approval steps ask for evidence. The Access page lists before and after values for local changes.
- Start a scheduled job in Maintenance. Reserve and issue parts against it under Purchasing & stock. Enter a costing card in Workshop, confirm the estimate as a second person and complete the job. Critical inspection failures also require a separate release.
- Create a hire agreement for a hired vehicle. Use Fuel control for vouchers linked to runs and secondary tanks. Owner statements, special adjustments and payments are under Hire accounts. Switch to the owner to review the account and raise a dispute. No external payment is executed.
- **Settings** offers local checks, CSV staging and JSON recovery. The sandbox and initially empty field preview have separate keys. Export before a reset or replacement. To see fresh sample device records on an existing installation use a new browser profile, or back up before using Reload sample data. The preview is not suitable for personal or production records.

## P1 operations

Open **P1 changes** in Super Admin or type a gap ID such as G09. The [P1 implementation guide](P1.md) links the six phases to all 31 IDs marked P1 in the report details. The last four are local integration previews. The original A001–A128 register remains available.

## P0 frontend controls

| Report IDs | How to check the change |
| --- | --- |
| G01, G04 | In **Settings → Dispatch requirements**, choose a vehicle type and save its required documents and daily pre-start check. New requirements start unchecked. Recorded rest, shift, expiry and critical defect blocks still apply. A future booking does not require a daily check in advance. |
| G02, G03 | Replace a meter between runs and check the service interval. Correct a work card with a reason and verify that only its current version contributes to the active time split. |
| G07, G08 | Attach a receipt for station and owner fills. Submit an over-capacity fill through **Fuel vouchers**. A separate reviewer must approve it before stock or owner balances change. Cancel it through the correction workflow. |
| G10, G11 | Match the same purchase order twice to check the remaining units. Issue a part after a quote and check the refreshed cost before signing off. |
| G13, G14 | Change an owner balance after submitting a statement. Refresh and recheck it before approval. Partial and final postings use the available balance on an approved statement. **Settings → Owner advance limits** starts at zero per owner per month. |
| G15 | Close a project period, try to post a related cost, then test reopening with another reviewer. Inspect the earlier totals and the new close. |
| G31 | In **Stores**, assign a project to each legacy store before using project-specific profiles. Unassigned stores stay hidden from those profiles. Store activity preserves its assigned project. Use an all-project profile for cross-site transfers and the shared parts catalogue. Physical stock follows store location while operating costs follow the charged vehicle. |
| G32 | In **Access & identity**, select the workspaces a role can view. Set post, approve and export separately across those workspaces. Executive starts read-only. Approval covers workflow transitions. Export includes app print and QR downloads. Use the simulator and a project-specific test profile to verify the result. |

The controls operate in the active browser workspace. They do not prevent browser-level printing, inspection of local storage or switching demo identities. Server enforcement, durable evidence and shared transactions remain deferred.

## Calculation conventions

Approved metered use multiplies the rate captured at start. KM uses actual entered readings. HR suggests elapsed time and allows a corrected meter. Secondary readings and time splits are supporting evidence. The base operating calculation uses the primary meter.

Operating cost includes company-paid fuel, net metered hire, completed service and issued stock. A refundable issue is a negative part charge. Project tank refills do not add expense. A deductible company issue reduces hire once. Owner-paid fills do not reduce hire. Special contract adjustments affect owner settlement separately. Opening balances include earlier net amounts, adjustments and payments. The start-date and issue-date conventions can put a run and its fuel into separate months.

Operating return divides operating profit by operating cost. Margin uses charges as the denominator. Asset return divides net results since purchase by recorded investment. The asset model uses straight-line depreciation, residual value, full average months and flat interest. It excludes repaid principal from expenses. Sample values and thresholds are illustrative. The project charge is an operational valuation. Only certified external work can be invoiced. Report and payroll exports are local CSV files.

## Local architecture and boundaries

- `src/domain.ts` implements the core vehicle, run, fuel, maintenance and stock rules. `src/enterprise/registry.ts` collects 117 workflows. A workspace can have inputs, commands, linked states, validations and analytical sheets. The same browser data powers boards, statements and exports.
- `src/enterprise/access.ts` holds role grants, project/company restrictions and personal data filters. The preview company is FleetOps. `src/enterprise/workflow.ts` checks permission on writes and separates submitters from reviewers at designated transitions. Administrators can model role grants and named assignments. UI controls and browser storage are not a security boundary.
- Storage events share changes between same-origin tabs. The local stale-version check rejects a changed copy. Offline runs queue after the page has loaded. Retry checks local overlaps without replaying the run. It cannot synchronize devices, provide atomic server locks or recover browser data after storage is cleared. Attachments are compressed locally and subject to quota.
- Delivery, device readings, geofence checks and payments are local simulations or user-entered records. The forecasting view uses mean failure intervals and a holdout comparison to a 30-day baseline. Event review uses explicit thresholds. No deployed ML service, live GPS, background delivery, independent audit archive, remote backup or production enforcement exists.
- When a backend is commissioned, validate endpoint contracts, enforce authorization and approval separation on every request, persist role/company/project scopes, issue unique transaction IDs, use atomic concurrency and period locks, and verify cross-device retries. Current checks exercise local contracts only. The original VMS report routes embed the FleetOps view when a preview profile is active. Use Original VMS view to return to the earlier reports. The two stores of data remain independent.

## Verification

```sh
npm test
npm run build
```

The browser checks require Python Playwright and Chromium, and a local Vite server. They create a fresh isolated browser context and do not use the operator's saved demo workspace.

```sh
FLEET_URL=http://127.0.0.1:5173/fleetops/ python3 fleetops/tests/browser.py
FLEET_URL=http://127.0.0.1:5173/fleetops/ python3 fleetops/tests/field.py
FLEET_URL=http://127.0.0.1:5173/fleetops/ python3 fleetops/tests/p1-browser.py
FLEET_URL=http://127.0.0.1:5173/fleetops/ python3 fleetops/tests/screens.py
```

Set CHROMIUM to use an installed Chromium binary. The first check exercises transactions and permissions. The second verifies both viewport sizes, dashboard rendering, workflow navigation, form opening and page overflow. Rendering is not an end-to-end assertion for every business case.

## V11 engineering notes

See [scope](SPEC.md), [architecture](ARCHITECTURE.md), [development](DEVELOPMENT_GUIDE.md), [design system](DESIGN_SYSTEM.md), [verification](TESTING_STRATEGY.md) and [migration tasks](TASKS.md).

## Master Plant and financial assets

Company vehicles, equipment and tools appear in Finance → Asset register by default. This includes legacy company records. The plant ID remains authoritative. A pending valuation requires purchase terms through New record before depreciation starts. The register itself needs no manual entry.

Clear **Include in Asset register** during registration or editing, or toggle the register status in the Master Plant row. This changes current asset views and asset-return metrics. It preserves historical purchase terms, leases, allocations, QR identity and operational activity. Enabling the same plant restores the existing valuation. Hired plant remains outside company assets.

Reports → Master Plant outside Assets lists excluded plant with the reason. Filter by current project, including unassigned items, and search by plant number, serial or model. CSV uses the filtered rows. The report is a current snapshot without date filters.
