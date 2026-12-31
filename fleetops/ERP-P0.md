# FleetOps ERP controls · P0

This branch starts at the restored FleetOps tree fc51725. The P0 set is the 93 records from the ERP gap review against [ERP-Standard ac9647f](https://github.com/Hasitha3513/ERP-Standard/tree/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98). The review priority belongs to this project. It does not imply release acceptance by the standard's authors.

## Try it

1. Run the VMS frontend and open `/fleetops/?saas=1`. Use an isolated profile with fictional data. A company with the full module set, such as the ABC sample, gives the broadest demonstration.
2. From the company ERP open **Company console → ERP controls**. Select an area and a workflow. A platform operator only sees platform controls. Company-wide users see workflows based on their membership, role and plan. A project-limited user cannot manage company-wide controls.
3. Enter an original record reference. References are scoped by company and workflow. Select approved references from dropdowns. A blocked preview explains which input needs attention.
4. Submit, sign out and sign in as a different eligible reviewer. The reviewer opens the relevant queue, expands the pending record, enters a reason and approves or returns it. A returned record can be revised by its maker without erasing history. Approval revalidates current data.
5. For example, use the ABC company owner to submit an M16.04 review by selecting the demo table for the payment year and class, then entering a payment date, taxable amount, reviewed amount and evidence reference. Use the ABC HR manager to review it. An actual tax table or legally applicable rate is never assumed.

## Delivered frontend scope

| Phase | Controls | What can be exercised |
|---|---|---|
| 1 | M01, M02, M04 · 17 | Setup checkpoints, support consent, member and session actions, conflict checks, approval bands, delegation and escalation review |
| 2 | M08, M09, M10 · 28 | Balanced debit/credit pairs, explicit reversals, trial balance, allocations, close and reopen, tax evidence, masked beneficiary changes, uncertain outcomes and split matching |
| 3 | M16 · 10 | HR selection, cash and non-cash terms, deductions, salary changes, tax and fund evidence, net calculation, releases, employee advice, final pay and annual checks |
| 4 | M22, M24, M25 · 24 | Store and part selection, stock checks, trip eligibility, manifest and proof quantities, route load changes, downtime, restrictions and meter approval |
| 5 | M31, M33 · 14 | Risk and evidence decisions, recovery exercises, scope checks, simple CSV staging, cursors, event replay and consumer versions |

## What changes in the workspace

- Approved reservations affect free stock when the company ERP is reopened. Release a hold by selecting the approved reservation and its exact quantity. Actual transfer and receipt postings stay in Stores.
- Approved blocks for an accident, safety incident, outage or shutdown feed vehicle availability, allocation and dispatch. Each separate block requires its own release. Closing the insurance case alone does not release a plant.
- To lower a company meter, get M25.01 approved against the actual Master Plant ID, serial, current reading and replacement reading. Use the existing Replace meter action with matching details. The approved reference is consumed once. The standalone sandbox remains separate.
- M08 journals form a company control ledger. Existing operational invoices do not automatically produce a general ledger entry. The trial balance uses only approved journal pairs. M10 and M16 payment states represent review results. No money moves.
- Personal payslip files are generated from released M16 results for the logged-in HR identity. The existing HR payroll register is not migrated or overwritten. Monthly pay control inputs are explicit. Do not post the same transaction again in another register.

## Applying approved controls to existing workflows

- **M01.02** limits an existing plan entitlement to its approved date windows, including both boundary dates. If a module has no windows its existing plan and disabled flags still govern it. A window never adds a module outside the plan. When all its windows expire, its data is retained. Schedule a current window before a future renewal if uninterrupted access is required.
- **M04.03 and M04.05** also affect pending requests in the existing Approvals panel. A deputy must be active, authorized for the project, independent of the maker and remaining approval steps, and within the principal's and deputy's current ceilings. Emergency substitutes are tied to the current request step. Extra reviewers cannot turn a timeout into an approval.
- **M02.04** payment duties use the approved beneficiary record reference from M10.01 as the account key. If duties exist for that reference, the maker and releaser must each have their respective active duty. An approved M02.07 revocation prevents further use of that assignment. M10.03 rechecks the current beneficiary and both members' ceilings before approval.
- Cross-company changes require a new authenticated context. The company lookup and member checks are local demonstrations. Recovery and access must still be independently verified on a backend.

## P0 recheck corrections

- **M02.04** compares trimmed uppercase beneficiary keys at assignment and payment. If old data has incompatible active assignments, revoke the conflicting assignment before payment.
- **M08.09** uses the same outstanding amount as M08.03 and M08.10. Approved receipts and write-offs reduce the amount collectible across all allocations for the invoice. Recovery consumes written-off debt without reopening the invoice.
- **M10.05** fixes statement opening, movements and closing amounts and the book-line amount on first approved match. Later splits share the remaining amounts, including when the reference case changes. Correct source changes through a separately reviewed revision outside this preview.
- **M16.04** uses synthetic annual V1 tables for 2025–2027 with separate regular, lump-sum and final categories. Selected dates and category are read-only. Missing versions, mismatched categories and payments outside the period fail validation. The amount is still a human-reviewed input.
- **M22.04** selects a stock transfer from the current company in transit or received. The register reads stores, part and quantities from that transfer and reconciles the signed posted movements. Additional evidence requires a higher cumulative receipt. Use Stores to dispatch or receive. This review creates no stock movement.
- **M25.05** links the release to the approved block, plant and exact shutdown. Set Window end on the block to cover scheduled work. The local Job model has no shutdown key, so the check conservatively includes all active jobs on the plant and all unfinished jobs due by the later of today or the original window end. A shutdown alone permits servicing while dispatch stays on hold. Other safety restrictions still prevent service.
- Both operational controls reload the company snapshot before submission and approval. If a source changes, return the stale record and resubmit with current details. Earlier approvals remain in history. Separate browser stores do not provide an atomic cross-tab transaction.

## Preview limits

The company directory stores control history through the existing browser save boundary. The underlying ERP uses a separate IndexedDB snapshot. Use one tab for edits and reopen the company after approvals. No server authorization, genuine identity federation, signing, immutable audit store, cross-device locking, actual tenant provisioning service, live tax determination, external notifications, bank requests, integrations or background delivery are provided.

Workflows that need those services capture local proposals, validations and human confirmations. Issuer, configuration, evidence, recovery results, routing conditions, carrier quantities, work inspection, processed cursor and source fingerprints are operator inputs. Recorded metadata does not prove an external operation occurred. The CSV preview accepts simple unquoted comma-separated text up to 12 KB with a header and up to 500 data rows. It stages the reviewed input, not a bulk overwrite of ERP masters. Never enter real credentials or bank numbers.

## Verification and traceability

Run `npm run check:fleetops` and `CHROMIUM=/path/to/chromium bash fleetops/tests/browser-suite.sh`. The integration build passed lint, architecture, formatting, TypeScript, production build, 255 Node tests and 16 component tests. The full 13-suite browser run passed at phase 5. After connecting the final permission checks, the P0 and SaaS browser suites passed again on the final build. Vite flagged large chunks. Fixes during development included Node module file extensions, a type error on the reconciliation tuple and a positive arrears fixture with identical previous and revised values.

[Catalog](src/features/saas/controls/catalog.ts) links IDs and the supplied rules to the five policy files. [Fixture checks](tests/p0-catalog.test.mjs) validate a sample and empty input per ID. [Cross-workflow checks](tests/erp-p0.test.mjs) exercise approvals, ledger and reversal controls, negative scenarios, stock and equipment gates. [Browser checks](tests/p0-browser.py) exercise all 93 mobile forms, one independent owner-to-HR decision and a second company. These tests do not certify all A/B/C cases from the reference repository.

| ID | Workflow | Rule source |
|---|---|---|
| M01.01 | Tenant provisioning | [Platform](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Platform/Tenant-provisioning.md) |
| M01.02 | Module entitlements | [Platform](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Platform/Module-entitlements.md) |
| M01.03 | Support access | [Platform](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Platform/Support-access.md) |
| M01.04 | Suspension and exit | [Platform](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Platform/Suspension-and-exit.md) |
| M01.05 | Configuration releases and rollback | [Platform](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Platform/Configuration-releases-and-rollback.md) |
| M02.01 | Federation and sign-in | [Identity](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Identity/Federation-and-sign-in.md) |
| M02.02 | Memberships | [Identity](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Identity/Memberships.md) |
| M02.03 | Roles and grants | [Identity](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Identity/Roles-and-grants.md) |
| M02.04 | Role assignments | [Identity](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Identity/Role-assignments.md) |
| M02.05 | Devices and sessions | [Identity](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Identity/Devices-and-sessions.md) |
| M02.06 | Service accounts | [Identity](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Identity/Service-accounts.md) |
| M02.07 | Access recertification | [Identity](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Identity/Access-recertification.md) |
| M04.01 | Approval policies | [Workflow](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Workflow/Approval-policies.md) |
| M04.02 | Approval inbox | [Workflow](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Workflow/Approval-inbox.md) |
| M04.03 | Delegation | [Workflow](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Workflow/Delegation.md) |
| M04.04 | Escalations and reminders | [Workflow](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Workflow/Escalations-and-reminders.md) |
| M04.05 | Exception handling and substitutes | [Workflow](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Workflow/Exception-handling-and-substitutes.md) |
| M08.01 | Chart of accounts | [Accounts](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Accounts/Chart-of-accounts.md) |
| M08.02 | Journals and reversals | [Accounts](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Accounts/Journals-and-reversals.md) |
| M08.03 | Receivables | [Accounts](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Accounts/Receivables.md) |
| M08.04 | Payables | [Accounts](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Accounts/Payables.md) |
| M08.05 | Accruals and prepayments | [Accounts](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Accounts/Accruals-and-prepayments.md) |
| M08.06 | Currency revaluation | [Accounts](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Accounts/Currency-revaluation.md) |
| M08.07 | Intercompany and consolidation | [Accounts](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Accounts/Intercompany-and-consolidation.md) |
| M08.08 | Period close and statements | [Accounts](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Accounts/Period-close-and-statements.md) |
| M08.09 | Collections and payment promises | [Accounts](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Accounts/Collections-and-payment-promises.md) |
| M08.10 | Impairment and write-offs | [Accounts](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Accounts/Impairment-and-write-offs.md) |
| M08.11 | Revenue recognition schedules | [Accounts](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Accounts/Revenue-recognition-schedules.md) |
| M08.12 | Cost allocation and overheads | [Accounts](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Accounts/Cost-allocation-and-overheads.md) |
| M09.01 | Registrations and tax rules | [Tax](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Tax/Registrations-and-tax-rules.md) |
| M09.02 | VAT and invoice validation | [Tax](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Tax/VAT-and-invoice-validation.md) |
| M09.03 | SSCL assessment | [Tax](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Tax/SSCL-assessment.md) |
| M09.04 | Withholding and certificates | [Tax](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Tax/Withholding-and-certificates.md) |
| M09.05 | Income tax workpapers | [Tax](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Tax/Income-tax-workpapers.md) |
| M09.06 | Returns and payments | [Tax](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Tax/Returns-and-payments.md) |
| M09.07 | Tax exceptions and amendments | [Tax](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Tax/Tax-exceptions-and-amendments.md) |
| M10.01 | Bank accounts and beneficiaries | [Treasury](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Treasury/Bank-accounts-and-beneficiaries.md) |
| M10.02 | Cashbooks and petty cash | [Treasury](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Treasury/Cashbooks-and-petty-cash.md) |
| M10.03 | Payment batches | [Treasury](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Treasury/Payment-batches.md) |
| M10.04 | Transfers and cheques | [Treasury](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Treasury/Transfers-and-cheques.md) |
| M10.05 | Bank reconciliation | [Treasury](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Treasury/Bank-reconciliation.md) |
| M10.06 | Loans and financing | [Treasury](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Treasury/Loans-and-financing.md) |
| M10.07 | Cash forecasts | [Treasury](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Treasury/Cash-forecasts.md) |
| M10.08 | Customer receipts and unapplied cash | [Treasury](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Treasury/Customer-receipts-and-unapplied-cash.md) |
| M10.09 | Bank guarantees | [Treasury](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Treasury/Bank-guarantees.md) |
| M16.01 | Salary structures | [Payroll](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Payroll/Salary-structures.md) |
| M16.02 | Loans and deductions | [Payroll](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Payroll/Loans-and-deductions.md) |
| M16.03 | Variable pay and arrears | [Payroll](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Payroll/Variable-pay-and-arrears.md) |
| M16.04 | APIT | [Payroll](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Payroll/APIT.md) |
| M16.05 | EPF and ETF | [Payroll](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Payroll/EPF-and-ETF.md) |
| M16.06 | Payroll processing | [Payroll](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Payroll/Payroll-processing.md) |
| M16.07 | Payslips and disbursement | [Payroll](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Payroll/Payslips-and-disbursement.md) |
| M16.08 | Final pay and gratuity | [Payroll](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Payroll/Final-pay-and-gratuity.md) |
| M16.09 | Statutory remittances | [Payroll](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Payroll/Statutory-remittances.md) |
| M16.10 | Annual reconciliation and employee statements | [Payroll](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Payroll/Annual-reconciliation-and-employee-statements.md) |
| M22.01 | Lots serials and expiry | [Inventory](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Inventory/Lots-serials-and-expiry.md) |
| M22.02 | Stock ledger | [Inventory](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Inventory/Stock-ledger.md) |
| M22.03 | Reservations | [Inventory](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Inventory/Reservations.md) |
| M22.04 | Transfers and transit | [Inventory](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Inventory/Transfers-and-transit.md) |
| M22.05 | Costing and valuation | [Inventory](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Inventory/Costing-and-valuation.md) |
| M22.06 | Physical counts | [Inventory](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Inventory/Physical-counts.md) |
| M22.07 | Replenishment | [Inventory](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Inventory/Replenishment.md) |
| M22.08 | Consignment ownership | [Inventory](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Inventory/Consignment-ownership.md) |
| M22.09 | Kits and bundles | [Inventory](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Inventory/Kits-and-bundles.md) |
| M24.01 | Vehicle register | [Transport](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Transport/Vehicle-register.md) |
| M24.02 | Driver qualifications | [Transport](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Transport/Driver-qualifications.md) |
| M24.03 | Routes and stops | [Transport](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Transport/Routes-and-stops.md) |
| M24.04 | Trips and load manifests | [Transport](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Transport/Trips-and-load-manifests.md) |
| M24.05 | Proof of delivery | [Transport](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Transport/Proof-of-delivery.md) |
| M24.06 | Fuel and operating costs | [Transport](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Transport/Fuel-and-operating-costs.md) |
| M24.07 | Cash on delivery | [Transport](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Transport/Cash-on-delivery.md) |
| M24.08 | Carrier freight | [Transport](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Transport/Carrier-freight.md) |
| M24.09 | Accidents and claims | [Transport](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Transport/Accidents-and-claims.md) |
| M24.10 | Freight planning and route capacity | [Transport](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Transport/Freight-planning-and-route-capacity.md) |
| M25.01 | Equipment meters | [Maintenance](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Maintenance/Equipment-meters.md) |
| M25.02 | Preventive schedules | [Maintenance](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Maintenance/Preventive-schedules.md) |
| M25.03 | Breakdowns and downtime | [Maintenance](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Maintenance/Breakdowns-and-downtime.md) |
| M25.04 | Work orders and spares | [Maintenance](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Maintenance/Work-orders-and-spares.md) |
| M25.05 | Shutdown planning | [Maintenance](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Maintenance/Shutdown-planning.md) |
| M31.01 | Risk and controls | [Compliance](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Compliance/Risk-and-controls.md) |
| M31.02 | Policies and obligations | [Compliance](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Compliance/Policies-and-obligations.md) |
| M31.03 | Incidents and safety | [Compliance](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Compliance/Incidents-and-safety.md) |
| M31.04 | Audit and findings | [Compliance](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Compliance/Audit-and-findings.md) |
| M31.05 | Privacy requests | [Compliance](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Compliance/Privacy-requests.md) |
| M31.06 | Audit trail and evidence | [Compliance](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Compliance/Audit-trail-and-evidence.md) |
| M31.07 | Business continuity and recovery exercises | [Compliance](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Compliance/Business-continuity-and-recovery-exercises.md) |
| M33.01 | API clients and scopes | [Integrations](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Integrations/API-clients-and-scopes.md) |
| M33.02 | Webhooks and events | [Integrations](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Integrations/Webhooks-and-events.md) |
| M33.03 | CSV imports and mapping | [Integrations](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Integrations/CSV-imports-and-mapping.md) |
| M33.04 | Bank and clock adapters | [Integrations](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Integrations/Bank-and-clock-adapters.md) |
| M33.05 | Retries and reconciliation | [Integrations](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Integrations/Retries-and-reconciliation.md) |
| M33.06 | Transactional outbox | [Integrations](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Integrations/Transactional-outbox.md) |
| M33.07 | Interface version changes | [Integrations](https://github.com/Hasitha3513/ERP-Standard/blob/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98/Integrations/Interface-version-changes.md) |
