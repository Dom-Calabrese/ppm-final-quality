import { useEffect, useRef } from 'react';

/** Go to another screen (hash-based routes, e.g. "/orders/4201"). */
export function navigate(to) {
  window.location.hash = to;
}

// On a fresh page load, leave focus at the top of the page so Tab reaches the skip link
// and menu first (WCAG 2.4.3). Once the user moves between screens inside the app,
// focus goes to the new screen's heading so screen-reader users hear where they are.
let userHasNavigated = false;
export function markNavigated() {
  userHasNavigated = true;
}

/** Page heading that receives focus after in-app navigation, and sets the tab title. */
export function PageHeading({ title, children }) {
  const ref = useRef(null);
  useEffect(() => {
    document.title = `${title} · PPM Final Inspection`;
    if (userHasNavigated) ref.current?.focus();
  }, [title]);
  return (
    <h1 ref={ref} tabIndex={-1}>
      {children || title}
    </h1>
  );
}

/**
 * Message area. Both live regions are always in the page so screen readers
 * announce changes: successes politely (role=status), errors immediately (role=alert).
 */
export function Messages({ success, error, onDismiss }) {
  return (
    <div className="messages">
      <div role="status" aria-live="polite">
        {success && (
          <div className="msg msg-success">
            <span className="msg-icon" aria-hidden="true">✓</span>
            <div className="msg-body">{success}</div>
            {onDismiss && (
              <button type="button" className="btn btn-quiet" onClick={onDismiss}>
                Dismiss<span className="sr-only"> message</span>
              </button>
            )}
          </div>
        )}
      </div>
      <div role="alert">
        {error && (
          <div className="msg msg-error">
            <span className="msg-icon" aria-hidden="true">!</span>
            <div className="msg-body">{error}</div>
            {onDismiss && (
              <button type="button" className="btn btn-quiet" onClick={onDismiss}>
                Dismiss<span className="sr-only"> message</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

const STATUS_CLASS = {
  'Not inspected': 'badge-neutral',
  Passed: 'badge-pass',
  Failed: 'badge-fail',
  Packed: 'badge-packed',
  Planned: 'badge-neutral',
  Completed: 'badge-packed',
};
const STATUS_LABEL = {
  Passed: 'Passed – ready to pack',
  Failed: 'Failed – on hold',
};

export function StatusBadge({ status }) {
  return <span className={`badge ${STATUS_CLASS[status] || 'badge-neutral'}`}>{STATUS_LABEL[status] || status}</span>;
}

export function formatDateTime(value) {
  if (!value) return '';
  return new Date(value).toLocaleString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit',
  });
}

export function formatDate(value) {
  if (!value) return '';
  // DATE columns arrive as "YYYY-MM-DD"; format without shifting time zones.
  const [y, m, d] = String(value).split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}
