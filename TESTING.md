# Functional Testing & Demo — PPM Final Inspection & Packing

- **Deployed app:** https://ppm-final-quality.vercel.app. Vercel hosts the static site and the serverless `/api` functions.
- **Database:** Supabase PostgreSQL, schema `ppm` (the original consolidated ERD, unmodified)
- **Source code:** https://github.com/Dom-Calabrese/ppm-final-quality
- **Test data:** Group 4 production orders 4201–4205, plus test data I added: 4 employees, 5 defect codes, and 28 unit barcodes
- **Test run:** 12/3/2026, on the live site, after moving to the `/api` server version. The transaction tests used order **4205**, so that order 4203 stays clean for the demo.

## 1. Functional test results

The second column gives the test area from assignment B3: **(a)** retrieving records, **(b)** the business transaction, and **(c)** a business rule or validation.

| # | Area | Test | Steps | Expected result | Actual result | Pass/Fail |
|---|---|---|---|---|---|---|
| T1 | (a) | Retrieve production orders | Open the live URL | Table lists the 5 production orders (4201–4205) from `ppm.production_order`, with item, routing revision, customer and progress | 5 rows shown. The first is "4201 · Released Nov 6, 2026 · FG4-100 Pipe Support Clamp · Routing rev A · Pacific Pipeline Systems" | Pass |
| T2 | (a) | Retrieve one order's units | Click **Open** on order 4205 | Order header plus the 5 units from `ppm.production_item`, each with a status | "5 units on production order 4205", all "Not inspected" before testing | Pass |
| T3 | (a) | Find a unit by barcode | Type `PPM-4201-003` in search and press Enter | Opens order 4201 with that unit highlighted and pre-filled | Opened `/#/orders/4201?unit=PPM-4201-003`; row highlighted; barcode pre-filled | Pass |
| T4 | (b) | Record a **Pass** final inspection | Order 4205 → unit PPM-4205-001 → James Chen → Pass → **Record inspection** | Green "Saved … PASSED" message; new `operation_activity` row at OP-90 and new `inspection` row with result Pass | "Saved. Unit PPM-4205-001 PASSED final inspection (inspection #4, by James Chen, Dec 3, 2026, 2:18 PM). It is ready to pack." DB: activity 6 (OP-90), inspection 4 = Pass | Pass |
| T5 | (b) | **Pack** a passed unit, sent **twice at the same moment** | Two simultaneous pack requests for PPM-4205-001 by Priya Patel | Exactly one saves (new OP-100 `operation_activity` row), the other is refused; unit shows "Packed"; "1 of 5 packed" | Request A: saved, activity 8, "units_packed 1 of 5". Request B: "Unit PPM-4205-001 is already packed." UI: Packed, progress "1 of 5 packed" | Pass |
| T6 | (b) | Record a **Fail** with a defect | Unit PPM-4205-002 → James Chen → Fail → tick TORQ-LOW → **Record inspection** | Green "Saved … FAILED"; `inspection` row with result Fail plus an `inspection_defect` row | "Saved. Unit PPM-4205-002 FAILED final inspection (inspection #5 …). Defects: TORQ-LOW. The unit is on hold." | Pass |
| T7 | (c) | Validation: a Fail needs a defect | Unit PPM-4205-004 → Fail with **no** defect ticked → **Record inspection** | Red "Not saved" message, error next to the defects; nothing saved | "Not saved. Please fix the problem…" plus the field error "A failed inspection must list at least one defect." Focus moved to the first defect checkbox; DB row counts unchanged. The server also refuses the same request sent directly to `/api/inspections`: "A failed inspection must list at least one defect code." | Pass |
| T8 | (c) | Rule: a failed unit cannot be packed | Pack PPM-4205-002 | Red message from the server; nothing saved | "Not saved. Unit PPM-4205-002 failed final inspection and cannot be packed." | Pass |
| T9 | (c) | Rule: an uninspected unit cannot be packed | Pack PPM-4205-004 | Red message; nothing saved | "Not saved. Unit PPM-4205-004 has not had a final inspection yet. Only units that passed final inspection can be packed." | Pass |
| T10 | (c) | Rule: no second inspection | Inspect PPM-4205-001 again | Red message; nothing saved | "Not saved. Unit PPM-4205-001 already passed final inspection on Dec 03, 2026 02:18 PM. It cannot be inspected again." | Pass |
| T11 | (c) | Rule: a failed unit is on hold | Inspect PPM-4205-002 again | Red message about rework authorization | "…failed final inspection on Dec 03, 2026 02:18 PM and is on hold. Re-inspection needs a supervisor's rework authorization." | Pass |
| T12 | (c) | Rule: only Inspectors inspect, only Packers pack | Send requests straight to `/api`, bypassing the dropdowns: Priya Patel (a Packer) as inspector; Maria Lopez (an Inspector) as packer | Both refused | "Priya Patel (role: Packer) is not an Inspector…" and "Maria Lopez (role: Inspector) is not a Packer…" | Pass |
| T13 | (c) | Security: no credentials in the browser, and the Supabase Data API cannot read ppm | (1) Download the live site's HTML, JS and CSS and search them; (2) call Supabase's Data API for `ppm.production_order`, `ppm.employee`, and the old view and function | (1) No database URL, password, Supabase URL or key; (2) every request refused | (1) No "supabase", "postgresql://", "pooler", ":6543", "sb_publishable", "apikey", or any real `.env` value in the bundle. (2) All four requests: HTTP 406 "Invalid schema: ppm". The schema check (`sql/04_verify_original_schema.sql`) shows 0 views, 0 functions, and no anon/authenticated privileges | Pass |
| T14 | (c) | Rule + locking: the same inspection sent **twice at the same moment** | Two simultaneous Pass requests for PPM-4205-003 by Maria Lopez | Exactly one saves | A: saved (inspection 6). B: "Unit PPM-4205-003 already passed final inspection…" | Pass |

