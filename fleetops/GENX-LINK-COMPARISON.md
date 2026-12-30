# FleetOps and GenX Link · frontend comparison

## Decision

Use Link's company directory and calendar billing patterns in FleetOps. Keep the FleetOps ledger, employee-based membership and project permissions. The highest-impact defect is that an invoice due date doubles as its identity. Two different due dates can describe the same service, and identical due dates can describe different services.

Compared [GenX Link main](https://github.com/Hasitha3513/Genx-Link-Frontend/tree/8b018c9) and [its standards branch](https://github.com/Hasitha3513/Genx-Link-Frontend/tree/6702103) against [VMS d2f48e8](https://github.com/Hasitha3513/VMS-Fronend/tree/d2f48e8). Link's feature branch changes nine files including generated output. Source and scenarios determine the comparison. No Link build files or customer records are imported.

## Gap register before implementation

FleetOps source paths below start in `fleetops/src/features/saas`.

| Priority | GenX Link evidence | FleetOps baseline | Change for VMS |
|---|---|---|---|
| P0 | billing.js issue, tests/subscription.test.ts | settlement.ts rejects duplicate due dates only | Validate inclusive service dates, reject overlaps within one company, retain historical undated invoices |
| P0 | billing.js extend, applyCoverage | Subscriptions.tsx can shorten expiry. Billing.tsx never extends it | Only settled dated invoices extend contiguous coverage. Preserve holds and independent employee dates. Allow later review of gaps |
| P0 | src/identity/login.ts platform and eligible, app.jsx | Console.tsx tests the platform login string, while tenant sessions already time out | Check platform session shape and age on render and write, invalidate affected member sessions on module edits |
| P1 | billing.js monthly, billing.jsx | Flat monthly or annual price and discount | Optional calendar seat calculation, one cohort of additions, recurring extras, next month estimate, immutable invoice inputs |
| P1 | app.jsx company portal | Companies.tsx has text search and raw member count | Add sector, lifecycle and renewal filters, scoped totals and consistent seat usage |
| Preserve | billing.js payment, settle | VMS supports multiple pending attempts and bank evidence on hold | Keep settlement.ts allocation order, reference checks, excess review and replay protection |
| Preserve | src/identity/Access.tsx, src/platform/Registration.tsx | Employee activation, password change, tenant selection, construction and garage choices | Maintain existing account flows and browser storage keys |

## Product boundaries

Link's modules.txt describes 30 commercial modules. The common concerns are company and branch setup, identity, policy, stock, warehouse transfers, procurement, suppliers, finance, staff, transport, assets, dashboards, assistance, audit and configuration. Similar names do not establish full feature parity. FleetOps uses project stores, supplier hire records, vehicle permissions, QR running charts, plant IDs and fuel approvals. Importing Link's sales and marketplace records into those workflows would change their meaning.

| Further work | Why it remains separate |
|---|---|
| Retail POS, online shop, wholesale, private B2B, ecosystem approvals, products, CRM, loyalty, manufacturing, franchise, promotions and consumer returns | These require sales and channel decisions beyond the current fleet product. See Link modules.txt, commerce.jsx, trade.js and src/ecosystem |
| Automated seat history, multiple addition cohorts, tax, independent provider roles and payment webhooks | Manual preview inputs cannot verify an actual bill or transfer money |
| Cross-device access, scheduled renewals, transactional posting, enforceable authentication and audit | Require backend services. This branch remains browser-only |

## Acceptance examples

1. Filter one industry, select suspended companies, then show renewals due within 30 days. Summary counts should keep the industry scope when the lifecycle filter changes.
2. Choose February 2028. Ten seats at LKR 1,000, two additions for 15 days and LKR 1,500 recurring extras give LKR 12,534.48. The next full month is LKR 13,500. Change the rate after issue and check the saved invoice.
3. Issue a second invoice overlapping the last day of an existing period. Reject it even with a different due date. Another company can use the same dates.
4. Settle a later month before the adjacent month. The unpaid interval must stay uncovered. Settle the missing month and check both periods. An unresolved attempt or a zero statement must never grant coverage.

## Implementation notes

In the platform console open **Companies**. The search and industry selection set the totals, then **Company status** filters rows. Due soon includes today through day 30 in Colombo, including suspended companies. Drafts and archives are excluded from that queue.

Open **Invoices & payments**. Flat fees use a service start plus a calendar month or year. Use **Monthly seats and add-ons** instead for a calendar month. The initial count includes reserved seats, so verify it against the actual billable count. The monthly rate is a manual LKR input. Additions use a single day count. The charge is rounded once to cents for the entire additional seat line. The forecast includes every added seat for the next full month. Existing invoices retain their recorded company, plan, dates, rate and amounts.

New periods include both endpoints. A historical invoice without dates keeps its due-date check and cannot grant new coverage. Review old records manually before issuing a dated replacement. A zero statement occupies its period and grants no access. Pending provider outcomes still hold bank evidence. After settlement, an adjacent paid period can extend the renewal date. A later period separated by a gap waits for the intervening payment. If its service has since started, the platform operator can use **Apply paid coverage**. Suspensions, archives, read-only holds and explicit individual end dates remain independent. Unlike Link, FleetOps does not infer a manager's employment expiry from a matching subscription date.

The operator preview expires after two hours. Module entitlement changes invalidate sessions on affected plans. Browser storage remains editable by the browser user. A simulated platform account cannot provide server-side authorization.

| Code | Purpose |
|---|---|
| [Companies](src/features/saas/Companies.tsx), [coverage](src/features/saas/coverage.ts) | Directory scope, calendar periods and coverage calculation |
| [Billing](src/features/saas/Billing.tsx), [SeatBilling](src/features/saas/SeatBilling.tsx), [settlement](src/features/saas/settlement.ts) | Quotes, issue, duplicate checks, evidence and paid coverage |
| [Subscriptions](src/features/saas/Subscriptions.tsx), [Console](src/features/saas/Console.tsx), [model](src/features/saas/model.ts) | Renewal limits, session expiry and revalidation |
| [Rules](tests/link.test.mjs), [components](tests/unit/link.test.tsx), [browser](tests/link-browser.py) | Repeatable acceptance checks |

## Module crosswalk

Numbers follow [Link modules.txt](https://github.com/Hasitha3513/Genx-Link-Frontend/blob/6702103c4d34dc7c4eb140c1ab6a6f49bb14c32e/modules.txt). Entries identify the closest code to inspect, not a claim that every feature in either register is implemented. **Changed** denotes a relevant edit in this branch. **Retain** means the existing fleet workflow stays in place. **Separate** means the commercial workflow is outside this change.

| # | Link area | FleetOps counterpart or gap | Decision |
|---|---|---|---|
| 01 | Company management | Companies.tsx and Business.tsx, directory scope and renewal queue | Changed |
| 02 | Branch and outlet | Units.tsx and projects handle organization and sites. Retail tills have no site equivalent | Retain |
| 03 | User and identity | Accounts.tsx, model.ts and Console.tsx. Operator session checks | Changed |
| 04 | RBAC and ABAC | policy.ts and enterprise/access.ts. Revalidate after plan module edits | Changed |
| 05 | Business ecosystem | modes.ts controls fleet pages. Link channel eligibility would need buyer and seller evidence | Separate |
| 06 | Products | Parts and plant catalogues have no retail price book | Separate |
| 07 | Inventory | stores, enterprise/supply.ts and lots.ts. Evaluate reservation expiry separately if sales are introduced | Retain |
| 08 | Warehouses | Project transfers in enterprise/exchange.ts. Preserve approval and partial receipt history | Retain |
| 09 | Procurement | enterprise/procurement.ts. Supplier orders should remain company-scoped | Retain |
| 10 | Suppliers | features/suppliers. Hire owners and spare parts vendors share an identity | Retain |
| 11 | Wholesale | No wholesale order import into fleet procurement | Separate |
| 12 | Retail sales | Fleet receipts do not represent sales orders | Separate |
| 13 | POS | Cashier shifts and tender reconciliation would require a sales ledger | Separate |
| 14 | E-commerce | No catalogue publishing or checkout in fleet SaaS | Separate |
| 15 | Private B2B | Link trade.js and partner portals require company consent and channel eligibility | Separate |
| 16 | Customers and CRM | Garage customer records do not cover the sales pipeline | Retain |
| 17 | Loyalty | No reward liability posted to fleet invoices | Separate |
| 18 | Manufacturing | Maintenance work orders differ from bills of materials and production yields | Separate |
| 19 | Finance and accounting | Billing.tsx adds subscription quotes. Company accounting remains separate | Changed |
| 20 | Banking and payments | settlement.ts links final settlement to paid coverage. No bank connection | Changed |
| 21 | HR and payroll | features/hr and enterprise/people.ts. Independent employee dates remain authoritative | Retain |
| 22 | Transport | features/running and enterprise/dispatchOps.ts. Preserve QR and next-day approval | Retain |
| 23 | Vehicles and assets | features/plant and enterprise/assetRegister.ts. Preserve plant IDs and configurable asset inclusion | Retain |
| 24 | Franchise | A project does not imply a franchise contract or royalty schedule | Separate |
| 25 | Marketing | No campaign or promotion catalogue imported | Separate |
| 26 | Returns and warranty | Repair workflows stay separate from consumer refunds | Separate |
| 27 | Reporting and BI | Existing boards plus scoped renewal counts and next-month seat estimate | Changed |
| 28 | AI assistant | Assistant.tsx preview. No external AI service connected | Retain |
| 29 | Security and audit | Console session checks and existing event log. Audit storage remains local | Changed |
| 30 | Central settings | Subscriptions.tsx rejects shortening dates and checks module changes | Changed |

## Verification on the feature branch

Both repository gates passed on the integration build. Run `npm run check:fleetops` for static checks, 154 Node tests, 17 UI tests, type checking and the Vite build. Run `CHROMIUM=/path/to/chromium bash fleetops/tests/browser-suite.sh` for 13 browser suites including the mobile Link scenario and responsive checks for 12 dashboards and 117 workflows. Vite reported large output chunks. No backend, live payment, multi-device or cross-browser certification was attempted.
