import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase, friendlyError } from '../supabaseClient.js';
import { Messages, PageHeading, StatusBadge, formatDate, formatDateTime } from '../lib/ui.jsx';

const BARCODE_RE = /^[A-Za-z0-9-]{3,50}$/;

// Screen 2 — Final Inspection & Packing for one production order
export default function OrderDetailPage({ orderId, initialUnit }) {
  const [order, setOrder] = useState(null);
  const [units, setUnits] = useState([]);
  const [inspectors, setInspectors] = useState([]);
  const [packers, setPackers] = useState([]);
  const [defects, setDefects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const [o, u, e, d] = await Promise.all([
      supabase.from('v_order_summary').select('*').eq('production_order_id', orderId).maybeSingle(),
      supabase.from('v_unit_status').select('*').eq('production_order_id', orderId).order('barcode'),
      supabase.from('employee').select('employee_id, employee_name, role').in('role', ['Inspector', 'Packer']).order('employee_name'),
      supabase.from('defect_code').select('*').order('defect_code'),
    ]);
    const firstError = [o, u, e, d].find((r) => r.error)?.error;
    if (firstError) {
      setLoadError(friendlyError(firstError));
    } else {
      setLoadError('');
      setOrder(o.data);
      setUnits(u.data);
      setInspectors(e.data.filter((x) => x.role === 'Inspector'));
      setPackers(e.data.filter((x) => x.role === 'Packer'));
      setDefects(d.data);
    }
    setLoading(false);
  }, [orderId]);

  useEffect(() => { load(); }, [load]);

  // Forms -----------------------------------------------------------------
  const [insp, setInsp] = useState({ barcode: '', inspectorId: '', result: '', defects: [] });
  const [inspErrors, setInspErrors] = useState({});
  const [pack, setPack] = useState({ barcode: '', packerId: '' });
  const [packErrors, setPackErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const inspBarcodeRef = useRef(null);
  const inspectorRef = useRef(null);
  const resultRef = useRef(null);
  const defectsRef = useRef(null);
  const packBarcodeRef = useRef(null);
  const packerRef = useRef(null);

  // Pre-fill from a barcode search on Screen 1
  const prefilled = useRef(false);
  useEffect(() => {
    if (prefilled.current || !initialUnit || units.length === 0) return;
    prefilled.current = true;
    const u = units.find((x) => x.barcode.toUpperCase() === initialUnit.toUpperCase());
    if (!u) return;
    if (u.unit_status === 'Passed') setPack((p) => ({ ...p, barcode: u.barcode }));
    else setInsp((p) => ({ ...p, barcode: u.barcode }));
  }, [initialUnit, units]);

  function clearMessages() { setSuccess(''); setError(''); }

  function startInspect(barcode) {
    clearMessages();
    setInsp((p) => ({ ...p, barcode }));
    setInspErrors({});
    (insp.inspectorId ? resultRef : inspectorRef).current?.focus();
  }
  function startPack(barcode) {
    clearMessages();
    setPack((p) => ({ ...p, barcode }));
    setPackErrors({});
    packerRef.current?.focus();
  }

  // Record Final Inspection ------------------------------------------------
  async function onSubmitInspection(e) {
    e.preventDefault();
    clearMessages();
    const errs = {};
    const barcode = insp.barcode.trim();
    if (!barcode) errs.barcode = 'Enter the unit barcode.';
    else if (!BARCODE_RE.test(barcode)) errs.barcode = 'Barcodes use only letters, numbers and dashes, like PPM-4201-001.';
    if (!insp.inspectorId) errs.inspectorId = 'Choose the inspector.';
    if (!insp.result) errs.result = 'Choose Pass or Fail.';
    if (insp.result === 'Fail' && insp.defects.length === 0) errs.defects = 'A failed inspection must list at least one defect. Select one or more defect codes.';
    setInspErrors(errs);
    if (Object.keys(errs).length) {
      setError(`Not saved. Please fix ${Object.keys(errs).length === 1 ? 'the problem' : `${Object.keys(errs).length} problems`} in the Record final inspection form.`);
      const first = errs.barcode ? inspBarcodeRef : errs.inspectorId ? inspectorRef : errs.result ? resultRef : defectsRef;
      first.current?.focus();
      return;
    }

    setSaving(true);
    const { data, error: rpcError } = await supabase.rpc('record_final_inspection', {
      p_barcode: barcode,
      p_inspector_id: Number(insp.inspectorId),
      p_result: insp.result,
      p_defect_codes: insp.result === 'Fail' ? insp.defects : [],
      p_production_order_id: orderId,
    });
    setSaving(false);

    if (rpcError) {
      setError(`Not saved. ${friendlyError(rpcError)}`);
      return;
    }
    await load();
    const defectsText = data.defect_codes?.length ? ` Defects: ${data.defect_codes.join(', ')}.` : '';
    setSuccess(
      <>
        <strong>Saved.</strong> Unit {data.barcode} <strong>{data.result === 'Pass' ? 'PASSED' : 'FAILED'}</strong> final
        inspection (inspection #{data.inspection_id}, by {data.inspector_name}, {formatDateTime(data.inspection_time)}).
        {defectsText}
        {data.result === 'Pass' ? ' It is ready to pack.' : ' The unit is on hold.'}
      </>
    );
    setInsp((p) => ({ ...p, barcode: '', result: '', defects: [] }));
    setInspErrors({});
  }

  // Pack Unit -------------------------------------------------------------
  async function onSubmitPack(e) {
    e.preventDefault();
    clearMessages();
    const errs = {};
    const barcode = pack.barcode.trim();
    if (!barcode) errs.barcode = 'Enter the unit barcode.';
    else if (!BARCODE_RE.test(barcode)) errs.barcode = 'Barcodes use only letters, numbers and dashes, like PPM-4201-001.';
    if (!pack.packerId) errs.packerId = 'Choose the packer.';
    setPackErrors(errs);
    if (Object.keys(errs).length) {
      setError(`Not saved. Please fix ${Object.keys(errs).length === 1 ? 'the problem' : `${Object.keys(errs).length} problems`} in the Pack a unit form.`);
      (errs.barcode ? packBarcodeRef : packerRef).current?.focus();
      return;
    }

    setSaving(true);
    const { data, error: rpcError } = await supabase.rpc('pack_unit', {
      p_barcode: barcode,
      p_packer_id: Number(pack.packerId),
      p_production_order_id: orderId,
    });
    setSaving(false);

    if (rpcError) {
      setError(`Not saved. ${friendlyError(rpcError)}`);
      return;
    }
    await load();
    setSuccess(
      <>
        <strong>Saved.</strong> Unit {data.barcode} was packed by {data.packer_name} ({formatDateTime(data.packed_time)}, activity #{data.activity_id}).
        {' '}{data.units_packed} of {data.quantity_planned} units are packed.
        {data.order_completed && <> <strong>Production order {data.production_order_id} is now Completed.</strong></>}
      </>
    );
    setPack((p) => ({ ...p, barcode: '' }));
    setPackErrors({});
  }

  // Render ------------------------------------------------------------------
  const title = `Production order ${orderId}`;

  if (loading) {
    return (
      <>
        <BackLink />
        <PageHeading title={title} />
        <p role="status">Loading order…</p>
      </>
    );
  }
  if (loadError || !order) {
    return (
      <>
        <BackLink />
        <PageHeading title={title} />
        <Messages error={loadError || `Production order ${orderId} was not found.`} />
      </>
    );
  }

  const describe = (id, hint, err) => [hint && `${id}-hint`, err && `${id}-error`].filter(Boolean).join(' ') || undefined;

  return (
    <>
      <BackLink />
      <PageHeading title={title}>
        Production order {order.production_order_id} <StatusBadge status={order.order_status} />
      </PageHeading>

      <section aria-labelledby="summary-h" className="card">
        <h2 id="summary-h" className="sr-only">Order summary</h2>
        <dl className="summary">
          <div><dt>Item</dt><dd>{order.item_code} {order.item_name}</dd></div>
          <div><dt>Routing revision</dt><dd>{order.revision_no} ({order.routing_status})</dd></div>
          <div><dt>Customer</dt><dd>{order.customers || '—'}{order.sales_orders && ` (SO ${order.sales_orders})`}</dd></div>
          <div><dt>Released</dt><dd>{formatDate(order.release_date) || '—'}</dd></div>
          <div><dt>Final inspection step</dt><dd>{order.final_inspection_op} – {order.final_inspection_desc}</dd></div>
          <div><dt>Progress</dt>
            <dd>
              {order.units_packed} of {order.quantity_planned} packed · {order.units_passed} passed ·{' '}
              {order.units_failed} failed · {order.units_not_inspected} not inspected
            </dd>
          </div>
        </dl>
      </section>

      <Messages success={success} error={error} onDismiss={clearMessages} />

      <div className="forms">
        {/* ---------------- Record final inspection ---------------- */}
        <section aria-labelledby="insp-h" className="card">
          <h2 id="insp-h">Record final inspection</h2>
          <form onSubmit={onSubmitInspection} noValidate>
            <div className="field">
              <label htmlFor="insp-barcode">Unit barcode <span className="req">(required)</span></label>
              <p id="insp-barcode-hint" className="hint">Scan, type, or use an Inspect button in the units table.</p>
              <input
                id="insp-barcode" ref={inspBarcodeRef} type="text" autoComplete="off" spellCheck="false"
                value={insp.barcode}
                onChange={(e) => setInsp({ ...insp, barcode: e.target.value })}
                aria-describedby={describe('insp-barcode', true, inspErrors.barcode)}
                aria-invalid={inspErrors.barcode ? 'true' : undefined}
                aria-required="true"
              />
              <FieldError id="insp-barcode-error" msg={inspErrors.barcode} />
            </div>

            <div className="field">
              <label htmlFor="inspector">Inspector <span className="req">(required)</span></label>
              <select
                id="inspector" ref={inspectorRef}
                value={insp.inspectorId}
                onChange={(e) => setInsp({ ...insp, inspectorId: e.target.value })}
                aria-describedby={describe('inspector', false, inspErrors.inspectorId)}
                aria-invalid={inspErrors.inspectorId ? 'true' : undefined}
                aria-required="true"
              >
                <option value="">Choose an inspector</option>
                {inspectors.map((x) => (
                  <option key={x.employee_id} value={x.employee_id}>{x.employee_name} (#{x.employee_id})</option>
                ))}
              </select>
              <FieldError id="inspector-error" msg={inspErrors.inspectorId} />
            </div>

            <fieldset
              className="field"
              aria-describedby={inspErrors.result ? 'result-error' : undefined}
            >
              <legend>Result <span className="req">(required)</span></legend>
              <div className="choice-row">
                {['Pass', 'Fail'].map((r, i) => (
                  <label key={r} className={`choice choice-${r.toLowerCase()}`}>
                    <input
                      type="radio" name="result" value={r}
                      ref={i === 0 ? resultRef : undefined}
                      checked={insp.result === r}
                      onChange={() => setInsp({ ...insp, result: r, defects: r === 'Pass' ? [] : insp.defects })}
                      aria-invalid={inspErrors.result ? 'true' : undefined}
                    />
                    {r}
                  </label>
                ))}
              </div>
              <FieldError id="result-error" msg={inspErrors.result} />
            </fieldset>

            {insp.result === 'Fail' && (
              <fieldset className="field" aria-describedby={describe('defects', true, inspErrors.defects)}>
                <legend>Defects found <span className="req">(at least one)</span></legend>
                <p id="defects-hint" className="hint">Select every defect that caused the failure.</p>
                <div className="checks">
                  {defects.map((d, i) => (
                    <label key={d.defect_code} className="check">
                      <input
                        type="checkbox"
                        ref={i === 0 ? defectsRef : undefined}
                        checked={insp.defects.includes(d.defect_code)}
                        onChange={(e) =>
                          setInsp({
                            ...insp,
                            defects: e.target.checked
                              ? [...insp.defects, d.defect_code]
                              : insp.defects.filter((c) => c !== d.defect_code),
                          })
                        }
                        aria-invalid={inspErrors.defects ? 'true' : undefined}
                      />
                      <span>
                        <strong>{d.defect_code}</strong> – {d.description}
                        {d.severity && <span className="sub"> {d.category} · {d.severity}</span>}
                      </span>
                    </label>
                  ))}
                </div>
                <FieldError id="defects-error" msg={inspErrors.defects} />
              </fieldset>
            )}

            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving…' : 'Record inspection'}
            </button>
          </form>
        </section>

        {/* ---------------- Pack a unit ---------------- */}
        <section aria-labelledby="pack-h" className="card">
          <h2 id="pack-h">Pack a unit</h2>
          <p className="hint">Only units that passed final inspection can be packed.</p>
          <form onSubmit={onSubmitPack} noValidate>
            <div className="field">
              <label htmlFor="pack-barcode">Unit barcode <span className="req">(required)</span></label>
              <p id="pack-barcode-hint" className="hint">Scan, type, or use a Pack button in the units table.</p>
              <input
                id="pack-barcode" ref={packBarcodeRef} type="text" autoComplete="off" spellCheck="false"
                value={pack.barcode}
                onChange={(e) => setPack({ ...pack, barcode: e.target.value })}
                aria-describedby={describe('pack-barcode', true, packErrors.barcode)}
                aria-invalid={packErrors.barcode ? 'true' : undefined}
                aria-required="true"
              />
              <FieldError id="pack-barcode-error" msg={packErrors.barcode} />
            </div>
            <div className="field">
              <label htmlFor="packer">Packer <span className="req">(required)</span></label>
              <select
                id="packer" ref={packerRef}
                value={pack.packerId}
                onChange={(e) => setPack({ ...pack, packerId: e.target.value })}
                aria-describedby={describe('packer', false, packErrors.packerId)}
                aria-invalid={packErrors.packerId ? 'true' : undefined}
                aria-required="true"
              >
                <option value="">Choose a packer</option>
                {packers.map((x) => (
                  <option key={x.employee_id} value={x.employee_id}>{x.employee_name} (#{x.employee_id})</option>
                ))}
              </select>
              <FieldError id="packer-error" msg={packErrors.packerId} />
            </div>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving…' : 'Pack unit'}
            </button>
          </form>
        </section>
      </div>

      {/* ---------------- Units table ---------------- */}
      <section aria-labelledby="units-h">
        <h2 id="units-h">Units on this order</h2>
        {units.length === 0 ? (
          <p>No production units (barcodes) are registered for this order yet.</p>
        ) : (
          <div className="table-scroll" role="region" aria-labelledby="units-caption" tabIndex={0}>
            <table>
              <caption id="units-caption">
                {units.length} units on production order {order.production_order_id}
              </caption>
              <thead>
                <tr>
                  <th scope="col">Barcode</th>
                  <th scope="col">Status</th>
                  <th scope="col">Final inspection</th>
                  <th scope="col">Defects</th>
                  <th scope="col">Packed</th>
                  <th scope="col"><span className="sr-only">Action</span></th>
                </tr>
              </thead>
              <tbody>
                {units.map((u) => (
                  <tr key={u.production_item_id}
                      className={initialUnit && u.barcode.toUpperCase() === initialUnit.toUpperCase() ? 'row-highlight' : undefined}>
                    <th scope="row" className="mono">{u.barcode}</th>
                    <td><StatusBadge status={u.unit_status} /></td>
                    <td>
                      {u.inspection_id ? (
                        <>
                          {u.result} by {u.inspector_name}
                          <span className="sub">{formatDateTime(u.inspection_time)}</span>
                        </>
                      ) : '—'}
                    </td>
                    <td>{u.defect_codes || '—'}</td>
                    <td>
                      {u.pack_activity_id ? (
                        <>
                          {u.packer_name}
                          <span className="sub">{formatDateTime(u.packed_time)}</span>
                        </>
                      ) : '—'}
                    </td>
                    <td>
                      {u.unit_status === 'Not inspected' && (
                        <button type="button" className="btn btn-secondary" onClick={() => startInspect(u.barcode)}>
                          Inspect<span className="sr-only"> unit {u.barcode}</span>
                        </button>
                      )}
                      {u.unit_status === 'Passed' && (
                        <button type="button" className="btn btn-secondary" onClick={() => startPack(u.barcode)}>
                          Pack<span className="sr-only"> unit {u.barcode}</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

function BackLink() {
  return (
    <p className="back">
      <a href="#/"><span aria-hidden="true">← </span>All production orders</a>
    </p>
  );
}

function FieldError({ id, msg }) {
  if (!msg) return null;
  return (
    <p id={id} className="field-error">
      <span aria-hidden="true">! </span>{msg}
    </p>
  );
}
