-- =====================================================================
-- PPM Final Inspection & Packing — TEST DATA ONLY (already loaded).
-- Inserts rows into existing ppm tables; creates/changes no tables, views,
-- functions or permissions. Safe to re-run: existing rows are skipped.
-- Run in Supabase → SQL Editor only if the rows are missing.
-- =====================================================================

insert into ppm.employee (employee_id, employee_name, role) values
  (4401, 'Maria Lopez', 'Inspector'),
  (4402, 'James Chen',  'Inspector'),
  (4403, 'Priya Patel', 'Packer'),
  (4404, 'Robert Kim',  'Supervisor')
on conflict (employee_id) do nothing;

insert into ppm.defect_code (defect_code, description, category, severity) values
  ('LOAD-FAIL', 'Failed clamp load/stability test',     'Functional',  'Critical'),
  ('DIM-OOT',   'Dimension out of tolerance',           'Dimensional', 'Major'),
  ('TORQ-LOW',  'Nut torque below specification',       'Assembly',    'Major'),
  ('INS-MISS',  'Rubber insert missing or misaligned',  'Assembly',    'Major'),
  ('SURF-SCR',  'Surface scratch or finish defect',     'Cosmetic',    'Minor')
on conflict (defect_code) do nothing;

-- One barcode per planned unit: PPM-<order>-001 ... (28 units in total)
insert into ppm.production_item (production_order_id, barcode)
select po.production_order_id,
       'PPM-' || po.production_order_id || '-' || lpad(g::text, 3, '0')
from ppm.production_order po
cross join lateral generate_series(1, po.quantity_planned) as g
on conflict (barcode) do nothing;

-- Check (should show 4, 5, 28)
select (select count(*) from ppm.employee)        as employees,
       (select count(*) from ppm.defect_code)     as defect_codes,
       (select count(*) from ppm.production_item) as production_units;
