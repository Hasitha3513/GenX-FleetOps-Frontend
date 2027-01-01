# Development guide

Use Node 24 and npm from the repository root.

```sh
npm ci
npm run dev:fleetops
npm run check:fleetops
```

Open /fleetops/?preview=super-admin or /fleetops/?preview=hr-manager on the Vite origin. Use synthetic data. The sandbox and field copies use fleetops.lk.v1 and fleetops.lk.field.v1. Use the Settings backup controls before changing a workspace.

VITE_FLEETOPS_MODE defaults to preview. Setting it to live requires VITE_FLEETOPS_API_URL with HTTPS or a local HTTP test host. Point the URL at the API prefix, for example http://localhost:8080/api/v1. Sign in at /fleetops/ with Username.CompanyCode. Live access currently covers membership and business profile refresh. Sign out before changing company. A reload requires a fresh login. Vite variables are public build inputs. Keep tokens out of them.

## Add a change

1. Add a pure rule and an example in the Node suite. Keep explicit .ts extensions on direct Node test imports.
2. Add screen code under the owning feature and export the supported interface from index.ts. Use relative local imports. Feature-private paths must stay inside their feature.
3. Register lazy pages in app/router/pages.ts and connect the route guard in App.tsx. Update the registry, scope rules and navigation for new permissions.
4. Use the shared command callback for writes. Keep direct browser persistence in services/storage and requests in services/api.
5. Test denied and allowed paths, run the browser suite, and document any unsupported cases.
