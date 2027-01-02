# Verification

From the repository root run the static, unit, component, type and production gates first. The browser runner requires Python Playwright and Chromium. Set CHROMIUM to the executable path when using a custom installation.

```sh
npm run check:fleetops
bash fleetops/tests/browser-suite.sh
```

The browser runner serves the built assets on loopback using port 5194 by default. Override FLEET_PORT when needed. It stops its own preview server at exit.

- ESLint checks unused symbols, duplicate imports, presentation access to infrastructure and API typing. The TypeScript graph check resolves static imports, re-exports and literal dynamic imports. It rejects runtime cycles, private feature imports and shared UI imports of features. These checks cannot prove the absence of duplicate business logic.
- Node tests cover stock, transfers, financial protections, roles, project scoping, plant numbers, HR and legacy paths.
- Vitest and React Testing Library check stale and corrupt storage, project validation, labelled input constraints, tables and API contracts. Contract tests use no external service.
- Playwright exercises role handoffs, project storage, shipment shortages, driver QR, offline runs, report options, responsive screens and language changes. Opening all workflows does not establish full transaction coverage for each one.
- axe-core checks the overview, fuel ledger and project list. Keyboard checks verify skip navigation. Full WCAG 2.2 AA conformance, assistive technology review and cross-browser acceptance remain [UNCONFIRMED].

For migration checks, load a synthetic V10 snapshot on a clean V11 origin, reload, compare stored bytes before a write, then visit Fuel. Never use personal production records as test fixtures.

## FE-01 through FE-10 regression checks

Use Node 24 and the lockfile. The frontend CI workflow installs Python Playwright 1.66.1 and Chromium, then runs the same browser suite against bundled assets. API responses for the VMS report smoke test are synthetic. Keep production credentials and customer records out of these runs.

| Phase and controls | What must stay true | Evidence to rerun |
|---|---|---|
| FE-01 / 9.1, 9.3 | Preserve QR identities, scoped permissions, closed periods, approvals, original VMS reports and sandbox keys | Node tests, browser.py, transfer-browser.py, vms-browser.py |
| FE-02 / 4.2, 5.2, 10.4, 11.4 | Settings restore replaces missing collections, retains snapshot history and appends a restore event. A second tab invalidates an earlier confirmation. | unit/regressions.test.tsx and architecture-browser.py |
| FE-03 / N002, 7.4 | Await save before publishing state, resetting inputs or navigating. A failed project write retains the form. If the record committed but the directory failed, retry only the summary against the saved revision. | saas-browser.py and unit/portable-recovery.test.tsx |
| FE-04 / 6.1, 7.4 | A late VMS read cannot refill invalidated cache. Damaged sessions return to login. Ten VMS routes keep their original view and filters. Embedded preview requires a click. | unit/regressions.test.tsx and vms-browser.py |
| FE-05 / 8.2 | Offline start and finish acknowledge locally once. A changed project, meter or latest state conflicts. Retry respects actor scope. | control.test.mjs and browser.py |
| FE-06 / 7.2, 7.3 | Connection state changes without reloading. Skip navigation and reduced motion still work. A malformed month falls back to the current Colombo month. | browser.py, field.py, accessibility.py and architecture-browser.py |
| FE-07 / 7.5 | Login does not fetch protected routes before sign-in. Compare decoded JavaScript bytes on fresh browser contexts using the same browser and origin settings. | vms-browser.py and browser resource timing |
| FE-08 / 1.3, 4.2 | Retain A001–A128, 117 workflow keys and 12 boards. A121 uses driver CSV. Master Plant owns vehicle registration. | boards.test.mjs, signals.test.mjs and screens.py |
| FE-09 and FE-10 / 10.2, N036 | Check the working revision, CI definition, full production build, browser results and outstanding live release risks. | .github/workflows/frontend.yml and git diff --check |

Local safeguards for Settings imports are 1 MB for CSV and 16 MB for JSON. The separate company backup tool has its own limits. VMS GET requests use a 30-second deadline where AbortSignal.timeout is supported. There is no automatic write retry. These are client defaults, not service-level targets.