**Database check for this test run:** row counts went from 5 to 9 activities, 3 to 6 inspections, and 1 to 2 defects. That's exactly the 4 activities, 3 inspections and 1 defect from T4, T5, T6 and T14. None of the blocked attempts (T7–T13) changed anything.

The earlier tests on 12/2–12/3, run on the first version of the app, are kept in the database as test data: PPM-4201-001 (Pass and packed), PPM-4201-002 (Fail, LOAD-FAIL), and PPM-4202-001 (Pass and packed).

## 2. Verifying in DBeaver

The file `sql/03_demo_verification.sql` contains SELECT queries only, using the original tables:

| Query | Shows |
|---|---|
| Q1 | Every unit on order 4203, with status, inspection result and inspector, and packer |
| Q2 | The 10 newest **raw** `operation_activity` rows, joined to the routing step (OP-90/OP-100), the employee and `inspection.result` |
| Q3 | Row counts for `operation_activity`, `inspection` and `inspection_defect`, plus the status of order 4203 |
| Q4 | Every recorded defect (`inspection_defect` → `defect_code`) |
| Q5 | Progress per order (the same numbers as Screen 1) |

**Before the demo** (state on 12/3): Q1 shows all 8 units of order 4203 as *Not inspected*. Q3 shows **9** activity rows, **6** inspection rows and **2** defect rows.

**After you Pass and Pack PPM-4203-001:**
- Q1 shows PPM-4203-001 as *Packed*.
- Q2 shows 2 new rows at the top: an OP-90 row with result Pass, and an OP-100 row.
- Q3 shows **11** activity rows and **7** inspection rows.

**After a blocked attempt:** the Q3 counts are **unchanged**. That's the proof that nothing was saved.

If you practise on another order first, the counts will be higher. What matters is the difference between before and after.

---

## 3. Demo narration script (about 4½ minutes)

**Before you hit record:**
- [ ] Close every tab except these: your Vercel project page (the **Overview** tab), https://ppm-final-quality.vercel.app, and DBeaver with `sql/03_demo_verification.sql` open.
- [ ] In DBeaver, have the editor open, **not** the connection settings window.
- [ ] Turn on Windows **Do Not Disturb**.
- [ ] Zoom the browser to 110–125% (Ctrl and +).
- [ ] Don't practise on order **4203**. Use 4204 if you want a rehearsal.

### 0:00 – 0:20 · Introduction
> "Hi, I'm Dom Calabrese. This is my ISBA 3720 application for Pacific Precision Manufacturing, in the Final Quality, Packing and Shipping area. An inspector records the final inspection of finished pipe clamps as Pass or Fail, and a packer packs only the units that passed. The app runs on Vercel and uses my own Supabase PostgreSQL database in the ppm schema."

