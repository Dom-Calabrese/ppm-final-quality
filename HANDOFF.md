# HANDOFF — PPM Final Inspection & Packing (MVP)

ISBA 3720 · Pacific Precision Manufacturing · Functional area: Final Quality, Packing & Shipping
Status: **Step 3 complete — MVP built and tested locally (2026-12-02).** Approved in Step 2 without changes.

---

## 1. MVP in one sentence

A final-quality inspector looks up a production order, picks a finished unit by barcode, records the
**Final Inspection** result (Pass/Fail with defect codes), and a packer then **packs** units that passed.
When every planned unit of an order is packed, the order is marked **Completed**.

Why this MVP:
- It is the core of our functional area (final inspection → pack), and the ERD supports it directly:
  `production_item → operation_activity → inspection → inspection_defect`.
- Production orders, items, routings and routing steps already exist in the database. The step for
  final inspection is **OP-90 "Clamp load and stability testing"** (`requires_inspection = true`), and
  packing is **OP-100 "Packaging and labeling"** — both are on every finished-good routing.
- It needs no schema change. Shipping (carrier, tracking, ship date) is **out of scope** because the ERD
  has no shipment table (see Gaps).

## 2. ppm tables and columns used

| Table | Columns | Read / Write |
|---|---|---|
| production_order | production_order_id, routing_id, quantity_planned, release_date, order_status | Read; **update** order_status → 'Completed' |
| routing | routing_id, item_id, revision_no, routing_status, obsolete_date | Read |
| routing_step | routing_step_id, routing_id, operation_id, sequence_no, requires_inspection | Read |
| operation | operation_id, operation_name, description | Read |
| item | item_id, item_code, item_name | Read |
| production_allocation | production_order_id, sales_order_line_id, allocated_quantity | Read |
| sales_order_line | sales_order_line_id, sales_order_id, quantity_ordered | Read |
| sales_order | sales_order_id, customer_name | Read |
| production_item | production_item_id, production_order_id, barcode | Read (seeded as test data) |
| employee | employee_id, employee_name, role | Read (seeded as test data) |
| defect_code | defect_code, description, category, severity | Read (seeded as test data) |
| operation_activity | activity_id, production_item_id, routing_step_id, employee_id, attempt_no, start_time, end_time, activity_status | **Insert** (OP-90 test, OP-100 pack) |
| inspection | inspection_id, activity_id, inspector_id, inspection_time, result | **Insert** |
| inspection_defect | inspection_id, defect_code | **Insert** (Fail only) |

Not used: bom_component, rework_authorization, correction, item_type (beyond display).

## 3. Screens

### Screen 1 — Production Orders (Find an order)

