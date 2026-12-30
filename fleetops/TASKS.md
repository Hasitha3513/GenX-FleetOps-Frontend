# V11 migration register

| Phase | Outcome |
|---|---|
| 01 Audit | Identified two app entries, 105 baseline tests and the FleetOps preview scope. |
| 02 Risks | Flagged storage overwrite, role drift, incompatible URLs, runtime imports and startup size. |
| 03 Plan | Isolated the work on feature/fleetops-architecture-v11 from b1cb5d8. |
| 04 Foundation | Separated startup, configuration, routes, preferences and storage. |
| 05 Features | Grouped presentation into 12 features with public exports. Split fuel, maintenance and stores. Kept the domain rule registry intact. |
| 06 UI | Applied tokens, focus and motion rules, accessible table scrolling, report sort and visibility. |
| 07 Services | Added typed transport, query factories, session hooks, project validation, static checks and an import graph gate. |
| 08 Verification | Passed npm run check:fleetops and all 11 Chromium test scripts on the built assets. |

## Local results

- Node passed 105 tests and Vitest passed 8. ESLint, Prettier, strict TypeScript and Vite passed. The graph covered 94 source files.
- Both 390 and 1400 pixel screens opened 12 dashboards and 116 workflows. The business scenarios include partial receipts, approvals, HR, identity switching and offline retries.
- Initial axe checks found contrast and focus issues. Rechecks reported zero violations for the configured rules on overview, fuel and projects. Keyboard skip navigation passed.
- A synthetic V10 snapshot opened on V11, retained its stored bytes after reload and rendered the fuel view. Existing locked package versions were preserved.

## Follow-up

- [UNCONFIRMED] Obtain approved REST schemas and authentication decisions before enabling live data. Implement server-side authorization, transaction protection and audit retention there.
- [UNCONFIRMED] Verify screen reader behavior, browser coverage outside Chromium and offline cold starts. Lazy screens need their assets loaded before going offline.
- Incrementally migrate remaining forms and split the remaining shell dialogs as business modules change. Assess the separate VMS root bundle independently.
- No remote publication is part of this local migration.