### 0:20 – 0:55 · Deployment in Vercel
*Show the Vercel project Overview page: the production deployment, "Ready" status, and domain.*
> "Here's my Vercel project, deployed from my GitHub repository ppm-final-quality on the main branch. The status is Ready, and the production URL is ppm-final-quality.vercel.app. Vercel hosts two parts: the web pages, and small server functions under /api. The browser only talks to those server functions. The database connection is a server-only setting, so no database password or key is ever sent to the browser or stored in the repository. And the ppm schema itself is unmodified. All the business logic runs in the server code."

**Do NOT open Settings → Environment Variables, and never click the eye icon on any value.**

### 0:55 – 1:30 · Retrieve data
*Click the domain to open the live site.*
> "This is the live application. Screen 1 reads the production orders from my database: orders 4201 through 4205, with the item, routing revision, customer from the linked sales order, and progress. None of this is hard-coded."

*Type `PPM-4203-001` in the search box and press Enter.*
> "I can search by order number or scan a unit barcode. This opens production order 4203, a Pipe Support Clamp on routing revision B for Western Industrial Piping. The final inspection step comes from the routing: OP-90, clamp load and stability testing. All 8 units are not inspected yet."

### 1:30 – 1:55 · DBeaver "before"
*Switch to DBeaver and run Q1 and Q3.*
> "Before I record anything, here's the database in DBeaver. Q1 shows all 8 units of order 4203 are not inspected. Q3 shows 9 activity rows and 6 inspection rows."

### 1:55 – 2:50 · The business transaction
*Back in the browser. Click **Inspect** on PPM-4203-001, choose Maria Lopez, choose Pass, then click **Record inspection**.*
> "I'll record the final inspection for unit 001. The inspector is Maria Lopez, and the result is Pass. When I save, the server checks the business rules and writes an operation activity for the OP-90 step and an inspection record, in a single database transaction. It also locks the unit, so two people can't save it at the same time. The green confirmation only appears after the database confirms the save, and it shows the new inspection number."

*Click **Pack** on PPM-4203-001, choose Priya Patel, then click **Pack unit**.*
> "Now the packer, Priya Patel, packs the unit. This records the OP-100 packaging step. The message says 1 of 8 units are packed. When all planned units are packed, the order status automatically changes to Completed."

### 2:50 – 3:20 · DBeaver "after"
*Run Q1, Q2 and Q3 again.*
> "Back in DBeaver: Q1 now shows PPM-4203-001 as Packed. Q2 shows the two new rows in operation_activity, an OP-90 row with inspection result Pass by Maria Lopez, and an OP-100 packaging row by Priya Patel, with timestamps from just now. Q3 went from 9 to 11 activity rows and from 6 to 7 inspections."

### 3:20 – 4:15 · Business rules and validation
*Click **Inspect** on PPM-4203-002, choose an inspector, choose **Fail**, don't tick a defect, then click **Record inspection**.*
> "Now the rules. Rule one: a failed inspection must list at least one defect code. I chose Fail without a defect, so the app blocks it, shows the error next to the field, announces it for screen-reader users, and saves nothing."

*In **Pack a unit**, type `PPM-4203-002`, choose Priya Patel, then click **Pack unit**.*
> "Rule two: only units that passed final inspection can be packed. This unit hasn't been inspected, so the server refuses: 'has not had a final inspection yet.' These rules run on the server, which is the only thing that can reach the database, so they can't be bypassed from the browser."

*Optional: click **Inspect** on PPM-4203-001 again. It's already passed, so the server says it can't be inspected again.*

*Switch to DBeaver and run Q3.*
> "And Q3 still shows 11 activity rows and 7 inspections, so the blocked attempts saved nothing."

### 4:15 – 4:35 · Wrap-up
> "To summarize: the app is deployed on Vercel, reads and writes my own Supabase database through server functions, completes the final inspection and packing transaction, enforces the business rules on the server, and keeps the ppm schema exactly as designed. Thanks for watching."

### Never show on screen
- The `.env` file, or any VS Code tab that has it open.
- Vercel **Settings → Environment Variables** (`PPM_DATABASE_URL`).
- Supabase **Project Settings → Database / API Keys** pages, and the **Connect** panel: the connection strings and password.
- The DBeaver **connection settings** window.
- Other browser tabs (email, Brightspace/D2L) and desktop notifications.
