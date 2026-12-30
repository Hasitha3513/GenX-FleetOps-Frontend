# FleetOps V11 migration scope

The approved V10 baseline is b1cb5d8. The application at /fleetops/ is a browser preview. The VMS application at / has a separate session and release path. This change covers the preview only.

## Acceptance criteria

- Preserve all 128 requirement identifiers and 116 registered workflows, the 12 dashboards and 17 primary menu entries. Continue resolving prior hash links and scoped profiles.
- Keep the master plant register authoritative. A driver retains the HR identity and existing QR. Preserve supplier history, fuel accounting and independent approvals for transfers, leave and monetary entries.
- Read existing sandbox and field workspaces without destructive initialization. Invalid JSON and stale writes must fail visibly. Field mode and sandbox have separate keys.
- Keep preview identities separate from live authentication. Live mode must stop before loading preview modules until the server contract is approved.
- Preserve the established visual language, including the mobile navigation, local-language field controls and report exports. Sort and column preferences affect the visible report only.

The detailed business registers remain in FEATURES.md, P1.md, P2.md, PROJECTS.md and CATALOG.md. Their requirements can share implementation paths. The checks in TESTING_STRATEGY.md describe coverage and its limits.

[UNCONFIRMED] Live API schemas, authentication, retention, cross-device synchronization and statutory payroll decisions require a backend phase.
