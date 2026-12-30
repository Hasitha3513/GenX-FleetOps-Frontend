# FleetOps SaaS frontend preview

Run `npm ci` and `npm run dev:fleetops` from the repository root with Node 24. Append `/fleetops/?saas=1` to the Vite origin. The original sandbox and the existing root VMS have separate entry points. The SaaS console uses sample data only. Use an isolated browser profile and a single tab for edits.

## Try the demo

1. Enter `platform` to inspect five company profiles, plans, usage and payments. Select the company in the header before editing its settings. Sign out using the sidebar.
2. Enter `owner@abc`. Choose **Open FleetOps ERP**, create a project, then reload. Return through **Company console**. Open **Data & recovery** to take a snapshot. Restoring a snapshot replaces ERP records and invalidates member sessions. It leaves commercial and identity settings in place.
3. Enter `owner@metro` and check that the new project is absent. Use `director` for an account with memberships at both companies. Select either company and switch in the header. A single active membership resolves automatically.
4. Try `driver@abc`, `hr@abc` or `stores@metro`. The console resolves membership and checks the employee. Use **Open FleetOps ERP** to enter the corresponding operational workspace.
5. For a blank company, use **Companies → New company** as platform admin. Select the draft in the header, save a registration number, record a principal representative and mark the sample document review Verified. Open **Provisioning** to start a 14-day trial. Sign in as `owner@<code>`. Start by creating projects, HR records and Master Plant entries. Configure transfer duties using active company accounts before requesting transfers.

| Company | Login | Initial plant count |
| --- | --- | ---: |
| ABC Construction | owner@abc | 150 |
| Metro Transport | owner@metro | 85 |
| XYZ Engineering | owner@xyz | 65 |
| Green Earth Holdings | owner@green | 120 |
| City Equipment Rentals | owner@city | 200 |

The five registers share fictional examples. Plant numbers are unique within a company. A number can recur in a different company.

## Delivery map

| Phase | Frontend capability |
| --- | --- |
| 01 | Company directory model, isolated browser databases and five samples |
| 02 | Fleet distribution, membership counts, plan value and recent activity |
| 03 | Draft onboarding, registration, contact and commercial profile |
| 04 | Principal, directors, signatory and share checks |
| 05 | Parent and child units from branches to stores and cost centres |
| 06 | Single username entry and membership discovery |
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

## Verification

From the repository root run `npm run check:fleetops` for lint, boundaries, format, Node tests, component tests, type checking and build. With Python Playwright and Chromium installed, run `CHROMIUM=/path/to/chromium bash fleetops/tests/browser-suite.sh`. The suite serves the built files locally and uses disposable browser contexts. The SaaS scenario covers panel navigation, mobile width, recovery, saved project isolation, profile restrictions, switching, support consent and blank trial provisioning.
