# HANDOFF — PPM Final Inspection & Packing (MVP)

ISBA 3720 · Pacific Precision Manufacturing · Functional area: Final Quality, Packing & Shipping

**Status (12/3/2026):** MVP built, deployed and tested. Architecture: React (Vite) browser app → **Vercel serverless `/api` functions** → Supabase PostgreSQL (`ppm` schema, unchanged from the consolidated ERD).

---

## 1. The MVP in one sentence

A final-quality inspector looks up a production order, picks a finished unit by its barcode, and records the
**Final Inspection** result as Pass or Fail, with defect codes for a Fail. A packer then **packs** the units that passed.
When every planned unit of an order is packed, the order is marked **Completed**.

**Why this MVP:**
- It is the core of our functional area (final inspection, then packing), and the ERD supports it directly:
  `production_item → operation_activity → inspection → inspection_defect`.
- Production orders, items, routings and routing steps already exist in the database. The final inspection step is
  **OP-90 "Clamp load and stability testing"** (`requires_inspection = true`), and packing is
  **OP-100 "Packaging and labeling"**. Both are on every finished-good routing.
- It needs **no schema change**. Shipping (carrier, tracking number, ship date) is out of scope because the ERD
  has no shipment table (see Gaps).

## 2. ppm tables and columns used

| Table | Columns | Read / Write |
|---|---|---|
| production_order | production_order_id, routing_id, quantity_planned, release_date, order_status | Read; **update** order_status → 'Completed' |
| routing | routing_id, item_id, revision_no, routing_status, obsolete_date | Read |
| routing_step | routing_step_id, routing_id, operation_id, sequence_no, requires_inspection | Read |
| operation | operation_id, operation_name, description | Read |
| item | item_id, item_code, item_name | Read |
| production_allocation | production_order_id, sales_order_line_id | Read |
| sales_order_line | sales_order_line_id, sales_order_id | Read |
| sales_order | sales_order_id, customer_name | Read |
| production_item | production_item_id, production_order_id, barcode | Read (added as test data) |
| employee | employee_id, employee_name, role | Read (added as test data) |
| defect_code | defect_code, description, category, severity | Read (added as test data) |
| operation_activity | activity_id, production_item_id, routing_step_id, employee_id, attempt_no, start_time, end_time, activity_status | **Insert** (one row for the OP-90 test, one for the OP-100 pack) |
| inspection | inspection_id, activity_id, inspector_id, inspection_time, result | **Insert** |
| inspection_defect | inspection_id, defect_code | **Insert** (Fail only) |

Not used: bom_component, rework_authorization, correction. item_type is display only.

## 3. Screens and UI-to-ERD mapping

Annotated screenshots of the live app: `docs/annotated/annotated-screen1-production-orders.png` and `docs/annotated/annotated-screen2-inspection-packing.png`. The numbered callouts match the # column in the tables below.

### Screen 1 — Production Orders (find an order)

