import { useEffect, useState } from 'react';
import { supabase, friendlyError } from '../supabaseClient.js';
import { Messages, PageHeading, StatusBadge, formatDate, navigate } from '../lib/ui.jsx';

// Screen 1 — Production Orders: find an order (by number or by a unit's barcode)
export default function OrdersPage() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [query, setQuery] = useState('');
  const [searchError, setSearchError] = useState('');
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase
        .from('v_order_summary')
        .select('*')
        .order('production_order_id');
      if (cancelled) return;
      if (error) setLoadError(friendlyError(error));
      else setOrders(data);
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, []);

  async function onSearch(e) {
    e.preventDefault();
    setSearchError('');
    const q = query.trim();
    if (!q) {
      setSearchError('Enter a production order number (for example 4201) or a unit barcode (for example PPM-4201-001).');
      return;
    }
    if (/^\d+$/.test(q)) {
      const id = Number(q);
      if (orders.some((o) => o.production_order_id === id)) navigate(`/orders/${id}`);
      else setSearchError(`No production order ${q} was found.`);
      return;
    }
    if (!/^[A-Za-z0-9-]{3,50}$/.test(q)) {
      setSearchError('A barcode can only contain letters, numbers and dashes (for example PPM-4201-001).');
      return;
    }
    setSearching(true);
    const { data, error } = await supabase
      .from('v_unit_status')
      .select('barcode, production_order_id')
      .ilike('barcode', q)
      .maybeSingle();
    setSearching(false);
    if (error) return setSearchError(friendlyError(error));
    if (!data) return setSearchError(`No production unit with barcode ${q.toUpperCase()} was found.`);
    navigate(`/orders/${data.production_order_id}?unit=${encodeURIComponent(data.barcode)}`);
  }

  return (
    <>
      <PageHeading title="Production orders" />
      <p className="lead">
        Find a production order to record final inspection results and pack finished units.
      </p>

      <section aria-labelledby="search-h" className="card">
        <h2 id="search-h">Find an order or unit</h2>
        <form onSubmit={onSearch} noValidate className="search-form">
          <div className="field">
            <label htmlFor="search">Production order number or unit barcode</label>
            <p id="search-hint" className="hint">For example 4201 or PPM-4201-001</p>
            <input
              id="search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-describedby={searchError ? 'search-hint search-error' : 'search-hint'}
              aria-invalid={searchError ? 'true' : undefined}
              autoComplete="off"
              spellCheck="false"
            />
            {searchError && (
              <p id="search-error" className="field-error">
                <span aria-hidden="true">! </span>{searchError}
              </p>
            )}
          </div>
          <button type="submit" className="btn btn-primary" disabled={searching || loading}>
            {searching ? 'Searching…' : 'Find'}
          </button>
        </form>
      </section>

      <section aria-labelledby="orders-h">
        <h2 id="orders-h">All production orders</h2>
        <Messages error={loadError} />
        {loading ? (
          <p role="status">Loading production orders…</p>
        ) : !loadError && orders.length === 0 ? (
          <p>No production orders were found in the database.</p>
        ) : !loadError && (
          <div className="table-scroll" role="region" aria-labelledby="orders-caption" tabIndex={0}>
            <table>
              <caption id="orders-caption">
                Production orders with final inspection and packing progress ({orders.length} orders)
              </caption>
              <thead>
                <tr>
                  <th scope="col">Order</th>
                  <th scope="col">Item</th>
                  <th scope="col">Customer (sales order)</th>
                  <th scope="col" className="num">Planned</th>
                  <th scope="col" className="num">Passed</th>
                  <th scope="col" className="num">Failed</th>
                  <th scope="col" className="num">Packed</th>
                  <th scope="col" className="num">Left to pack</th>
                  <th scope="col">Status</th>
                  <th scope="col"><span className="sr-only">Action</span></th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.production_order_id}>
                    <th scope="row">
                      {o.production_order_id}
                      <span className="sub">Released {formatDate(o.release_date)}</span>
                    </th>
                    <td>
                      {o.item_code} {o.item_name}
                      <span className="sub">Routing rev {o.revision_no}</span>
                    </td>
                    <td>
                      {o.customers || '—'}
                      {o.sales_orders && <span className="sub">SO {o.sales_orders}</span>}
                    </td>
                    <td className="num">{o.quantity_planned}</td>
                    <td className="num">{o.units_passed}</td>
                    <td className="num">{o.units_failed}</td>
                    <td className="num">{o.units_packed}</td>
                    <td className="num">{o.remaining_to_pack}</td>
                    <td><StatusBadge status={o.order_status} /></td>
                    <td>
                      <a className="btn btn-secondary" href={`#/orders/${o.production_order_id}`}>
                        Open<span className="sr-only"> order {o.production_order_id}</span>
                      </a>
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