Recovery stays browser-local. Preserve an export before replacing any workspace. If the workspace changes while reviewing a backup, review the new records before selecting the file again. If a company summary retry reports a stale revision, reopen the saved workspace and check the existing transaction before doing anything else. These changes require no storage migration or backend configuration change.

## FE-11 · Session recovery and vehicle reports

This phase uses the existing VMS service clients and the FleetOps preview's existing storage keys. It adds no backend endpoints, data migrations or application dependencies.

| Area | Acceptance check | Regression evidence |
|---|---|---|
| Account continuity · 3.1, 7.4 | Switch or sign out in another tab. The previous account's pending ping and logout cannot recreate or discard the current session. Broken company session JSON returns to sign-in. | unit/regressions.test.tsx, vms-browser.py, saas-browser.py |
| Storage · 5.2, 10.4 | Empty saved bytes remain untouched. Removing a workspace in another tab cannot silently seed another demo. Invalid field storage retains the field mode. | unit/ui.test.tsx, architecture-browser.py |
| Report scope · 3.2, 9.3 | Project rows and cards request PROJECT. Location defaults to all base locations. An unmatched company code must stop scoped lookups. Registration joins include the company and vehicle IDs. | vms-browser.py |
| Report accuracy · 7.4, 15.2 | Missing insurance status stays unknown. Expired policies cannot count as valid. Zero and 30 days count as due soon only on valid policies. Running date defaults use Colombo time. | vms-reports.test.mjs, vms-browser.py |
| New report screens · 7.2, 9.3 | Verify dashboard totals, fitness and emission certificates, company vehicle register, zero values, retry after a failed read, pagination and search reset at 390px. | vms-browser.py |

### FE-12 · Data recovery, reporting and performance

- In a disposable company, save a local snapshot. Force the next directory write to fail during both replacement and restore. Reload after each failure and retry. Verify the original selection survives, successful restore advances the live revision and each member epoch once, and a fresh login can edit records. The SaaS browser script covers this sequence. The portable recovery tests cover a missing active key, stale source data and restoring to a fresh company ID.
- The VMS browser script exercises a 390 px viewport, opening and closing navigation, two server pages, a failed request, filtered print output, literal HTML text, CSV across local pages and incomplete register warnings. License and insurance each use 300 synthetic rows. Check numeric order and that only 25 body rows render at once. CSV covers all matches.
- Compare fresh browser contexts on the built vehicle reports dashboard with the same synthetic identity and overview response. Block external requests and sum decoded JavaScript resource sizes after totals appear. Local measurements went from 1,510,863 to 650,805 bytes. These measurements describe one route and exclude compression and latency.
- Run the accessibility script against a loopback preview with FLEET_URL set. FLEET_BROWSER selects chromium, firefox or webkit with a matching Playwright installation. Use CHROMIUM, FIREFOX or WEBKIT to override the executable. Chromium and Firefox checks covered skip navigation, reduced motion, and axe on overview, fuel and projects. The local WebKit runtime lacked libicudata.so.74.

## FE-13 · Company scope, report recovery and vehicle print output

The review covered VMS report routes, the company vehicle QR dialog and the transfer print view. Existing preview storage and approval flows remain separate. Use the same local build and browser commands listed above.

| Finding | Change and evidence |
| --- | --- |
| License and insurance requests ran independently of company lookup. An envelope could appear empty. | Resolve a code to one company, send the ID on every page and reject conflicting fields. The document tests cover plain arrays, content, items, data, ambiguous codes, conflicting rows and incomplete results. |
| Failed or incomplete reports still exposed output actions. | License and insurance disable CSV, print, PDF and preview while unavailable. Retry bypasses the client response cache. Partial results show a warning. Running and location summaries reject declared partial data. |
| A failed vehicle switch left old running data under the new selection. | Clear old results on a filter change, disable unavailable print actions and treat printed values as text. The browser test switches from a successful vehicle to a failing one. |
| Older abnormal detection requests could overwrite a newer selection. | Ignore obsolete list and detail responses. The browser test releases the first response after the new metric result and verifies that the current row remains visible. |
| QR display and print sent the vehicle payload to a remote image service. | Render with the existing local QR library. Decode the on-screen canvas and print copy with jsQR. Compare both against the original synthetic payload. Transfer comments and QR labels print literally. |
| The cross-tab deletion test could delete storage before the second tab finished initial startup. | Wait for both settings views before deletion. Keep the alert and absent-key assertions. The initial run failed and the isolated check passed three consecutive reruns. A fresh tab opened after deletion can still initialize a preview. |

