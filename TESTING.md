# Functional Testing & Demo — PPM Final Inspection & Packing

- **Deployed app:** https://ppm-final-quality.vercel.app (Vercel)
- **Database:** Supabase PostgreSQL, schema `ppm`
- **Source code:** https://github.com/Dom-Calabrese/ppm-final-quality
- **Test data:** Group 4 production orders 4201–4205, plus test data I added: 4 employees, 5 defect codes, and 28 unit barcodes

## 1. Functional test results

The first column gives the test area from assignment B3: **(a)** retrieving records, **(b)** the business transaction, and **(c)** a business rule or validation.

| # | Area | Test | Steps | Expected result | Actual result | Pass/Fail |
|---|---|---|---|---|---|---|
| T1 | (a) | Retrieve production orders | Open the live URL | Table lists the 5 production orders (4201–4205) from `ppm.production_order`, with item, routing revision, customer and progress | 5 orders shown with items FG4-100/FG4-110, customers, and Planned status, matching DBeaver query Q5 (12/3, live) | Pass |
| T2 | (a) | Retrieve one order's units | Click **Open** on order 4202 | Order header plus 4 units (PPM-4202-001…004) from `ppm.production_item`, each with a status | 4 units shown, all "Not inspected" before the test (12/3, live) | Pass |
| T3 | (a) | Find a unit by barcode | Type `PPM-4201-003` in search and press Enter | Opens order 4201 with that unit highlighted | Opened order 4201 and highlighted PPM-4201-003 (12/2, local) | Pass |
| T4 | (b) | Record a **Pass** final inspection | Order 4202 → **Inspect** PPM-4202-001 → James Chen → Pass → **Record inspection** | Green "Saved … PASSED" message; unit shows "Passed – ready to pack"; new `operation_activity` row at the OP-90 step and new `inspection` row with result = Pass | Green confirmation shown. DB: activity_id 4 (OP-90, James Chen, Completed) and inspection_id 3, result Pass (12/3, live) | Pass |
| T5 | (b) | **Pack** a passed unit | **Pack** PPM-4202-001 → Priya Patel → **Pack unit** | Green "Saved … 1 of 4 units are packed"; unit shows "Packed"; new `operation_activity` row at the OP-100 step | Green confirmation shown. DB: activity_id 5 (OP-100, Priya Patel, Completed) (12/3, live) | Pass |
| T6 | (b) | Record a **Fail** with a defect | Inspect PPM-4201-002 → Maria Lopez → Fail → tick LOAD-FAIL → **Record inspection** | Green "Saved … FAILED"; unit shows "Failed – on hold"; `inspection` row with result = Fail and an `inspection_defect` row | Saved: inspection_id 2 = Fail, inspection_defect LOAD-FAIL (12/2, local; same database) | Pass |
| T7 | (c) | Validation: a Fail needs a defect | Inspect PPM-4201-002 → Fail with **no** defect ticked → **Record inspection** | Red "Not saved" message, error shown next to the defects; no rows added | Red message shown, focus moved to the defect list, row counts unchanged. The database rejects the same input directly: "A failed inspection must list at least one defect code." (12/2) | Pass |
| T8 | (c) | Rule: a failed unit cannot be packed | Pack a unit that failed inspection (PPM-4201-002) | Red message from the database; nothing saved | "Unit PPM-4201-002 failed final inspection and cannot be packed." (12/2, local) | Pass |
| T9 | (c) | Rule: an uninspected unit cannot be packed | Pack PPM-4201-001 before it was inspected | Red message; nothing saved | "Unit PPM-4201-001 has not had a final inspection yet. Only units that passed final inspection can be packed." (12/2, via the Data API) | Pass |
| T10 | (c) | Rule: no second inspection of a unit | Try to inspect PPM-4201-001 again (it already passed) | Red message; nothing saved | "Unit PPM-4201-001 already passed final inspection on Dec 02, 2026 05:45 PM. It cannot be inspected again." (12/3, via the Data API) | Pass |
| T11 | (c) | Rule: a failed unit is on hold | Try to inspect PPM-4201-002 again | Red message about needing rework authorization | "…failed final inspection … and is on hold. Re-inspection needs a supervisor's rework authorization." (12/3, via the Data API) | Pass |
| T12 | (c) | Rule: only Inspectors inspect, only Packers pack | Call inspection with Priya Patel (a Packer), and packing with Maria Lopez (an Inspector) | Both refused | Both refused with the employee's name and role in the message (12/2, via the Data API) | Pass |
| T13 | (c) | Security: the browser cannot write to tables directly | POST a row straight to `ppm.inspection` with the public key | Refused | HTTP 401 "permission denied for table inspection" (12/2) | Pass |

"Live" means tested on the deployed Vercel URL. "Local" means tested on `npm run dev`. "Via the Data API" means called directly with the same public key the deployed site uses. All three paths use the same Supabase database.

## 2. Verifying in DBeaver

The file `sql/03_demo_verification.sql` contains SELECT queries only:

| Query | Shows |
|---|---|
| Q1 | Every unit on order 4203, with its status, inspector, defects and packer (view `v_unit_status`) |
| Q2 | The 10 newest **raw** `operation_activity` rows, joined to the routing step (OP-90/OP-100), the employee, and `inspection.result` |
| Q3 | Row counts for `operation_activity`, `inspection` and `inspection_defect`, plus the status of order 4203 |
| Q4 | Every recorded defect (`inspection_defect` → `defect_code`) |
| Q5 | Progress for each order (the same numbers as Screen 1) |

**Before the demo transaction** (state on 12/3): Q1 shows all 8 units of order 4203 as *Not inspected*. Q3 shows 5 activity rows, 3 inspection rows and 1 defect row.

