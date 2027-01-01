# Development guide

Use Node 24 and npm from the repository root.

```sh
npm ci
npm run dev:fleetops
npm run check:fleetops
```

Open /fleetops/?preview=super-admin or /fleetops/?preview=hr-manager on the Vite origin. Use synthetic data. The sandbox and field copies use fleetops.lk.v1 and fleetops.lk.field.v1. Use the Settings backup controls before changing a workspace.

Leave both FleetOps variables unset for the existing preview or set only `VITE_FLEETOPS_MODE=preview`. A configured API URL requires `VITE_FLEETOPS_MODE=live`. A missing or invalid live URL or a conflicting mode stops startup. Point `VITE_FLEETOPS_API_URL` at the API prefix using HTTPS or loopback HTTP. Sign in at /fleetops/ with Username.CompanyCode. Live uses the server for membership, directory access, invitations and shared projects. A reload requires fresh sign-in. Keep tokens out of public Vite build inputs.

### BE-11.6 browser verification

Use disposable users and a local Spring backend with an isolated PostgreSQL database. Choose two distinct members of one company who can read the same project and a third member of another company. Use one randomly generated fixture password shared by these three test users only. Serve both builds on separate loopback ports. The live host must forward /api/v1 to Spring and preserve HTTP methods, status codes and X-Session-Token. Keep the preview server running while testing.

```sh
VITE_FLEETOPS_MODE=preview VITE_FLEETOPS_API_URL='' npm run build
VITE_FLEETOPS_MODE=live VITE_FLEETOPS_API_URL=http://127.0.0.1:52469/api/v1 node_modules/.bin/vite build --outDir dist-live-test
```

Set `FLEET_LIVE_URL` and `FLEET_PREVIEW_URL` to the two local /fleetops/ URLs, each ending in a slash. Set `FLEET_FIRST`, `FLEET_SECOND` and `FLEET_OTHER` to the company-qualified usernames. Set `FLEET_PROJECT` to a unique visible project code and supply `FLEET_PASSWORD` privately in the test process environment. With Python Playwright and Chromium installed, run `python3 fleetops/tests/live-isolation.py`. The test signs in against the API, checks a shared project link, disconnects one client, retries and signs out. It also checks preview network traffic and demo storage access. Use the existing CHROMIUM override for a custom browser executable.

## Add a change

1. Add a pure rule and an example in the Node suite. Keep explicit .ts extensions on direct Node test imports.
2. Add screen code under the owning feature and export the supported interface from index.ts. Use relative local imports. Feature-private paths must stay inside their feature.
3. Register lazy pages in app/router/pages.ts and connect the route guard in App.tsx. Update the registry, scope rules and navigation for new permissions.
4. Use the shared command callback for writes. Keep direct browser persistence in services/storage and requests in services/api.
5. Test denied and allowed paths, run the browser suite, and document any unsupported cases.
