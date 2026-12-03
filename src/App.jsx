import { useEffect, useState } from 'react';
import OrdersPage from './pages/OrdersPage.jsx';
import OrderDetailPage from './pages/OrderDetailPage.jsx';
import { configError } from './supabaseClient.js';
import { markNavigated } from './lib/ui.jsx';

// Tiny hash router:  #/                     -> Screen 1 (Production Orders)
//                    #/orders/4201          -> Screen 2 (Final Inspection & Packing)
//                    #/orders/4201?unit=X   -> Screen 2 with unit X pre-filled
function parseHash() {
  const raw = window.location.hash.replace(/^#/, '') || '/';
  const [path, query = ''] = raw.split('?');
  const params = new URLSearchParams(query);
  const m = path.match(/^\/orders\/(\d+)\/?$/);
  if (m) return { name: 'order', orderId: Number(m[1]), unit: params.get('unit') || '' };
  return { name: 'orders' };
}

export default function App() {
  const [route, setRoute] = useState(parseHash);

  useEffect(() => {
    const onHash = () => {
      markNavigated();
      setRoute(parseHash());
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  return (
    <>
      <a className="skip-link" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>
        Skip to main content
      </a>
      <header className="site-header">
        <div className="wrap header-inner">
          <p className="brand">
            <span className="brand-mark" aria-hidden="true">PPM</span>
            <span>Pacific Precision Manufacturing</span>
          </p>
          <nav aria-label="Main">
            <a href="#/" aria-current={route.name === 'orders' ? 'page' : undefined}>Production orders</a>
          </nav>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="wrap">
        {configError ? (
          <div className="msg msg-error" role="alert">
            <h1>Configuration problem</h1>
            <p>{configError}</p>
          </div>
        ) : route.name === 'order' ? (
          <OrderDetailPage key={route.orderId} orderId={route.orderId} initialUnit={route.unit} />
        ) : (
          <OrdersPage />
        )}
      </main>
      <footer className="site-footer wrap">
        <p>Final Quality, Packing &amp; Shipping · ISBA 3720 class project · Live data from the PPM database</p>
      </footer>
    </>
  );
}
