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