The browser runner includes `report-scope-browser.py` and `vehicle-output-browser.py`. Both intercept the API and use synthetic identities. A separate local Firefox smoke check covered company filtering and CSV downloads for both document reports and decoding the displayed QR. The full automated suite uses Chromium.

### Local verification

- The final run passed 270 Node tests, 23 UI tests, the project lint, formatting, dependency and type checks, and the production build. A separate ESLint check found no undefined variables, duplicate keys, unreachable code or duplicate imports in 19 VMS JavaScript and JSX files.
- The first browser run also reported a shell parsing error after the suite file was edited during execution. The final runner passed shell syntax validation and all 16 Chromium scripts from a fresh start, including 12 boards and 117 registered workflows at both 1400 and 390 pixels. Screen checks establish navigation and rendering coverage. They do not exercise every business rule.
- Existing React Router and chart sizing warnings remain in the UI test output. Verify charts on representative devices.

### Open findings and release impact

| Priority | Remaining work |
| --- | --- |
| High | Confirm the actual report authorization and query contracts when integration resumes. Legacy rows without ID or code rely on the scoped endpoint. A session without either field is blocked unless it explicitly identifies a super administrator. Verify that exception against the role policy. |
| High | Confirm the authorization and scope of the existing prediction rebuild operation. Its mutation contract was left unchanged. Simulated reads cannot establish write authorization. |
| Medium | Registers, license reports and insurance reports follow up to ten confirmed server pages. Larger datasets need a verified paging or export contract. Running and location summaries require a complete result. Abnormal detection pagination still needs verification. |
| Medium | PDF actions currently use the browser print dialog. Test paper layout, physical QR scanning, blocked pop-ups and device-specific behavior before release. |
| Medium | FE-14 added VMS lint coverage. Strict TypeScript checks still cover the FleetOps preview. Hosted CI and WebKit evidence remain outstanding. |

## FE-14 · Frontend quality, form reliability and release checks

The shared CRUD page has 55 importing source files across vehicle management, HR, organization, access and other VMS screens. Four read-only access pages share the history list. These counts describe component usage. The checks below exercise representative paths.

| Failure mode | Expected result and evidence |
| --- | --- |
| Search or refresh receives a click event instead of the current filters | Apply the selected company and entered filters. Return an older search response last. Only the current result may render. See `crud-browser.py` and `unit/vms-crud.test.jsx`. |
| An earlier detail or field lookup completes after a newer selection | Keep the latest selection, manually edited fields and reopened draft. Disable submit while dependent form lookups are pending. |
| Required fields contain only spaces or are hidden | Reject blank visible required entries. Accept zero and skip hidden inputs. Existing normalization still runs. Vehicle category code and name, type name and model name follow their existing required-value mappings. |
| An integer is silently truncated | Enter 2.5 in a whole-number vehicle type or model field. Block submission. Correct the value and verify the original numeric payload. Decimal fields retain their previous behavior. |
| Repeated create, update or delete actions | Keep one mutation in flight. A pending write blocks dialog dismissal and editing. A failed save retains the draft. An edit of ID zero uses PUT. A missing ID must never turn an edit into a create. |
| A successful write is followed by a failed list refresh | Indicate that the record was saved or deleted. Retry list reads only. A failed history search clears the previous rows. |
| Mobile controls become clipped | At 390 px check scrolling, wrapped header actions, filters and the full-width description in the dialog. Tables may scroll inside their container. |

### Verification and boundaries

- Run `npm run lint:vms` for undefined names, duplicate keys and imports, unreachable statements and debugger statements across VMS JavaScript and JSX. This command also runs in `npm run check:fleetops`. The browser globals list uses the existing locked version of `globals` as a direct development dependency.
- The local check passed 270 Node tests, 28 UI tests, the project lint, formatting, architecture and TypeScript gates and the production build. The offline npm clean-install dry run resolved the lockfile in a temporary directory. Both the API and the user identities in browser tests are synthetic.
- All 17 Chromium scripts passed, including screen checks for 12 boards and 117 workflows at 1400 and 390 px. The focused form script also passed a separate rerun with the additional user history case. A separate Firefox smoke test checked the vehicle type form at 390, 768 and 1280 px, including the outgoing payload. The existing React Router and chart sizing warnings still appear in the UI test environment.
- The in-flight lock is local to a mounted form. It cannot establish exactly-once processing after a lost response, a page reload or submissions from separate tabs. Verify those cases with the service owner when integration resumes. Custom forms outside the shared components require separate review. Field requirements and server validation messages still need live contract verification.