**After you Pass and Pack PPM-4203-001:**
- Q1 shows PPM-4203-001 as *Packed*.
- Q2 shows 2 new rows at the top: an OP-90 row with a Pass result, and an OP-100 row.
- Q3 shows 7 activity rows and 4 inspection rows.

**After a blocked attempt:** Q3 counts are **unchanged**. That's the proof that nothing was saved.

---

## 3. Demo narration script (about 4½ minutes)

**Before you hit record:**
- [ ] Close every tab except these: your Vercel project page (the **Overview** tab), https://ppm-final-quality.vercel.app, and DBeaver with `03_demo_verification.sql` open.
- [ ] In DBeaver, have the editor open, **not** the connection settings window.
- [ ] Turn on Windows **Do Not Disturb**, so no email or chat pop-ups appear.
- [ ] Optional: re-run `sql/01_setup_final_inspection.sql` in Supabase beforehand to get the nicer role-error wording.
- [ ] Zoom the browser to 110–125% (Ctrl and +) so text is readable in the video.

### 0:00 – 0:20 · Introduction
> "Hi, I'm Dom Calabrese. This is my ISBA 3720 application for Pacific Precision Manufacturing, in the Final Quality, Packing and Shipping area. The app lets an inspector record the final inspection of finished pipe clamps as Pass or Fail, and lets a packer pack only the units that passed. It runs on Vercel and uses my own Supabase PostgreSQL database in the ppm schema."

### 0:20 – 0:50 · Deployment in Vercel
*Show the Vercel project Overview page: the production deployment, the "Ready" status, and the domain.*
> "Here is my Vercel project. It's deployed from my GitHub repository, ppm-final-quality, on the main branch, and the status is Ready. The production URL is ppm-final-quality.vercel.app. The app only gets two settings, the Supabase project URL and the public anon key. The database password is never part of the app or the repository."

**Do NOT open Settings → Environment Variables, or click the eye icon on any value.**

### 0:50 – 1:30 · Retrieve data
*Click the domain to open the live site.*
> "This is the live application. Screen 1 reads the production orders directly from my database: orders 4201 through 4205, with the item, routing revision, customer from the linked sales order, and progress counts. None of this is hard-coded."

*Type `PPM-4203-001` in the search box and press Enter.*
> "I can search by order number or scan a unit barcode. This opens production order 4203, a Pipe Support Clamp on routing revision B for Western Industrial Piping. The final inspection step comes from the routing: OP-90, clamp load and stability testing. Here are the 8 units, all not inspected yet."

### 1:30 – 1:55 · DBeaver "before"
*Switch to DBeaver and run Q1 and Q3.*
> "Before I record anything, here's the database in DBeaver. Q1 shows all 8 units of order 4203 are Not inspected. Q3 shows 5 activity rows and 3 inspection rows."

### 1:55 – 2:50 · The business transaction
*Back in the browser. Click **Inspect** on PPM-4203-001, choose Maria Lopez, choose Pass, then click **Record inspection**.*
> "I'll record the final inspection for unit 001. The inspector is Maria Lopez, and the result is Pass. When I save, the app calls a database function that checks the business rules, then writes an operation activity for the OP-90 step and an inspection record in one transaction. The green confirmation appears only after the database confirms the save, and it shows the new inspection number. The unit is now Passed, ready to pack."

*Click **Pack** on PPM-4203-001, choose Priya Patel, then click **Pack unit**.*
> "Now the packer, Priya Patel, packs the unit. This records the OP-100 packaging step. The message says 1 of 8 units are packed. When all planned units are packed, the order status automatically changes to Completed."

### 2:50 – 3:20 · DBeaver "after"
*Run Q1, Q2 and Q3 again.*
> "Back in DBeaver: Q1 now shows PPM-4203-001 as Packed. Q2 shows the two new rows in operation_activity, an OP-90 row with inspection result Pass by Maria Lopez, and an OP-100 packaging row by Priya Patel, with timestamps from just now. Q3 went from 5 to 7 activity rows and from 3 to 4 inspections."

### 3:20 – 4:15 · Business rules and validation
*In the browser, click **Inspect** on PPM-4203-002, choose an inspector, choose **Fail**, don't tick any defect, then click **Record inspection**.*
> "Now the rules. Rule one: a failed inspection must list at least one defect code. I chose Fail without a defect, and the app blocks it. It shows the error next to the field, announces it for screen-reader users, and saves nothing."

*In **Pack a unit**, type `PPM-4203-002`, choose Priya Patel, then click **Pack unit**.*
> "Rule two: only units that passed final inspection can be packed. This unit hasn't been inspected, so the database itself refuses: 'has not had a final inspection yet.' This rule runs inside PostgreSQL, so it can't be bypassed even by calling the API directly."

*Optional, if time allows: click **Inspect** on PPM-4203-001 again. It's already passed, so the database says it can't be inspected again.*

*Switch to DBeaver and run Q3.*
> "And Q3 still shows 7 activity rows and 4 inspections, so the blocked attempts saved nothing."

### 4:15 – 4:35 · Wrap-up
> "To summarize: the app is deployed on Vercel, it reads and writes my own Supabase database, it completes the final inspection and packing transaction, and it enforces the business rules in the database. Thanks for watching."

### Never show on screen
- The `.env` file, or any VS Code tab that has it open.
- Vercel **Settings → Environment Variables** values.
- Supabase **Project Settings → API Keys / Database** pages: the anon key, service_role key, connection string, and password.
- The DBeaver **connection settings** window, which has your password.
- GitHub **Settings → Secrets**.
- Other browser tabs (email, Brightspace/D2L) and desktop notifications.
