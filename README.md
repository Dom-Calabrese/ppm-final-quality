# PPM Final Inspection & Packing

ISBA 3720 class project, LMU. It uses the Pacific Precision Manufacturing (PPM) case, in the **Final Quality, Packing & Shipping** area.

The web app lets a quality inspector look up a production order, record the **final inspection**
(OP-90 load & stability test) result for each finished unit as **Pass** or **Fail**, with defect codes for a Fail, and lets a
packer **pack** units that passed (OP-100). When every planned unit of an order is packed, the order
becomes **Completed**. All data is live from the `ppm` schema in Supabase (PostgreSQL).

- **Stack:** React 18 + Vite, `@supabase/supabase-js`, Supabase Postgres (schema `ppm`), hosted on Vercel
- **Design and mapping:** see [HANDOFF.md](HANDOFF.md) for the screens, UI-to-ERD mapping, business rules and gaps
- **Database setup:** see [`sql/`](sql)

## Business rules (enforced in the database)

1. Only units on a production order whose routing is **Released** can be inspected or packed.
2. The final inspection is recorded at the routing's final inspection step (OP-90).
3. Only **Inspector** employees can inspect, and only **Packer** employees can pack.
4. The result must be Pass or Fail.
5. A **Fail requires at least one defect code**, and a Pass cannot have any.
6. Each unit gets one final inspection. A failed unit is on hold until rework is authorized.
7. **Only units that passed can be packed**, and each unit can be packed only once.
8. When all planned units are packed, the production order is set to **Completed**.
9. Timestamps come from the database server.

The browser key can only **read** tables and **call** the two rule-checking functions,
`ppm.record_final_inspection` and `ppm.pack_unit`. It cannot insert, update or delete rows directly.

## Run locally

```bash
npm install
cp .env.example .env     # then fill in VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
npm run dev              # http://localhost:5173
```

## Security

- `.env` is git-ignored. Only `VITE_SUPABASE_URL` and the public anon/publishable key reach the browser.
- The database password and the service_role/secret keys are never used by the app or stored in this repo.