## FE-15 · Custom forms, dashboard stability and release audit

The review prioritized QR vehicle work, transfer decisions and supplier changes. The browser tests use synthetic records, intercept the service calls and run against a local production build. The backend and deployment configuration were unchanged.

| Workflow | Failure to reproduce and expected behavior |
| --- | --- |
| QR identity | Provide a dropdown with another vehicle first. The QR workspace uses the loaded record or an exact match. A new QR ID starts a new draft. A mismatched record must not open the forms. |
| Fuel | Supply previous KM and HR values. A blank optional meter stays null, an explicit zero participates in comparison, and a decreasing value blocks submission. A rejected save keeps the draft. A failed reading refresh after a successful save offers a read-only retry. |
| Running log | Double-click day start, then fail the state read. Keep the success message and require a fresh state before offering the next action. Retry only the state read. Verify an end with one optional meter blank. |
| Transfers | Hold a decision response and attempt another decision. Only one write should leave the form. Use the displayed manager comment, accept ID zero and block missing IDs. Clear stale rows on filter changes and failed refresh. Retry list must not replay a decision. |
| Suppliers | Resolve the signed-in company before loading its data. A similar code cannot substitute for an exact match. With ID zero, edit must send an update. Keep errors in the open dialog, preserve the draft and distinguish a saved change from a failed refresh. |
| Dashboard | Use the existing chart heights and a starting size for the responsive performance chart. The Senura test supplies a chart measurement in jsdom and checks that the SVG is present. Both preview routers use the same transition and splat options as VMS. Check actual SVG widths after resizing the browser. |

### Local results

- `npm run check:fleetops` passed on the final code with 270 Node tests and 28 UI tests. The previously observed React Router and Recharts warnings did not recur. Both built HTML entries referenced existing local assets. The build emitted no source maps.
- All 18 Chromium scripts passed in the full run, including the 12 boards and 117 workflow screen checks at 1400 and 390 px. The supplier changes were verified separately on the final build by rerunning `vehicle-actions-browser.py` with the expanded supplier case. Its first supplier fixture also matched the page route. Restricting it to API URLs resolved that test failure.
- Firefox smoke checks covered single submission of QR fuel with one blank meter and chart sizing at 390, 1280 and 390 px. The automated suite continues to use Chromium.

### Remaining findings

- **High priority** — Company vehicle registration, insurance, fitness and emission dialogs still allow dismissal while saving. Several handlers put a successful write and a subsequent list read under one error handler. Test those paths separately before enabling operational use.
- **Integration** — Verify supplier company filtering, first fuel record responses, permission checks for manager decisions and recovery from an ambiguous write result against an authorized service environment. Client locks apply to one mounted page. They cannot guarantee exactly-once processing across devices.
- **Release** — Hosted CI, physical-device behavior and WebKit remain unverified. The earlier WebKit environment lacked libicudata.so.74. A local build does not establish production readiness.

## FE-16 · Company vehicle compliance forms

The original VMS company vehicle profile now uses the same history rows for the summary and the registration, insurance, fitness and emission tabs. The profile prefers an explicitly current record and falls back to a row without a current flag for older data. The Print View button waits for all four histories to load successfully.

Run `fleetops/tests/compliance-browser.py` through the browser suite. Its synthetic API fixtures exercise the following cases.

- Open a previous record and then choose Add. Confirm that policy, inspection and emission fields do not carry over. Change the selected vehicle and verify that Create sends a POST for the new vehicle. Editing keeps the original identity.
- Delay a prefill response across a tab change. Confirm that the old dialog stays closed. Check current-record selection, missing IDs, ID zero, expired registrations and policies, blank identifiers and reversed dates.
- Hold a double-clicked save and try Escape. A rejected write must leave an editable draft and a visible error. After a successful create, update or delete, fail the history request. Retry must only reload history. Check zero CO and a failed emission test in the outgoing payload.