| # | UI element | Type | ppm.table.column / calculation | Purpose / business logic |
|---|---|---|---|---|
| 1 | Search box (order # or barcode) | Functional | filters production_order.production_order_id, production_item.barcode | Finds an order directly, or the order a scanned unit belongs to |
| 2 | Production Order # | Database | production_order.production_order_id | Identifies the order |
| 3 | Released | Database | production_order.release_date | Release date |
| 4 | Item | Database | item.item_code + item.item_name (via routing.item_id) | What is being built |
| 5 | Routing Rev | Database | routing.revision_no | Which recipe revision |
| 6 | Customer / Sales Order | Database | sales_order.customer_name, sales_order.sales_order_id (via production_allocation → sales_order_line) | Who the units ship to |
| 7 | Planned | Database | production_order.quantity_planned | Target number of units |
| 8 | Passed | Derived | count of units whose latest OP-90 inspection.result = 'Pass' (including packed units) | Progress |
| 9 | Failed | Derived | count of units whose latest OP-90 inspection.result = 'Fail' | Quality problems |
| 10 | Packed | Derived | count of units with an OP-100 operation_activity where activity_status = 'Completed' | Progress |
| 11 | Left to pack | Derived | quantity_planned − Packed | Work remaining |
| 12 | Status | Database | production_order.order_status | Planned / Completed |
| 13 | "Open" button | Functional | — | Goes to Screen 2 for that order |

### Screen 2 — Final Inspection & Packing (one order)

| # | UI element | Type | ppm.table.column / calculation | Purpose / business logic |
|---|---|---|---|---|
| 14 | Order header (order #, item, revision, customer, released, status) | Database | as on Screen 1 | Context |
| 15 | Final inspection step | Derived | routing_step with the highest sequence_no where requires_inspection = true, + operation.operation_name/description | Shows which step is the final inspection (OP-90) |
| 16 | Progress | Derived | packed / passed / failed / not-inspected counts | Progress |
| 17 | Units table: Barcode | Database | production_item.barcode | Unit identity |
| 18 | Units table: Status | Derived | Not inspected / Passed – ready to pack / Failed – on hold / Packed, from the latest inspection.result and the OP-100 activity | Drives which actions are allowed |
| 19 | Units table: Final inspection (result, by, at) | Database | inspection.result, employee.employee_name (inspection.inspector_id), inspection.inspection_time | Traceability |
| 20 | Units table: Defects | Database | inspection_defect.defect_code | Why the unit failed |
| 21 | Units table: Packed (by, at) | Database | employee.employee_name (operation_activity.employee_id), operation_activity.end_time at OP-100 | Traceability |
| 22 | Units table: Inspect / Pack buttons | Functional | — | Fill the barcode into the matching form |
| | **Record final inspection form** | | | |
| 23 | Unit barcode | Functional → Database | production_item.barcode → production_item_id | Must be a unit on this order with no final inspection yet |
| 24 | Inspector | Database | inspection.inspector_id → employee (role = 'Inspector') | Who inspected |
| 25 | Result (Pass / Fail) | Database | inspection.result | Pass or Fail |
| 26 | Defects found (checkboxes, shown for Fail) | Database | inspection_defect.defect_code → defect_code | Required for Fail, not allowed for Pass |
| 27 | "Record inspection" button | Functional | `POST /api/inspections` → inserts operation_activity (OP-90 step, attempt 1, Completed) + inspection + inspection_defect in **one transaction** | Saves the result |
| | **Pack a unit form** | | | |
| 28 | Unit barcode | Functional → Database | production_item.barcode | Must have passed final inspection |
| 29 | Packer | Database | operation_activity.employee_id → employee (role = 'Packer') | Who packed |
| 30 | "Pack unit" button | Functional | `POST /api/pack` → inserts operation_activity at the OP-100 step (Completed); may update production_order.order_status | Packs the unit |
| 31 | Confirmation / error message area | Functional | — | Announced to screen readers; shown only after the server answers |

## 4. Business rules — enforced on the server, so they cannot be bypassed

The browser has **no database access** at all. The only way to save data is through the `/api` functions,
which check every rule inside one database transaction (`api/_lib/rules.js`). The unit's row is locked with
`SELECT … FOR UPDATE`, so two simultaneous requests can't inspect or pack the same unit twice. This was tested on the live site.

| # | Rule | Where enforced |
|---|---|---|
| BR1 | Only units on a production order whose routing is **Released** (and not obsolete) can be inspected or packed. | Server transaction |
| BR2 | Final inspection is recorded at the routing's final inspection step (the highest-sequence step with requires_inspection = true; OP-90 in our data). | Server transaction |
| BR3 | The inspector must be an employee with role **Inspector**, and the packer must have role **Packer**. | Server transaction |
| BR4 | Result must be **Pass** or **Fail**. | Server + the original CHECK constraint on inspection.result |
| BR5 | **A Fail requires at least one defect code; a Pass must have none.** | Form validation + server |
| BR6 | Each unit gets one final inspection. A failed unit goes **on hold**: re-inspection needs a supervisor's rework authorization (attempt_no > 1 requires rework_authorization_id, an original CHECK constraint). Rework is out of MVP scope, so the server blocks it with a clear message. | Server + original CHECK constraint |
| BR7 | **A unit can be packed only if its final inspection result is Pass**, and only once. | Server transaction |
| BR8 | When packed units = quantity_planned, production_order.order_status is set to **'Completed'**. | Server transaction |
| BR9 | Inspection and packing times come from the database server's clock (`now()`). The browser can't back-date or future-date them. | Server transaction |

## 5. Input validation

- **In the form, before anything is sent:** unit, inspector and result are required; barcodes may only contain letters, numbers
  and dashes; Fail requires at least one defect; buttons are disabled while saving, to prevent double submits.
- **On the server, again**, for every request: barcode is text (50 characters maximum), whole-number IDs, Pass or Fail only,
  defect codes must exist, and the unit must belong to the order shown. Bad input gets HTTP 400 with a plain-English message.
- Every error appears next to its field and in an alert region that screen readers announce. Focus moves to the first problem.

## 6. How the app is built

| Piece | File | Notes |
|---|---|---|
| Browser → server calls | `src/api.js` | Calls only `/api/...`; holds no keys or credentials |
| Screen 1 | `src/pages/OrdersPage.jsx` | `GET /api/orders`, `GET /api/units?barcode=` |
| Screen 2 | `src/pages/OrderDetailPage.jsx` | `GET /api/orders/:id`, `POST /api/inspections`, `POST /api/pack` |
| Shared UI / navigation | `src/lib/ui.jsx`, `src/App.jsx`, `src/index.css` | Focus management, live-region messages, status badges, AA colors |
| Serverless endpoints | `api/orders/index.js`, `api/orders/[id].js`, `api/units.js`, `api/inspections.js`, `api/pack.js`, `api/health.js` | Run on Vercel (Node.js) |
| Database connection | `api/_lib/db.js` | `pg` pool (max 2) using the server-only `PPM_DATABASE_URL` (Supabase **transaction pooler**, port 6543); TLS |
| SQL for derived fields | `api/_lib/sql.js` | Final-inspection and packing step lookup, unit status, order summary; parameterized queries only |
| Business rules | `api/_lib/rules.js` | BR1–BR9, one transaction per save, `SELECT … FOR UPDATE` |
| Errors | `api/_lib/http.js` | Rule errors → 400 with message; other errors → generic 500 (logged without data or credentials) |
| Local development | `vite.config.js` | `npm run dev` serves `/api` locally the same way Vercel does |

## 7. Database setup and cleanup (no schema changes remain)

| File | Purpose | Status |
|---|---|---|
| `sql/01_test_data.sql` | Test data: 4 employees, 5 defect codes, 28 unit barcodes | Loaded |
| `sql/02_cleanup_remove_added_objects.sql` | Removes the views, functions, API grants and Data API setting used by the first version | **Run 12/3/2026** |
| `sql/03_demo_verification.sql` | Read-only DBeaver queries for the demo (tables only) | — |
| `sql/04_verify_original_schema.sql` | Proves ppm is the original ERD: 18 tables, 88 columns, 67 constraints, 48 indexes, 0 views, 0 functions, no anon/authenticated access | **All 13 checks OK, 12/3/2026** |

**History:** the first version let the browser call Supabase's Data API with the public key. That needed database functions, views and
grants in `ppm`. Because the instructor requires the ppm schema to stay unmodified, the logic moved into the Vercel `/api` server code
(BR1–BR9 and the messages are unchanged), and every added object was removed. Only data rows, which count as test data, remain.

## 8. Deployment

| Item | Value |
|---|---|
| Source code | https://github.com/Dom-Calabrese/ppm-final-quality (public; `.env` verified absent) |
| Live app | https://ppm-final-quality.vercel.app (Vercel, built from `main`) |
| Vercel environment variable | `PPM_DATABASE_URL` only: server-side, marked Sensitive, never sent to the browser |
| Database | Supabase project "Dom-Calabrese project" (us-east-1), schema `ppm` |
| Supabase Data API | Cannot read ppm (verified: "Invalid schema: ppm") |
| Keep-alive | GitHub Action `.github/workflows/keep-supabase-awake.yml` calls `GET /api/health` every 3 days. It runs one SELECT on ppm.production_order and needs no secrets. Manual run returned HTTP 200 |

## 9. Gaps and inconsistencies found

| Gap | Impact | How the MVP handles it |
|---|---|---|
| No shipment table (carrier, tracking number, ship date) in the ERD | Shipping can't be recorded | Out of scope; packing (OP-100) is the last recorded step. Recommend a SHIPMENT entity to the instructor |
| employee, defect_code and production_item were empty | Inspection can't be recorded without them | Added test data (approved) |
| inspection has no notes or measurement columns | Can't store load-test readings or comments | Defect codes carry the reason; recommend a notes column |
| No "packed" or "shipped" status on production_item | Unit status must be derived | Derived from operation_activity + inspection |
| All production orders are 'Planned' even though they have release dates | Status doesn't reflect reality | Not used as a blocker; BR8 sets 'Completed' |
| FG4-100 has rev A and rev B both Released, neither obsolete | Ambiguous "current" routing | Each production order already names its routing, so the MVP follows that |
| Allocations are smaller than the ordered quantities (e.g., line 1: 10 ordered, 7 allocated) | Partial fulfilment of sales orders | Displayed only; not in MVP scope |
| Upstream steps (OP-40…OP-70) have no activity records | Can't enforce "all earlier steps done before final inspection" | Not enforced; a future rule once other areas record activities |
| The ERD doesn't separate the OP-90 "tester" from the "inspector" | Who performed the OP-90 activity | The inspector is recorded as both the activity employee and the inspector |
| The schema may not be modified (no views or functions) | Derived fields and rules can't live in the database | Implemented in the server code (`api/_lib`) |
| No login: anyone with the URL can use the app | Acceptable for a class demo only | Writes go only through the rule-checking server functions; no delete is possible |
| No way to undo a mistaken inspection in the MVP | A wrong result stays recorded | The ERD's CORRECTION table supports this; a future feature |
