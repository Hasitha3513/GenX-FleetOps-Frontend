# FE-20 frontend release review

**Release status — HOLD.** This review covers the local working tree on `feature/fleetops-frontend-hardening` based on `e648f3a`. The base commit alone does not contain these changes. No backend work, deployment or publication was performed.

The last local build passed 270 Node tests and 40 UI tests. The combined Chromium run passed 20 of 24 scripts on its first attempt. The four timeouts passed separately. After the final Dashboard Config changes, the affected admin browser script passed again. Repeat the full suite on the release revision.

## Scope and evidence

| Area | Verified locally | Evidence still needed |
| --- | --- | --- |
| VMS | 85 registered paths rendered at 320 and 1280 CSS pixels with a synthetic administrator. The body, header and main region fit the viewport. All 18 admin-only paths redirected a regular account to the dashboard. | Full workflows with representative records, actual access decisions and company isolation. A route smoke test checks initial rendering only. |
| Forms and reports | Synthetic tests exercise HR and permissions, hired and company vehicles, compliance forms, QR output, approvals, transfers, retry behavior, report filtering and export. | Verify service field aliases, paging and totals. Check long reports, actual print layout and physical QR scans. |
| FleetOps preview | Local data, dashboards, company controls, project and stock workflows, bilingual field checks in Sinhala and Tamil, browser storage recovery and approvals. | Shared accounts, server transactions, synchronization, durable audit and device feeds. The preview cannot be used as a live system. |
| Accessibility | Chromium keyboard, responsive layout and selected axe checks. Firefox and WebKit smoke checks covered the skip link, drawer, focus after invalid input and User Permissions at 320, 390, 912 and 1280 pixels. WebKit used the locally available runtime libraries. | Physical phone and tablet touch, camera, screen reader, zoom and browser printing. Browser engine tests do not certify WCAG conformance or iOS Safari. |

The [feature register](FEATURES.md) lists 128 requirements. It classifies 22 as frontend, 100 as dependent on a shared service and six as dependent on a device feed. These counts describe dependencies, not a completion percentage. The [phase test history](TESTING_STRATEGY.md) includes earlier findings and limitations.

## Changes in this phase

- Admin API Console masks structured credential fields before displaying or copying results. It asks for confirmation before delete, preserves zero IDs, encodes record IDs and reports clipboard failure. Switching resources clears the previous request fields and result to avoid sending them to the wrong resource. The console still accepts administrator-entered request bodies. Do not paste live credentials into it. Server response filtering remains necessary.
- Dashboard Config blocks duplicate writes, confirms deletion, handles zero identifiers and false visibility flags, and lets administrators retry a failed list read without replaying the write. Invalid list data produces an error message instead of crashing the workspace.
- Theme changes stay usable in the current tab if browser storage is unavailable or full. Such changes may be lost on reload.
- The VMS client trims trailing slashes from the configured API base. A successful HTTP status carrying an HTML page now fails as an API routing error. Verify state before repeating a write with an uncertain result.
- The browser suite includes `vms-routes-browser.py` and `vms-admin-browser.py`. Their requests use synthetic fixtures. The delete test intercepts all writes.

## Release build and hosting checks

1. Include the local source helpers, tests and `.github/workflows/frontend.yml` in the reviewed revision. The working tree includes untracked files. Check the exact revision with Node 24, `npm ci`, `npm run check:fleetops`, Python 3.12, Playwright 1.66.1 and `bash fleetops/tests/browser-suite.sh`. Verify hosted CI independently.
2. Serve `dist/` at the origin root. Both HTML entries ship together. Route `/fleetops/` to its own index before applying the VMS history fallback. Revalidate both HTML entries, retain the previous hashed assets during rollout and serve missing assets as errors. Verify a direct reload of `/company-vehicles` and a FleetOps deep link. Decide whether the browser-local demo should be exposed to production users before release.
3. The development proxy targets localhost on port 8080. In a hosted build, route `/api/` to the approved service before any HTML fallback, or set `VITE_API_BASE` to the approved HTTPS origin or gateway prefix at build time. The client appends `/api/v1/…`. Check the configured destination manually. Never put secrets in Vite variables. If using a separate origin, verify preflight, `X-Session-Token`, content type and download filename headers.
4. Keep `VITE_FLEETOPS_MODE=preview` for a demo using fictional records. Live startup deliberately stops pending service integration. Browser-local approvals and audit records are mutable. Rehearse storage eviction, concurrent edits and interruption during restore using disposable data.
5. Verify protected routes with a slow connection and a representative dataset. Test denied browser storage, a stale tab after a release, expired sessions and offline navigation. Verify that a previous frontend artifact can be restored without deleting browser records.

## Backend integration checklist for a later authorized phase

| Area | Acceptance check |
| --- | --- |
| Identity | Test login, ping, logout, expiry, role changes, stale tabs, 401 and 403. Confirm secret fields are absent from API responses and logs. Review the current browser session storage contract with the service owner. |
| Access and scope | Confirm server enforcement for company, project, user permissions, admin actions, manager decisions and prediction rebuilds. Verify ID-only, code-only, ambiguous and missing company scenarios. |
| Data and reports | Verify list envelopes, page numbering, zero IDs, date boundaries, sorting, large exports, empty and partial data. Report registers stop at ten confirmed pages per source. Reconcile totals with the authorized source. |
| Writes | Confirm duplicate prevention, validation errors, concurrent edits, response loss after save, approval separation and retry semantics. Reconcile before replaying an ambiguous write. |
| FleetOps | Establish authoritative identities, synchronization, conflict handling, audit retention, device feeds and notification delivery before enabling live workflows. |
