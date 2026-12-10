import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CreditCard, Search, Plus, RefreshCw, X, ArrowDownLeft,
  Clock3, CheckCircle2, AlertCircle, Eye, Wallet,
} from "lucide-react";
import { apiRequest } from "../services/api";
import "../styles/landlord-payments.css";

const money = (value) =>
  new Intl.NumberFormat("en-KE", {
    style: "currency",
    currency: "KES",
    maximumFractionDigits: 2,
  }).format(Number(value || 0));

const dateLabel = (value) => {
  if (!value) return "Not recorded";
  return new Date(value).toLocaleDateString("en-KE", {
    day: "numeric", month: "short", year: "numeric",
  });
};

const statusLabel = (status) => ({
  paid: "Paid",
  partial: "Partially paid",
  pending: "Pending",
}[status] || status);

export default function LandlordPaymentsPage() {
  const [payments, setPayments] = useState([]);
  const [stats, setStats] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [selected, setSelected] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [form, setForm] = useState({
    tenancy_id: "",
    amount_due: "",
    amount_paid: "0",
    payment_method: "mpesa",
    transaction_reference: "",
    payment_date: new Date().toISOString().slice(0, 10),
  });
  const [tenancies, setTenancies] = useState([]);

  const loadPayments = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const query = new URLSearchParams();
      if (search.trim()) query.set("search", search.trim());
      if (status) query.set("status", status);
      const result = await apiRequest(`/landlord/payments?${query.toString()}`);
      setPayments(result.payments || []);
      setStats(result.stats || {});
    } catch (err) {
      setError(err.message || "Unable to load payment records.");
    } finally {
      setLoading(false);
    }
  }, [search, status]);

  const loadTenancies = useCallback(async () => {
    try {
      const result = await apiRequest("/landlord/tenancies");
      setTenancies(result.tenancies || []);
    } catch {
      setTenancies([]);
    }
  }, []);

  useEffect(() => {
    loadPayments();
  }, [loadPayments]);

  useEffect(() => {
    loadTenancies();
  }, [loadTenancies]);

  const selectedTenancy = useMemo(
    () => tenancies.find((item) => String(item.tenancy_id) === String(form.tenancy_id)),
    [tenancies, form.tenancy_id]
  );

  function openForm() {
    setForm({
      tenancy_id: "",
      amount_due: "",
      amount_paid: "0",
      payment_method: "mpesa",
      transaction_reference: "",
      payment_date: new Date().toISOString().slice(0, 10),
    });
    setFormError("");
    setShowForm(true);
  }

  function handleTenancyChange(value) {
    const tenancy = tenancies.find((item) => String(item.tenancy_id) === value);
    setForm((current) => ({
      ...current,
      tenancy_id: value,
      amount_due: tenancy?.monthly_rent || "",
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setFormError("");

    try {
      const payload = {
        ...form,
        tenancy_id: Number(form.tenancy_id),
        amount_due: Number(form.amount_due),
        amount_paid: Number(form.amount_paid),
        payment_date: form.amount_paid > 0 ? form.payment_date : null,
        transaction_reference: form.transaction_reference.trim() || null,
      };

      const result = await apiRequest("/landlord/payments", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      setShowForm(false);
      setSelected(result.payment);
      await loadPayments();
    } catch (err) {
      setFormError(err.message || "Unable to record payment.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="landlord-payments">
      <div className="landlord-payments__heading">
        <div>
          <span className="landlord-payments__eyebrow">FINANCIAL OVERVIEW</span>
          <h2>Payments</h2>
          <p>Track rent collections and outstanding tenant balances.</p>
        </div>
        <button className="lp-primary-button" onClick={openForm}>
          <Plus size={17} /> Record payment
        </button>
      </div>

      <div className="lp-stat-grid">
        <article className="lp-stat-card">
          <span className="lp-stat-icon"><Wallet size={19} /></span>
          <span className="lp-stat-label">Total collected</span>
          <strong>{money(stats.amount_collected)}</strong>
          <small>Recorded payments</small>
        </article>
        <article className="lp-stat-card">
          <span className="lp-stat-icon lp-stat-icon--gold"><ArrowDownLeft size={19} /></span>
          <span className="lp-stat-label">Outstanding balance</span>
          <strong>{money(stats.outstanding_balance)}</strong>
          <small>Remaining balances</small>
        </article>
        <article className="lp-stat-card">
          <span className="lp-stat-icon lp-stat-icon--green"><CheckCircle2 size={19} /></span>
          <span className="lp-stat-label">Fully paid</span>
          <strong>{stats.paid ?? 0}</strong>
          <small>Payment records</small>
        </article>
        <article className="lp-stat-card">
          <span className="lp-stat-icon lp-stat-icon--orange"><Clock3 size={19} /></span>
          <span className="lp-stat-label">Pending / partial</span>
          <strong>{(stats.pending ?? 0) + (stats.partial ?? 0)}</strong>
          <small>Awaiting full settlement</small>
        </article>
      </div>

      <div className="lp-table-card">
        <div className="lp-table-toolbar">
          <div>
            <h3>Payment records</h3>
            <p>{stats.total ?? payments.length} records in your portfolio</p>
          </div>
          <button className="lp-icon-button" onClick={loadPayments} title="Refresh">
            <RefreshCw size={17} />
          </button>
        </div>

        <div className="lp-filters">
          <label className="lp-search">
            <Search size={17} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search tenant, property or reference"
            />
          </label>
          <select value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">All statuses</option>
            <option value="paid">Paid</option>
            <option value="partial">Partially paid</option>
            <option value="pending">Pending</option>
          </select>
        </div>

        {error && <div className="lp-message lp-message--error">{error}</div>}

        {loading ? (
          <div className="lp-empty"><RefreshCw className="lp-spin" size={22} /> Loading payments...</div>
        ) : payments.length === 0 ? (
          <div className="lp-empty">
            <CreditCard size={30} />
            <strong>No payment records found</strong>
            <span>Payment records will appear here once they are recorded.</span>
          </div>
        ) : (
          <div className="lp-table-wrap">
            <table className="lp-table">
              <thead>
                <tr>
                  <th>Tenant</th>
                  <th>Property</th>
                  <th>Amount due</th>
                  <th>Amount paid</th>
                  <th>Balance</th>
                  <th>Status</th>
                  <th>Payment date</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {payments.map((payment) => (
                  <tr key={payment.payment_id}>
                    <td>
                      <strong>{payment.tenant?.full_name || "Tenant"}</strong>
                      <small>{payment.tenant?.phone_number || payment.tenant?.email}</small>
                    </td>
                    <td>
                      <strong>{payment.property?.property_name}</strong>
                      <small>{payment.property?.location}</small>
                    </td>
                    <td>{money(payment.amount_due)}</td>
                    <td>{money(payment.amount_paid)}</td>
                    <td className="lp-balance">{money(payment.balance)}</td>
                    <td>
                      <span className={`lp-status lp-status--${payment.payment_status}`}>
                        {statusLabel(payment.payment_status)}
                      </span>
                    </td>
                    <td>{dateLabel(payment.payment_date)}</td>
                    <td>
                      <button className="lp-view-button" onClick={() => setSelected(payment)} title="View details">
                        <Eye size={17} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selected && (
        <div className="lp-overlay" onMouseDown={(event) => event.target === event.currentTarget && setSelected(null)}>
          <section className="lp-modal">
            <div className="lp-modal-heading">
              <div>
                <span className="landlord-payments__eyebrow">PAYMENT DETAILS</span>
                <h3>Payment #{selected.payment_id}</h3>
              </div>
              <button className="lp-icon-button" onClick={() => setSelected(null)}><X size={19} /></button>
            </div>
            <div className="lp-detail-person">
              <strong>{selected.tenant?.full_name}</strong>
              <span>{selected.property?.property_name} · {selected.property?.location}</span>
            </div>
            <div className="lp-detail-grid">
              <div><span>Amount due</span><strong>{money(selected.amount_due)}</strong></div>
              <div><span>Amount paid</span><strong>{money(selected.amount_paid)}</strong></div>
              <div><span>Outstanding</span><strong>{money(selected.balance)}</strong></div>
              <div><span>Status</span><strong>{statusLabel(selected.payment_status)}</strong></div>
              <div><span>Payment method</span><strong>{selected.payment_method || "—"}</strong></div>
              <div><span>Transaction reference</span><strong>{selected.transaction_reference || "—"}</strong></div>
              <div><span>Payment date</span><strong>{dateLabel(selected.payment_date)}</strong></div>
              <div><span>Tenant contact</span><strong>{selected.tenant?.phone_number || selected.tenant?.email || "—"}</strong></div>
            </div>
            <button className="lp-secondary-button" onClick={() => setSelected(null)}>Close</button>
          </section>
        </div>
      )}

      {showForm && (
        <div className="lp-overlay" onMouseDown={(event) => event.target === event.currentTarget && setShowForm(false)}>
          <section className="lp-modal lp-modal--form">
            <div className="lp-modal-heading">
              <div>
                <span className="landlord-payments__eyebrow">NEW RECORD</span>
                <h3>Record a payment</h3>
                <p>Enter the rent amount and payment received.</p>
              </div>
              <button className="lp-icon-button" onClick={() => setShowForm(false)}><X size={19} /></button>
            </div>

            {formError && <div className="lp-message lp-message--error">{formError}</div>}

            <form onSubmit={handleSubmit} className="lp-form">
              <label>
                Tenancy
                <select required value={form.tenancy_id} onChange={(event) => handleTenancyChange(event.target.value)}>
                  <option value="">Select a tenant and property</option>
                  {tenancies.map((item) => (
                    <option key={item.tenancy_id} value={item.tenancy_id}>
                      {item.tenant?.full_name || "Tenant"} — {item.property?.property_name || "Property"}
                    </option>
                  ))}
                </select>
              </label>

              {selectedTenancy && (
                <div className="lp-selected-tenancy">
                  <strong>{selectedTenancy.property?.property_name}</strong>
                  <span>{selectedTenancy.tenant?.full_name} · {selectedTenancy.property?.location}</span>
                </div>
              )}

              <div className="lp-form-row">
                <label>
                  Amount due (KES)
                  <input type="number" min="0.01" step="0.01" required value={form.amount_due}
                    onChange={(event) => setForm({ ...form, amount_due: event.target.value })} />
                </label>
                <label>
                  Amount received (KES)
                  <input type="number" min="0" step="0.01" required value={form.amount_paid}
                    onChange={(event) => setForm({ ...form, amount_paid: event.target.value })} />
                </label>
              </div>

              <label>
                Payment method
                <select value={form.payment_method} onChange={(event) => setForm({ ...form, payment_method: event.target.value })}>
                  <option value="mpesa">M-Pesa</option>
                  <option value="cash">Cash</option>
                  <option value="bank_transfer">Bank transfer</option>
                  <option value="cheque">Cheque</option>
                  <option value="other">Other</option>
                </select>
              </label>

              <label>
                Transaction reference <span className="lp-optional">Optional</span>
                <input maxLength="100" value={form.transaction_reference}
                  onChange={(event) => setForm({ ...form, transaction_reference: event.target.value })}
                  placeholder="e.g. M-Pesa transaction code" />
              </label>

              <label>
                Payment date
                <input type="date" value={form.payment_date}
                  onChange={(event) => setForm({ ...form, payment_date: event.target.value })} />
              </label>

              <div className="lp-form-note">
                <AlertCircle size={16} />
                Recording a payment here does not independently verify an M-Pesa transaction.
              </div>

              <div className="lp-form-actions">
                <button type="button" className="lp-secondary-button" onClick={() => setShowForm(false)}>Cancel</button>
                <button type="submit" className="lp-primary-button" disabled={saving}>
                  {saving ? "Saving..." : "Save payment"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </section>
  );
}