### Local verification and limits

- `npm run check:fleetops` passed with 270 Node tests, 28 UI tests and a production build. The expanded compliance script passed separately. A 390 px Chromium run exercised all four dialogs, including a horizontal overflow check.
- The full Chromium run passed 18 of 19 scripts, including the 12 boards and 117 workflows at 1400 and 390 px. The plant test queried the previous route because both screens share the same search box. It passed separately after waiting for the destination project filter. Firefox at 390 px also passed registration double-click and read-only recovery checks.
- The frontend lock covers one mounted page. An ambiguous network result, server authorization, cross-device concurrency and live API payloads still require integration testing. The separate hired vehicle forms remain in the custom form review for FE-17.

## FE-17 · Hired vehicles, HR and access management

The local VMS browser suite includes `custom-forms-browser.py`. It uses synthetic company, employee, vehicle and access fixtures. All API calls are intercepted. No server changes or live permission assignments are part of this phase.

| Area | Regression coverage |
| --- | --- |
| Hired vehicles | Edit ID zero across all four document types. Reject missing IDs, keep a rejected registration draft, block dismissal during a write, retry a failed history read after success and switch vehicles during a delayed refresh. |
| HR | Change companies during an employee lookup. Ignore late responses and exclude mismatched employee rows. Check missing company or employee context in attendance, advances, payroll, overtime and leave. Reject reversed leave dates and preserve a half-day request. |
| User service access | Clear the previous user's rows immediately. Reject duplicate service IDs and block replacement after a failed read. Treat the string false as denied. Submit all selected services, including hidden selections, exactly once per double-click. |
| Roles and permissions | Verify composite IDs, preserve DENY, reject incomplete assignment scope and retain an inactive role, branch, department and exact expiry in Asia/Colombo. Validate the remaining access dialogs. Delay a role search and verify the newer result remains editable. |
| App users | Check that a synthetic hash is absent from the rendered list and form. Edit and create password inputs start empty and use the password type. The existing request field name is retained. |

### Local verification and limits

- The final `npm run check:fleetops` passed with both lint checks, architecture checks, preview formatting and type checks, 270 Node tests, 28 UI tests and the production build.
- The full Chromium suite passed all 20 scripts, including 12 boards and 117 workflows at 1400 and 390 px. The expanded custom forms script passed separately on the final build after the status and scope checks changed.
- Chromium at 390 px exercised the access matrix and hired vehicle forms. Firefox at 390 px covered filtered access changes, zero IDs and duplicate submission.
- The scope and status checks rely on explicit assignment fields. If list data omits branch or department, the editor requests details. An unverifiable assignment stays closed. Confirm real payloads and server authorization when backend work resumes.
- Browser controls cannot ensure cross-device uniqueness, enforce server permissions or prevent sensitive fields from reaching a client if a service returns them. Review response minimization separately. Physical devices, WebKit and hosted CI remain unverified.

## FE-18 · VMS layout and accessibility

The original VMS shell now provides a keyboard skip link, a named navigation region, active page and expanded section states, and a close button on the mobile drawer. The new tab preference moves into the drawer on small screens. Its previous value is restored and an error announced if saving fails. The inert notification icon was removed. No routes or permission rules changed.

Access management filters wrap to the available width. Employee and vehicle tabs can scroll. The company vehicle profile actions wrap separately from the vehicle selector. Wide data tables retain horizontal scrolling inside named, focusable regions. The shared form moves focus to the invalid control and links the error to it. Login, profile settings and vehicle controls have explicit names. The theme respects both application and operating system reduced motion preferences.

### Local verification