| UI element | Type | ppm.table.column / calculation | Purpose / business logic |
|---|---|---|---|
| Search box (order # or barcode) | Functional | filters production_order.production_order_id, production_item.barcode | Finds an order directly, or the order a scanned unit belongs to |
| Production Order # | Database | production_order.production_order_id | Identifies the order |
| Item | Database | item.item_code + item.item_name (via routing.item_id) | What is being built |
| Routing Rev | Database | routing.revision_no | Which recipe revision |
| Customer / Sales Order | Database | sales_order.customer_name, sales_order.sales_order_id (via production_allocation → sales_order_line) | Who the units ship to |
| Qty Planned | Database | production_order.quantity_planned | Target units |
| Passed | Derived | count of units whose latest OP-90 inspection.result = 'Pass' | Progress |
| Failed / On hold | Derived | count of units whose latest OP-90 inspection.result = 'Fail' | Quality problems |
| Packed | Derived | count of units with an OP-100 operation_activity, activity_status = 'Completed' | Progress |
| Remaining to pack | Derived | quantity_planned − Packed | Work left |
| Order Status | Database | production_order.order_status | Planned / Completed |
| "Open" button | Functional | — | Goes to Screen 2 for that order |

### Screen 2 — Final Inspection & Packing (one order)

| UI element | Type | ppm.table.column / calculation | Purpose / business logic |
|---|---|---|---|
| Order header (order #, item, rev, customer, qty, status) | Database | as Screen 1 | Context |
| Final inspection step label | Derived | routing_step (highest sequence_no where requires_inspection = true) + operation.operation_name/description | Shows which step is the final inspection (OP-90) |
| Units table: Barcode | Database | production_item.barcode | Unit identity |
| Units table: Status | Derived | Not inspected / Passed – ready to pack / Failed – on hold / Packed, from latest inspection.result and OP-100 activity | Drives which actions are allowed |
| Units table: Inspected by / at | Database | employee.employee_name (inspection.inspector_id), inspection.inspection_time | Traceability |
| Units table: Defects | Database | inspection_defect.defect_code → defect_code.description | Why it failed |
| **Record Final Inspection form** | | | |
| Unit (barcode) select/scan | Functional → Database | production_item.barcode → production_item_id | Must be a unit of this order and "Not inspected" |
| Inspector select | Database | inspection.inspector_id → employee (role = 'Inspector') | Who inspected |
| Result (Pass / Fail radio) | Database | inspection.result | Pass or Fail |
| Defect codes (checkboxes, shown for Fail) | Database | inspection_defect.defect_code → defect_code | Required for Fail; not allowed for Pass |
| "Record inspection" button | Functional | inserts operation_activity (OP-90 step, attempt 1, Completed) + inspection + inspection_defect, in one transaction | Saves the result |
| **Pack unit** | | | |
| Packer select | Database | operation_activity.employee_id → employee (role = 'Packer') | Who packed |
| "Pack" button (per passed unit) | Functional | inserts operation_activity on OP-100 step, activity_status = 'Completed'; may update production_order.order_status | Packs the unit |
| Confirmation / error message area | Functional | — | Announced to screen readers; shown only after the database answers |

## 4. Business rules (enforced in the database, so the app cannot bypass them)

| # | Rule | Where enforced |
|---|---|---|
| BR1 | Only units of a production order whose routing is **Released** (and not obsolete) can be inspected or packed. | DB function |
| BR2 | Final inspection is recorded against the routing's final inspection step (highest-sequence step with requires_inspection = true; OP-90 in our data). | DB function |
| BR3 | The inspector must be an employee with role **Inspector**; the packer must have role **Packer**. | DB function |
| BR4 | Result must be **Pass** or **Fail**. | Existing CHECK on inspection.result + DB function |
| BR5 | **Fail requires at least one defect code; Pass must have none.** | DB function |
| BR6 | A unit can be final-inspected only once. A failed unit goes **on hold**: re-inspection needs a supervisor's rework authorization (attempt_no > 1 requires rework_authorization_id — existing CHECK). Rework is out of MVP scope, so the app blocks it with a clear message. | DB function + existing CHECK |
| BR7 | **A unit can be packed only if its final inspection result is Pass**, and only once. | DB function |
| BR8 | When packed units = quantity_planned, production_order.order_status is set to **'Completed'**. | DB function |
| BR9 | Inspection/packing time is the database server's current time (no back- or future-dating from the browser). | DB function |

## 5. Input validation (in the form, before calling the database)

- Unit, inspector and result are required; the button explains what is missing.
- Barcode search is trimmed and case-insensitive; "no unit found" is shown if it doesn't exist.
- Defect codes required when Fail is selected; hidden and cleared when Pass is selected.
- Buttons are disabled while saving (prevents double-submit).
- Every error is shown next to the field and in an alert region read by screen readers.

## 6. Database setup (done — no table changes; run by the user in Supabase SQL Editor)

Script: `sql/01_setup_final_inspection.sql` (re-runnable).

1. **Test data** (approved): employee 4401 Maria Lopez (Inspector), 4402 James Chen (Inspector),
   4403 Priya Patel (Packer), 4404 Robert Kim (Supervisor); defect codes LOAD-FAIL, DIM-OOT, TORQ-LOW,
   INS-MISS, SURF-SCR; 28 production units, barcodes `PPM-<order>-001…` (one per planned unit).
2. **Read access for the app**: `GRANT USAGE ON SCHEMA ppm` and `GRANT SELECT` on ppm tables/views to
   `anon`, `authenticated`. No INSERT/UPDATE/DELETE grants — the browser cannot write to tables directly
   (verified: a direct insert returns *permission denied*).
3. **Two database functions** (SECURITY DEFINER, EXECUTE granted to anon): `ppm.record_final_inspection(
   p_barcode, p_inspector_id, p_result, p_defect_codes, p_production_order_id)` and `ppm.pack_unit(
   p_barcode, p_packer_id, p_production_order_id)`. They check BR1–BR9 and write in one transaction.
4. **Three read-only views** (security_invoker): `v_routing_key_steps` (final-inspection step and
   packing step per routing), `v_unit_status` (status per unit), `v_order_summary` (progress per order).
5. **Exposing `ppm` to the Data API**: added in Project Settings → Data API → Exposed schemas, but the
   setting did not take effect, so `sql/02_expose_ppm_fallback.sql` sets it directly
   (`alter role authenticator set pgrst.db_schemas = 'public, graphql_public, ppm'`). Undo lines are in the file.

## 7. How the app is built

| Piece | File | Notes |
|---|---|---|
| Supabase connection | `src/supabaseClient.js` | Uses only `VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY`; schema `ppm`; turns DB errors into plain English |
| Screen 1 | `src/pages/OrdersPage.jsx` | Reads `v_order_summary`; search by order # or barcode (`v_unit_status`) |
| Screen 2 | `src/pages/OrderDetailPage.jsx` | Reads `v_order_summary`, `v_unit_status`, `employee`, `defect_code`; calls the two functions |
| Shared UI | `src/lib/ui.jsx`, `src/index.css` | Focus-managed headings, live-region messages, status badges, AA colors |
| Navigation | `src/App.jsx` | `#/` = Screen 1, `#/orders/<id>` = Screen 2; skip link; landmarks |

Confirmation messages appear only after the database returns success; rule violations show the
database's own message in a red alert ("Not saved. …").

Accessibility built in: a `<label>` for every input, `<fieldset>/<legend>` for Pass/Fail and defects,
errors linked with `aria-describedby` + `aria-invalid`, focus moved to the first invalid field,
`role="status"` / `role="alert"` message regions, visible orange focus outline, 44px buttons,
table captions and header scopes, status shown as text (not color only), skip link, heading focus on
screen change.

## 8. Local test results (Step 3, 2026-12-02)

| Test | Result |
|---|---|
| Orders list shows 5 real production orders | Pass |
| Barcode search PPM-4201-003 opens order 4201 | Pass |
| Record Pass for PPM-4201-001 | Pass — saved, status "Passed – ready to pack" |
| Fail without defects is blocked | Pass — red message, nothing saved |
| Fail with LOAD-FAIL for PPM-4201-002 | Pass — saved, "Failed – on hold" |
| Pack failed unit PPM-4201-002 blocked by DB | Pass |
| Pack PPM-4201-001 | Pass — "1 of 7 units are packed" |
| DB after testing | 2 inspections, 3 operation_activity rows (2 OP-90, 1 OP-100) |

API-level checks (public key): all 7 rule violations rejected with code P0001 messages; direct
INSERT into `inspection` refused (permission denied).

## 9. Deployment (Steps 4–5, 2026-12-03)

| Item | Value |
|---|---|
| Source code | https://github.com/Dom-Calabrese/ppm-final-quality (public; `.env` verified absent) |
| Live app | https://ppm-final-quality.vercel.app (Vercel, built from `main`) |
| Vercel env vars | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` only |
| Database | Supabase project "Dom-Calabrese project" (us-east-1), schema `ppm` |
| Live test | PPM-4202-001: Pass by James Chen, packed by Priya Patel (activities 4 and 5) — confirmed in DB |
| Keep-alive | GitHub Action `.github/workflows/keep-supabase-awake.yml` reads one `ppm.production_order` row every 3 days using repo secrets `SUPABASE_URL` / `SUPABASE_ANON_KEY`; manual run succeeded |

Live bundle checked: contains the Supabase project URL; does not contain DATABASE_URL, the DB password or any secret key.

## 10. Gaps and inconsistencies found

| Gap | Impact | How the MVP handles it |
|---|---|---|
| No shipment table (carrier, tracking #, ship date) in the ERD | Shipping cannot be recorded | Out of scope; packing (OP-100) is the last recorded step. Recommend a SHIPMENT entity to the instructor. |
| employee, defect_code, production_item tables were empty | Inspection can't be recorded without them | Seed test data (approved by user) |
| inspection has no notes/measurement columns | Can't store load-test readings or comments | Defect codes carry the reason; recommend notes column |
| No "packed"/"shipped" status on production_item | Unit status must be derived | Derived from operation_activity + inspection |
| All production orders are 'Planned' though they have release dates | Status doesn't reflect reality | Not used as a blocker; BR8 sets 'Completed' |
| FG4-100 has rev A and rev B both Released, neither obsolete | Ambiguous "current" routing | Each production order already names its routing, so the MVP follows that |
| Allocations are smaller than ordered quantities (e.g., line 1: 10 ordered, 7 allocated) | Partial fulfilment of sales orders | Displayed only; not in MVP scope |
| Upstream steps (OP-40…OP-70) have no activity records | Can't enforce "all prior steps done before final inspection" | Not enforced; noted as future rule once other areas record activities |
| operation_activity needs an employee; the ERD doesn't separate "tester" from "inspector" for OP-90 | Who "performed" the OP-90 activity | The inspector is recorded as both activity employee and inspection inspector |
| The public anon key lets anyone with the URL use the app (no login) | Acceptable for class demo only | Writes go only through rule-checking functions; no delete possible |
| Supabase "Exposed schemas" dashboard setting did not reach the API | App got "Invalid schema: ppm" | Set via SQL on the `authenticator` role (`sql/02_expose_ppm_fallback.sql`) |
| No way to undo a mistaken inspection in the MVP | A wrong result stays recorded | The ERD's CORRECTION table supports this; future feature |
