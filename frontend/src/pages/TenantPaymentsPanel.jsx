import { useEffect, useMemo, useState } from "react";
import {
  CreditCard, Wallet, CheckCircle2, Clock3, Search,
  RefreshCw, Eye, X, Receipt, AlertCircle,
} from "lucide-react";
import { apiRequest } from "../services/api";

const money = (value) =>
  new Intl.NumberFormat("en-KE", {
    style: "currency",
    currency: "KES",
    maximumFractionDigits: 2,
  }).format(Number(value || 0));

const formatDate = (value) => {
  if (!value) return "Not recorded";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not recorded";
  return date.toLocaleDateString("en-KE", {
    day: "numeric", month: "short", year: "numeric",
  });
};

const statusText = {
  paid: "Paid",
  partial: "Partially paid",
  pending: "Pending",
};

export default function TenantPaymentsPanel() {
  const [payments, setPayments] = useState([]);
  const [summary, setSummary] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [selected, setSelected] = useState(null);

  async function loadPayments() {
    setLoading(true);
    setError("");
    try {
      const result = await apiRequest("/tenant/payments");
      setPayments(result.payments || []);
      setSummary(result.summary || {});
    } catch (err) {
      setError(err.message || "Unable to load your payment history.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPayments();
  }, []);

  const filteredPayments = useMemo(() => {
    const term = search.trim().toLowerCase();

    return payments.filter((payment) => {
      const matchesStatus = !status || payment.payment_status === status;
      const searchable = [
        payment.property?.property_name,
        payment.property?.location,
        payment.payment_method,
        payment.transaction_reference,
      ].join(" ").toLowerCase();

      return matchesStatus && (!term || searchable.includes(term));
    });
  }, [payments, search, status]);

  return (
    <section className="tenant-payments-panel" id="payments">
      <div className="tenant-payments-heading">
        <div>
          <span className="tenant-eyebrow">FINANCIAL RECORDS</span>
          <h2>Payment history</h2>
          <p>Review your rent payments and remaining balances.</p>
        </div>
        <button
          type="button"
          className="tenant-payment-refresh"
          onClick={loadPayments}
          disabled={loading}
          aria-label="Refresh payment history"
          title="Refresh"
        >
          <RefreshCw size={17} className={loading ? "tenant-payment-spin" : ""} />
        </button>
      </div>

      <div className="tenant-payment-summary">
        <article className="tenant-payment-summary-card">
          <span className="tenant-payment-summary-icon"><Wallet size={18} /></span>
          <span>Total paid</span>
          <strong>{money(summary.total_paid)}</strong>
        </article>
        <article className="tenant-payment-summary-card">
          <span className="tenant-payment-summary-icon tenant-payment-summary-icon--gold"><CreditCard size={18} /></span>
          <span>Outstanding balance</span>
          <strong>{money(summary.outstanding_balance)}</strong>
        </article>
        <article className="tenant-payment-summary-card">
          <span className="tenant-payment-summary-icon tenant-payment-summary-icon--green"><CheckCircle2 size={18} /></span>
          <span>Fully paid</span>
          <strong>{summary.paid_count ?? 0}</strong>
        </article>
        <article className="tenant-payment-summary-card">
          <span className="tenant-payment-summary-icon tenant-payment-summary-icon--orange"><Clock3 size={18} /></span>
          <span>Pending / partial</span>
          <strong>{(summary.pending_count ?? 0) + (summary.partial_count ?? 0)}</strong>
        </article>
      </div>

      <div className="tenant-payment-records">
        <div className="tenant-payment-records-heading">
          <div>
            <h3>All transactions</h3>
            <span>{filteredPayments.length} of {payments.length} records</span>
          </div>
        </div>

        <div className="tenant-payment-filters">
          <label className="tenant-payment-search">
            <Search size={16} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search property or reference"
            />
          </label>
          <select value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">All statuses</option>
            <option value="paid">Paid</option>
            <option value="partial">Partially paid</option>
            <option value="pending">Pending</option>
          </select>
        </div>

        {error && (
          <div className="tenant-payment-error">
            <AlertCircle size={17} />
            <span>{error}</span>
            <button type="button" onClick={loadPayments}>Try again</button>
          </div>
        )}

        {loading ? (
          <div className="tenant-payment-empty">
            <RefreshCw size={23} className="tenant-payment-spin" />
            <span>Loading your payment history...</span>
          </div>
        ) : !error && filteredPayments.length === 0 ? (
          <div className="tenant-payment-empty">
            <Receipt size={28} />
            <strong>{payments.length ? "No matching payments" : "No payment records yet"}</strong>
            <span>
              {payments.length
                ? "Try changing your search or status filter."
                : "Your rent payment records will appear here once they are recorded."}
            </span>
          </div>
        ) : (
          <div className="tenant-payment-list">
            {filteredPayments.map((payment) => (
              <article className="tenant-payment-row" key={payment.payment_id}>
                <span className="tenant-payment-row-icon"><CreditCard size={18} /></span>
                <div className="tenant-payment-row-main">
                  <strong>{payment.property?.property_name || "Rental property"}</strong>
                  <span>{payment.property?.location || "Property location unavailable"}</span>
                  <small>{formatDate(payment.payment_date)}</small>
                </div>
                <div className="tenant-payment-row-amount">
                  <strong>{money(payment.amount_paid)}</strong>
                  <span>of {money(payment.amount_due)}</span>
                </div>
                <div className="tenant-payment-row-status">
                  <span className={`tenant-status tenant-status--${payment.payment_status}`}>
                    {statusText[payment.payment_status] || payment.payment_status}
                  </span>
                  <small>Balance: {money(payment.balance)}</small>
                </div>
                <button
                  type="button"
                  className="tenant-payment-view"
                  onClick={() => setSelected(payment)}
                  aria-label={`View payment ${payment.payment_id}`}
                >
                  <Eye size={17} />
                </button>
              </article>
            ))}
          </div>
        )}
      </div>

      {selected && (
        <div
          className="tenant-payment-overlay"
          onMouseDown={(event) => event.target === event.currentTarget && setSelected(null)}
        >
          <section className="tenant-payment-modal">
            <div className="tenant-payment-modal-heading">
              <div>
                <span className="tenant-eyebrow">TRANSACTION DETAILS</span>
                <h3>Payment #{selected.payment_id}</h3>
              </div>
              <button type="button" onClick={() => setSelected(null)} aria-label="Close">
                <X size={19} />
              </button>
            </div>

            <div className="tenant-payment-detail-property">
              <strong>{selected.property?.property_name || "Rental property"}</strong>
              <span>{selected.property?.location || "Location unavailable"}</span>
            </div>

            <div className="tenant-payment-detail-grid">
              <div><span>Amount due</span><strong>{money(selected.amount_due)}</strong></div>
              <div><span>Amount paid</span><strong>{money(selected.amount_paid)}</strong></div>
              <div><span>Outstanding balance</span><strong>{money(selected.balance)}</strong></div>
              <div><span>Payment status</span><strong>{statusText[selected.payment_status] || selected.payment_status}</strong></div>
              <div><span>Payment method</span><strong>{selected.payment_method || "Not recorded"}</strong></div>
              <div><span>Transaction reference</span><strong>{selected.transaction_reference || "Not recorded"}</strong></div>
              <div><span>Payment date</span><strong>{formatDate(selected.payment_date)}</strong></div>
              <div><span>Record created</span><strong>{formatDate(selected.created_at)}</strong></div>
            </div>

            <button type="button" className="tenant-payment-close" onClick={() => setSelected(null)}>
              Close details
            </button>
          </section>
        </div>
      )}
    </section>
  );
}