- The final `npm run check:fleetops` passed including 270 Node tests, 28 UI tests and the production build. The full Chromium run passed 19 of 21 scripts including 12 boards and 117 workflows at both sizes. The report tab crashed on the first run. The new accessibility script initially used an incorrect password locator. The corrected test exposed unnamed loading indicators and low contrast on validation errors. Both scripts passed separately on the final build after fixes.
- The original VMS layout audit checked the header, main area and document on 21 routes at 320, 390, 912 and 1280 px. With synthetic empty data, 33 of 84 combinations initially overflowed by more than one pixel. None did after the layout changes. This measurement excludes intentional scrolling within tables and tab bars.
- Run `fleetops/tests/vms-accessibility.py` through the browser suite. It covers tab order, drawer focus return, preference rollback, validation focus, narrow dialogs, profile navigation and axe-core checks using WCAG A and AA tags. Desktop spot checks included Appearance, Security, Preferences and Company Vehicle Profile. The six default primary button gradients had calculated white text contrast of at least 4.88 to 1 at both endpoints.
- Firefox smoke checks covered the skip link, mobile drawer, invalid field focus and User Permissions at all four widths. Automated checks do not establish full WCAG conformance. Screen reader testing, physical devices, WebKit and the live preference service remain unverified.

## FE-19 · VMS performance, session handling and code quality

Company and hired vehicle overviews defer form lookups until the relevant tab or dialog opens. Company Vehicles uses the session company ID first. A code without an ID must match one company before vehicle reads proceed. Retry reloads the page. Hired Vehicles reads its overview again when the user returns after a save.

The shared API client limits the response cache to 100 entries and isolates concurrent readers. Writes detach stale reads. Session pings leave cached lookups intact. Sensitive account endpoints and responses marked no-store bypass retention. Four Excel download services now use the common request and expired-session handling.

Personal preferences are scoped by account and company. The original shared preferences remain untouched. Only an allowed start page carries over because the legacy record has no owner. Users may need to save their personal fields once. Browser storage still holds session data. These client-side checks cannot establish server authorization.

### Local verification

- On fresh Chromium loads with synthetic API responses, initial requests fell from 24 to 3 for Company Vehicles and from 12 to 2 for Hired Vehicles. Counts include the UI preference read. These measurements do not establish production latency.
- `npm run check:fleetops` passed lint, architecture, formatting, 270 Node tests, 37 UI tests, type checking and the production build.
- All 22 Chromium scripts passed before the final company lookup and hired overview fixes. The final build was checked with the session, vehicle output, vehicle actions, compliance, custom form and VMS accessibility scripts. Coverage includes an unmatched company followed by a scoped retry and a refreshed hired overview after saving a registration.
- At FE-19, live service behavior, hosted CI, physical devices and WebKit remained unverified.

## FE-20 · Final frontend audit and release preparation

See the [frontend release review](FRONTEND_RELEASE_REVIEW.md) for the deployment and integration checklists. The shared browser runner now includes the VMS route inventory and administrator controls.

- The first combined Chromium run passed 20 of 24 scripts. Custom forms, P0, SaaS and the route inventory timed out. The route inventory timed out at Dashboard Config at 1280 pixels. All four passed on separate reruns without extending the timeouts. Session, admin console and original VMS report checks also passed again. Treat the timing variance as a CI risk.
- The final `npm run check:fleetops` passed including 270 Node tests, 40 UI tests, lint, architecture, formatting, type checking and production build. After the final dashboard changes, the administrator browser script passed on the rebuilt assets, including Dashboard Config with a paged fixture at 320 and 1280 pixels. The entire browser suite was not repeated on that last build.
- Both entry documents reference existing local assets. The output contained no source maps or environment files. The WebKit launch initially failed on missing ICU libraries. The smoke test passed with the existing local WebKit runtime wrapper. Firefox smoke checks also passed.
- No live VMS requests, hosted CI, real-device tests or deployment were performed. Hosted access controls and durable multi-user workflows remain unverified.

### Remaining release evidence

- VMS report service responses are simulated in Chromium. Confirm actual payload aliases, authorization, company scoping and pagination with the service owner when integration resumes. Registers follow up to ten confirmed zero-based pages per source. If coverage remains partial, search covers loaded rows and the register disables CSV and print.
- Duplicate tabs are a recovery case. Browser storage still cannot guarantee atomic multi-device transactions. An interruption before publication can leave an unreferenced IndexedDB record. Rehearse tab termination, storage eviction and simultaneous edits before operational use.
- Repeat the mobile checks on supported physical devices and non-Chromium browsers. Measure protected-route loading on representative devices and verify hosted CI on the actual review revision. Local checks cannot establish release approval.
