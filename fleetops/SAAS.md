# FleetOps SaaS frontend preview

See the [GenX Link comparison](GENX-LINK-COMPARISON.md) for directory filters, monthly seat billing and paid coverage rules.

Run `npm ci` and `npm run dev:fleetops` from the repository root with Node 24. Append `/fleetops/?saas=1` to the Vite origin. The original sandbox and the existing root VMS have separate entry points. The SaaS console uses sample data only. Use an isolated browser profile and a single tab for edits.

## Company sign in

Use `Username.CompanyCode`. A username with dots is supported. FleetOps reads the final suffix as the company code and opens that membership directly. For legacy sample accounts only, use the uppercase code as the public demo password. For example, use `owner.ABC` with `ABC`. The separate platform demo uses `platform` with `FLEETOPS`. These values simulate sign-in locally and are public. Never enter real credentials.

Existing internal IDs such as `owner@abc` stay unchanged for historical records. The sign-in form expects the dot format. Sign out before changing identities.

## Manage a business profile

Company administrators can select **Manage business profile** from Overview. Platform administrators can select a business under **Companies**. Use **Edit profile** to update the business details, registration and tax references, registered office, contact, billing details and document expiry. **Save profile** commits the form together. **Cancel** discards edits. Company code and database identity are independent of editable names. Owners, company units, branding and subscription details are linked from the profile. The public demo does not upload documents.

## Try the demo

1. Enter `platform` to inspect company profiles, plans, usage and payments. Select the company in the header before editing its settings. Sign out using the sidebar.
2. Enter `owner.ABC`. Choose **Open FleetOps ERP**, create a project, then reload. Return through **Company console**. Open **Data & recovery** to take a snapshot. Restoring a snapshot replaces ERP records and invalidates member sessions. It leaves commercial and identity settings in place.
3. Enter `owner.METRO` and check that the new project is absent. Use `director.ABC` or `director.METRO` for an account with both memberships. The suffix selects the initial company. Switch from the header and authenticate again for the target company.
4. Try `driver.ABC`, `hr.ABC` or `stores.METRO`. The console resolves membership and checks the employee. Use **Open FleetOps ERP** to enter the corresponding operational workspace.
5. For a blank company, use **Companies → New company** as platform admin. Open the draft from the directory, edit the business profile and save a registration number, record a principal representative and mark the sample document review Verified. Open **Provisioning** to start a 14-day trial. Sign in with the admin username chosen at registration plus `.<CODE>` and replace the temporary password. Start by creating projects, HR records and Master Plant entries. Configure transfer duties using active company accounts before requesting transfers.

| Company | Login | Initial plant count |
| --- | --- | ---: |
| ABC Construction | owner.ABC | 150 |
| Metro Transport | owner.METRO | 85 |
| XYZ Engineering | owner.XYZ | 65 |
| Green Earth Holdings | owner.GREEN | 120 |
| City Equipment Rentals | owner.CITY | 200 |

These five registers share fictional examples. Plant numbers are unique within a company. A number can recur in a different company.

## Delivery map

| Phase | Frontend capability |
| --- | --- |
| 01 | Company directory model, isolated browser databases and five samples |
| 02 | Fleet distribution, membership counts, plan value and recent activity |
| 03 | Draft onboarding, registration, contact and commercial profile |
| 04 | Principal, directors, signatory and share checks |
| 05 | Parent and child units from branches to stores and cost centres |
| 06 | Company-qualified username and active membership check |
| 07 | Multi-company selection and context switching |
| 08 | Employee-linked usernames and account activation |
| 09 | Company role templates, custom roles and workspace actions |
| 10 | Project scope, access expiry and approval ceiling simulator |
| 11 | Plan editor, seat and plant caps, renewals, grace and suspension |
| 12 | Purchased modules, company overrides and effective workspace list |
| 13 | Monthly or annual invoice, discount and payment reference |
| 14 | Local approval requests, monetary escalation and independent reviewers |
| 15 | Provisioning checklist, blank local register and trial |
| 16 | Size estimate, one recovery point and revision checks |
| 17 | Session lifetime, member revocation and directory change history |
| 18 | Ticket, owner consent, 30-minute diagnostic summary and revocation |
| 19 | Local inbox, per-recipient notices, email and SMS previews |
| 20 | Display name, accent, footer and domain preview |
| 21 | Company ERP routing, HR status, role grants and local persistence |
| 22 | Plan filter, recurring value, payments, overdue balances and usage bars |
| 23 | Rule-based assistant, low-tank threshold and daily deduplication after ERP saves |
| 24 | Cross-company checks, lifecycle tests, browser regression and this guide |

