# FleetOps implementation register

React frontend only. Open **FleetOps → Search** as Administrator and enter the ID or feature name. The location column gives the hash route after the FleetOps entry path. Entries span shared screens, calculations, workflow actions, local tests and simulations.

The phone, identity, database, telemetry and delivery integrations remain disconnected. The table describes the frontend portion and records the intended production dependency.

| ID | Requirement | Location | Dependency | Working scope |
|---|---|---|---|---|
| A001 | One vehicle and driver register | `#vehicles` | Shared service | Shared FleetOps identities and duplicate detection during CSV staging. No migration from a connected VMS database. |
| A002 | Shared transactions across devices | `#settings` | Shared service | Storage events between tabs on one origin. No replication across devices. |
| A003 | Named accounts for field staff | `#access` | Shared service | Preview profiles. Real authentication awaits backend. |
| A004 | Project and company permissions | `#access` | Shared service | Assign projects to stores and staff. Project filters apply to physical balances, inventory dashboards and CSVs. |
| A005 | Independent approval | `#approvals` | Shared service | View access plus separate post, approve and export grants. Selected review steps require a different profile. |
| A006 | Change history and reversals | `#access` | Shared service | Before/after records and fuel reversal. Local, mutable history. |
| A007 | API coverage and integration tests | `#settings` | Shared service | Browser-side service contract checks. Live backend compatibility remains unverified. |
| A008 | Separate demo and live data | `#settings` | Shared service | Isolated field preview and sandbox. Both run locally. |
| A009 | Compatible, replaceable QR labels | `#review/rotate` | Shared service | Supports FleetOps labels and legacy JSON containing registrationNumber or plate. |
| A010 | Concurrent scan protection | `#field` | Shared service | Local active-run guard, stale tab checks and integration tests. Server concurrency pending. |
| A011 | Offline queue and conflict review | `#field/queue` | Shared service | Offline after page load. Local replay and conflict review only. |
| A012 | Meter photos and exceptions | `#runs` | Shared service | Photos on QR start and end. Review exceptions in Daily control. |
| A013 | Meter replacement history | `#field/meter` | Shared service | Retired readings preserve lifetime distance and service intervals. |
| A014 | Dual KM and engine-hour readings | `#field/timecard` | Shared service | Secondary readings on work cards. Primary vehicle unit determines metered hire. |
| A015 | Working, waiting and idle time | `#field/timecard` | Shared service | One active time split per approved run. Replacements retain the earlier version and correction reason. |
| A016 | Driver mode in three languages | `#field` | Frontend | Trilingual driver actions and primary scan labels. Admin forms remain English. |
| A017 | Missing and open run checklist | `#review/exception` | Shared service | Local workflow and calculations. |
| A018 | Supervisor assignment and cover | `#review/cover` | Shared service | Named acting supervisors receive dated project approvals in this browser. |
| A019 | Approval deadlines and reminders | `#review/cover` | Shared service | Review counts and overdue indicators. Notification delivery simulated. |
| A020 | Exception-first review | `#review/exception` | Frontend | Local workflow and calculations. |
| A021 | Overnight and month-cutoff policy | `#review/period` | Shared service | Start day for runs, issue day for fuel. Review month boundaries before close. |
| A022 | Period lock and controlled reopening | `#review/period` | Shared service | Close a project month across related ledgers. Reopening requires another reviewer and records reconciliation totals. |
| A023 | Signed daily and monthly sheets | `#runs` | Frontend | Printable sheet with signature fields. No identity-backed digital signature. |
| A024 | Daily totals reconciliation | `#review/period` | Shared service | Approved run and hire totals per month. Owner statement checking also under Hire accounts. |
| A025 | Vehicle requests and approval | `#dispatch/request` | Shared service | Local workflow and calculations. |
| A026 | Booking calendar | `#dispatch/booking` | Shared service | Bookings and manual or QR starts share driver eligibility and vehicle checks. |
| A027 | Shift roster and driver eligibility | `#dispatch/shift` | Shared service | Local workflow and calculations. |
| A028 | Dispatch and arrival handover | `#dispatch/handover` | Shared service | Two-step handover with receipt evidence. |
| A029 | Load tickets and site quantities | `#dispatch/load` | Shared service | Local workflow and calculations. |
| A030 | Weighbridge connection | `#dispatch/load` | Device feed | Operator-supplied gross and tare values. Weighbridge feed simulated. |
| A031 | Cost per unit of work | `#dispatch/load` | Frontend | Local workflow and calculations. |
| A032 | Idle-fleet reallocation | `#dispatch/compare` | Shared service | Local workflow and calculations. |
| A033 | Dated hire agreements | `#contracts/contract` | Shared service | Date-based hire rate and fuel policy applied to new runs only. |
| A034 | Minimums and special rates | `#contracts/special` | Shared service | Separate approved adjustments apply to owner settlement, outside base operating chart. |
| A035 | Fuel linked to contract and run | `#energy/voucher` | Shared service | Local workflow and calculations. |
| A036 | Statement approval and disputes | `#portal/dispute` | Shared service | Statement dispute and amount separation. Administrator or accountant resolves. |
| A037 | Payment register and rolling balance | `#contracts/payment` | Shared service | Partial and final settlements require an approved statement and available balance. Advances need a configured monthly owner limit. No money moves. |
| A038 | Invoice matching | `#contracts/statement` | Shared service | Refresh a changed balance and review again before approving the statement. |
| A039 | Owner self-service | `#portal/dispute` | Shared service | Switch to an Owner profile under Access & identity. |
| A040 | Hire versus own comparison | `#finance/scenario` | Frontend | Local workflow and calculations. |
| A041 | Multiple tanks and fuel grades | `#energy/tank` | Shared service | Local workflow and calculations. |
| A042 | Tank dip and day-end variance | `#energy/dip` | Shared service | Book quantity compared to physical measurement. No automatic adjustment. |
| A043 | Tanker receipt verification | `#energy/receipt` | Shared service | Local workflow and calculations. |
| A044 | Tank-to-tank transfers | `#energy/tankMove` | Shared service | Local workflow and calculations. |
| A045 | Pump readings and calibration | `#energy/dip` | Shared service | Local workflow and calculations. |
| A046 | Station vouchers and receipts | `#energy/voucher` | Shared service | Station and owner fills require a receipt. Above-capacity vouchers await independent review before posting. |
| A047 | Fuel valuation and corrections | `#energy/reverse` | Shared service | Weighted cost on extra tanks. Project tank uses manual price. Reverse vouchers before reposting. |
| A048 | Refill forecast | `#energy/tank` | Frontend | 30-day average for original project tanks and seven-day reorder estimate. |
| A049 | KM/L and L/HR baselines | `#energy/voucher` | Frontend | Local workflow and calculations. |
| A050 | Full-to-full consumption | `#energy/voucher` | Shared service | Use voucher fills with full indicator and meter. |
| A051 | Unusual fuel issue review | `#signals/event` | Shared service | Rule flags for repeats, capacity and meter checks. |
| A052 | Live map and last signal | `#boards/Live-tracking` | Device feed | Local sample coordinates and recorded route replay. No vendor map or GPS network. |
| A053 | Geofences and route playback | `#signals/fence` | Device feed | Circular zone on incoming samples. Inspect historical sample sequence. |
| A054 | Engine and odometer feed | `#signals/position` | Device feed | Manual device sample with meter offset. No vehicle connection. |
| A055 | Fuel level sensors | `#signals/position` | Device feed | Flags sudden drops between submitted samples. Verify against fuel records manually. |
| A056 | Driver event review | `#signals/event` | Device feed | Threshold flags and operator review. |
| A057 | Units and pack conversion | `#supply/batch` | Shared service | Local workflow and calculations. |
| A058 | Bins, serials and batches | `#supply/batch` | Shared service | Local workflow and calculations. |
| A059 | Parts compatibility | `#supply/fit` | Shared service | Local workflow and calculations. |
| A060 | Reserve parts against a job | `#supply/reservation` | Shared service | Local workflow and calculations. |
| A061 | Returns and damaged items | `#supply/return` | Shared service | Local workflow and calculations. |
| A062 | Stock counts and adjustments | `#supply/count` | Shared service | Local workflow and calculations. |
| A063 | Transfer in transit | `#supply/shipment` | Shared service | Local workflow and calculations. |
| A064 | Reorder and slow stock | `#supply/reservation` | Frontend | Thirty-day consumption, minimum stock and a fourteen-day replenishment horizon. |
| A065 | Purchase requests | `#supply/pr` | Shared service | Local workflow and calculations. |
| A066 | Quotations and comparisons | `#supply/quote` | Shared service | Local workflow and calculations. |
| A067 | Spending limits | `#supply/limit` | Shared service | Site-level spending threshold with administrator escalation. |
| A068 | Purchase orders | `#supply/order` | Shared service | Local workflow and calculations. |
| A069 | Goods received notes | `#supply/receiptNote` | Shared service | Local workflow and calculations. |
| A070 | Three-way invoice check | `#supply/match` | Shared service | Remaining accepted units exclude supplier returns and earlier matches. Delivery is charged once per order. |
| A071 | Supplier returns and credits | `#supply/vendorReturn` | Shared service | Local workflow and calculations. |
| A072 | Supplier scorecard | `#supply/quote` | Frontend | Local workflow and calculations. |
| A073 | Automatic service due dates | `#workshop/plan` | Shared service | The lifetime meter preserves remaining usage after replacement. Operators schedule work. |
| A074 | Inspection to work order | `#safety/inspection` | Shared service | Local workflow and calculations. |
| A075 | Workshop capacity calendar | `#workshop/bay` | Shared service | Bay and technician time windows. No external calendar. |
| A076 | Job card costing | `#workshop/card` | Shared service | Recalculate parts and external costs at sign-off. Changed totals require review again. |
| A077 | Estimate and overrun approval | `#workshop/card` | Shared service | All costed cards require a second approval, including overruns. |
| A078 | Outside garage workflow | `#workshop/garage` | Shared service | Local workflow and calculations. |
| A079 | Release after inspection | `#safety/inspection` | Shared service | Local workflow and calculations. |
| A080 | Reliability and downtime | `#workshop/rescue` | Frontend | Recorded breakdown intervals and repair time. |
| A081 | Tyre position history | `#workshop/tyre` | Shared service | Local workflow and calculations. |
| A082 | Tyre wear and retreading | `#workshop/tyre` | Shared service | Local workflow and calculations. |
| A083 | Battery lifecycle | `#workshop/component` | Shared service | Local workflow and calculations. |
| A084 | Major component history | `#workshop/component` | Shared service | Local workflow and calculations. |
| A085 | Warranty recovery | `#workshop/warranty` | Shared service | Local workflow and calculations. |
| A086 | Roadside recovery | `#workshop/rescue` | Shared service | Local workflow and calculations. |
| A087 | Repeat repair analysis | `#workshop/card` | Frontend | Local workflow and calculations. |
| A088 | Condition monitoring | `#workshop/condition` | Shared service | Configurable temperature thresholds and oil observations. |
| A089 | Pre-start and end-of-shift checks | `#safety/inspection` | Shared service | Critical defects block new starts. Settings can require a daily pre-start check for each vehicle type. |
| A090 | Document validity at dispatch | `#safety/document` | Shared service | Expired records block dispatch. Super Admin can configure mandatory documents per vehicle type. |
| A091 | Renewal calendar | `#safety/document` | Shared service | Renewal calendar is in-app. |
| A092 | Incident and near-miss file | `#safety/incident` | Shared service | Local workflow and calculations. |
| A093 | Insurance claim tracking | `#safety/claim` | Shared service | Local workflow and calculations. |
| A094 | Driver hours and rest | `#safety/hours` | Shared service | Local workflow and calculations. |
| A095 | Toolbox talks and certification | `#safety/talk` | Shared service | Local workflow and calculations. |
| A096 | Corrective action follow-up | `#safety/action` | Shared service | Local workflow and calculations. |
| A097 | Acquisition register | `#finance/asset` | Shared service | Record company asset terms before calculating asset return. |
| A098 | Depreciation and lease schedules | `#finance/asset` | Shared service | Straight-line depreciation, flat monthly interest and projected instalments. |
| A099 | Separate profitability measures | `#finance/asset` | Frontend | Operating return and operating margin are separate from lifetime asset return. |
| A100 | Total ownership cost | `#finance/asset` | Shared service | Cost model uses selected recorded costs. It is not a statutory financial statement. |
| A101 | Shared cost allocation | `#finance/allocation` | Shared service | Local workflow and calculations. |
| A102 | Replacement scenarios | `#finance/scenario` | Frontend | Local workflow and calculations. |
| A103 | Disposal and resale | `#finance/disposal` | Shared service | Local workflow and calculations. |
| A104 | Payback and utilisation scenarios | `#finance/scenario` | Frontend | Local workflow and calculations. |
| A105 | Budget versus committed and actual | `#finance/budget` | Shared service | Local workflow and calculations. |
| A106 | Internal charge versus external sale | `#finance/cert` | Shared service | Internal/external certificate split. Only external certificates can be invoiced. |
| A107 | Rates by task and customer | `#finance/tariff` | Shared service | Local workflow and calculations. |
| A108 | Client certification of work | `#finance/cert` | Shared service | Local workflow and calculations. |
| A109 | Invoice and credit notes | `#finance/invoice` | Shared service | Local workflow and calculations. |
| A110 | Site expenses and driver advances | `#finance/siteSpend` | Shared service | Local workflow and calculations. |
| A111 | Receipts and outstanding invoices | `#finance/invoice` | Shared service | Local workflow and calculations. |
| A112 | Accounting and payroll export | `#finance/batchExport` | Shared service | CSV for a unique monthly batch. No payroll service connection. |
| A113 | Finish the four empty reports | `#reports/summary` | Frontend | New reports inside FleetOps. Legacy API report URLs remain separate. |
| A114 | Separate project and location reports | `#reports/project` | Frontend | Local workflow and calculations. |
| A115 | Action queues by role | `#boards` | Frontend | Role-filtered navigation and task indicators. |
| A116 | Traceable dashboard totals | `#boards` | Frontend | Source views and filtered ledgers. Some aggregated totals require selecting the corresponding period. |
| A117 | Availability and utilisation | `#boards/Fleet` | Frontend | Local workflow and calculations. |
| A118 | Scheduled reports and alerts | `#reports/delivery` | Shared service | Scheduling, retry and receipt state simulation only. |
| A119 | Validated anomaly detection | `#signals/event` | Shared service | Explainable alert flags and recorded classifications. No deployed ML model. |
| A120 | Breakdown forecasting | `#signals/forecast` | Shared service | Mean failure interval and a holdout comparison. Requires at least three observations. |
| A121 | Spreadsheet import preview | `#settings` | Frontend | Driver CSV only. Register vehicles through Master Plant. No XLSX parsing. |
| A122 | Validated demo restore | `#settings` | Frontend | Preview and confirmation for same-mode JSON restore. |
| A123 | Backup and recovery rehearsal | `#settings` | Shared service | In-memory rehearsal only. No remote backup. |
| A124 | Document and location privacy | `#reports/privacy` | Shared service | Local visibility and export policy demonstration. No server retention service. |
| A125 | Accessible, low-data mobile screens | `#field` | Frontend | Responsive screens, form labels, tab navigation and language choices. Not an accessibility certification. |
| A126 | Pilot and regression scenarios | `#access` | Shared service | Browser pilot with separate profiles and tabs. No physical device pair tested. |
| A127 | Failed transaction monitoring | `#reports/delivery` | Shared service | Offline run queue and report delivery simulation. No server transmission. |
| A128 | Sensor and connection health | `#signals/position` | Shared service | Age and no-signal indicators on sample readings. |

## P1 operations

See the [P1 guide](P1.md) for the six implementation phases, report IDs, routes, assumptions and integration limits.
