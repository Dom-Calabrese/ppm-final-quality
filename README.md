# PPM Final Inspection & Packing

ISBA 3720 class project, LMU. It uses the Pacific Precision Manufacturing (PPM) case, in the **Final Quality, Packing & Shipping** area.

The web app lets a quality inspector look up a production order and record the **final inspection**
(OP-90 load & stability test) of each finished unit as **Pass** or **Fail**, with defect codes for a Fail. A
packer then **packs** units that passed (OP-100). When every planned unit of an order is packed, the order
becomes **Completed**. All data is live from the `ppm` schema in Supabase (PostgreSQL).

- **Live:** https://ppm-final-quality.vercel.app
- **Design, UI-to-ERD mapping, business rules and gaps:** [HANDOFF.md](HANDOFF.md)
- **Functional tests and demo script:** [TESTING.md](TESTING.md)
- **Accessibility evaluation (WCAG 2.2 AA):** [ACCESSIBILITY.md](ACCESSIBILITY.md)

## Architecture

```
Browser (React + Vite)  ──fetch──►  Vercel serverless /api (Node.js)  ──pg, TLS──►  Supabase Postgres, schema ppm
  no keys, no DB access              BR1–BR9 in one transaction                    (original ERD, unmodified)
                                     server-only PPM_DATABASE_URL
                                     (transaction pooler, port 6543)
```

| Endpoint | Purpose |
|---|---|
| `GET /api/orders` | Screen 1: orders with item, customer and progress |
| `GET /api/orders/:id` | Screen 2: one order, its units, inspectors, packers and defect codes |
| `GET /api/units?barcode=` | Barcode search |
| `POST /api/inspections` | Record a final inspection (rules BR1–BR6, BR9) |
| `POST /api/pack` | Pack a unit (rules BR1, BR3, BR7–BR9) |
| `GET /api/health` | One read-only SELECT, used by the keep-alive GitHub Action |

## Business rules (enforced on the server)

1. Only units on a production order whose routing is **Released** can be inspected or packed.
2. The final inspection is recorded at the routing's final inspection step (OP-90).
3. Only **Inspector** employees can inspect, and only **Packer** employees can pack.
4. The result must be Pass or Fail.
5. A **Fail requires at least one defect code**, and a Pass cannot have any.
6. Each unit gets one final inspection. A failed unit is on hold until rework is authorized.
7. **Only units that passed can be packed**, and each unit can be packed only once.
8. When all planned units are packed, the production order is set to **Completed**.
9. Timestamps come from the database server.

Each save is a single transaction that locks the unit (`SELECT … FOR UPDATE`), so concurrent requests can't
double-inspect or double-pack. All queries are parameterized.

## Run locally

```bash
npm install
cp .env.example .env     # fill in PPM_DATABASE_URL (Supabase → Connect → Transaction pooler)
npm run dev              # http://localhost:5173 — also serves /api locally
```

## Database scripts (`sql/`)

| File | Purpose |
|---|---|
| `01_test_data.sql` | Test rows: 4 employees, 5 defect codes, 28 unit barcodes (no schema changes) |
| `02_cleanup_remove_added_objects.sql` | One-time removal of the views, functions and grants used by the first version (already run) |
| `03_demo_verification.sql` | Read-only DBeaver queries for the demo |
| `04_verify_original_schema.sql` | Proves `ppm` matches the original ERD and that Supabase's public roles have no access |

## Security

- `.env` is git-ignored. The only secret, `PPM_DATABASE_URL`, exists only in `.env` and in Vercel's server environment.
- The browser bundle contains no Supabase URL, key, or database details. This was verified on the live site (see [TESTING.md](TESTING.md), test T13).
- Supabase's public Data API has no access to `ppm`.