## Boundaries

The shared localStorage key `fleetops.platform.v1` contains the directory, memberships, commercial records, support, notices and approval requests. Each company’s ERP register lives in IndexedDB under `fleetops.company.<id>`, created on first use or provisioning. The current session is in sessionStorage. Browser storage can be inspected, altered or erased by a user of the same browser. Directory and ERP saves use separate transactions. Keep real customer data out of this preview.

The login simulates identity. Frontend route checks, role filters and project restrictions demonstrate intended behaviour. Financial approval ceilings apply to console requests. Existing ERP operations retain their own approval logic. A console approval does not post a payment, stock movement or fuel issue. Organizational units are planning records and do not create operational projects or stores. Diagnostic access exposes a summary only.

Backend work remains on hold. Production needs authenticated identity, server-enforced policies, isolated company databases, durable backups and audit, concurrency control and provider integrations. No payments, messages, domain changes, remote provisioning or model calls leave the preview. The assistant uses keyword matching and explicit rules. Automated checks run on ERP saves while the app is open.

## Applying SAAS-Standards to FleetOps

Reference [GenX SaaS architecture, Revision 9](https://github.com/Hasitha3513/SAAS-Standards/tree/60d5cc9/GenX-SaaS-Architecture/Saas). The following scenarios exercise a subset of the contracts in browser storage.

| Reference | How to verify | Expected result |
| --- | --- | --- |
| 16 · R901, 41 · membership | Invite an active HR employee with a temporary password. Change it on first sign-in. Return to the company console as administrator and activate the accepted member. | Acceptance alone grants no operational access. A seven-day demo seat hold expires independently of the invitation. Activation rechecks plan capacity. |
| 41 · company scope | Switch from director.ABC to director.METRO. Cancel or enter an invalid password. | No Metro session is granted. A valid target sign-in loads that company's register. |
| 16 · R903, 47 · reconciliation, 52 · FX21 | As platform operator, issue an LKR 100 invoice using a matching sample plan. Record an unknown debit of 60 and a verified deposit of 50. | The deposit stays held and electronic availability is zero. On failure, 50 remains due. On success, 10 needs excess review. The original reference cannot be posted twice on that provider account. |

The platform operator simulates finance work in **Invoices & payments**. Only enter evidence for an already-dispatched attempt. There is no payment provider, automatic refund, independent finance approval or server-side locking. Use a single tab. Separate operator identities, durable audit, database isolation and enforcement remain backend work.

For the Senura sample use the company welcome screen and **Forgot password** flow if the initial password has changed. A recovery request reaches the platform console in the same browser profile. Export an encrypted backup before clearing site storage and retain its passphrase separately.

## Verification

From the repository root run `npm run check:fleetops` for lint, boundaries, format, Node tests, component tests, type checking and build. With Python Playwright and Chromium installed, run `CHROMIUM=/path/to/chromium bash fleetops/tests/browser-suite.sh`. The suite serves the built files locally and uses disposable browser contexts. The SaaS scenario covers panel navigation, mobile width, recovery, saved project isolation, profile restrictions, switching, support consent and blank trial provisioning.

### Revision 9 verification notes

The VMS integration passed 149 Node tests and 16 component tests, including billing form submission and the Senura sign-in journey. Lint, dependency boundaries, formatting, TypeScript and the production build passed. Vite still reports large chunks.

Chromium coverage was collected across runs. The first pass exposed an inaccessible chart, a non-focusable scroll region and a test looking for chart controls outside Overview. Those checks passed after correction. A mobile notification covered the generated QR in a screenshot, and a second tab navigated during a profile redirect. The tests now wait for those UI transitions before asserting the decoded label and supervisor action. Both passed individually. The HR dialog check timed out during a rebuild and passed on the stable build. Run browser checks against a completed build. Live identity, payment processing, database recovery and other browser engines remain unverified.
