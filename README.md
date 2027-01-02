# VMS-Frontend (React + MUI)

See the [FE-20 frontend release review](fleetops/FRONTEND_RELEASE_REVIEW.md) for local verification, hosting requirements and pending integration checks.

## FleetOps frontend demo

Install with Node.js 24 and `npm ci` at the repository root. Run `npm run dev:fleetops` to open [FleetOps](http://localhost:5173/fleetops/) directly or use the **Open FleetOps demo** link on the VMS login screen. The existing VMS dashboard links to the same demo.

FleetOps uses its own HTML entry, hash navigation and browser-local sample data. It needs no API or sign-in, and it does not read or modify VMS session data. Use fictional records only. See the [FleetOps guide](fleetops/README.md) for the QR workflow, fuel accounting and ROI assumptions.

Run `npm test` for the FleetOps tests and `npm run build` for its type check and both Vite entries. Serve the whole build at the site root with `npm run preview`. A static host must serve `/fleetops/index.html` for `/fleetops/` before falling back to the existing VMS app.

## Run the existing VMS app
1. `npm install`
2. `npm run dev`
3. If backend auth setup changed, clear browser local storage key `vms_auth` and login again.

Frontend runs on `http://localhost:5173` and proxies `/api` to backend `http://localhost:8080`.

## Features implemented
- Session login/logout with `X-Session-Token`
- Backend uses custom `user_session` table (not `SPRING_SESSION`)
- Protected routing
- Dashboard (effective widgets): `/api/v1/access/dashboard-configs/effective/me`
- Company list with filter/sort fields
- Employee list with company/branch/department and HR filters
- Admin Dashboard Config UI (toggle widget visibility)

## Key pages
- `/login`
- `/`
- `/companies`
- `/employees`
- `/dashboard-config` (admin only)
