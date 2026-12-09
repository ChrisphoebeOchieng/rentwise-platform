import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Search, RefreshCw, CalendarDays, CheckCircle2, Clock3,
  XCircle, Plus, Eye, Pencil, X, AlertCircle, Building2,
  MapPin, UserRound, Wallet, FileText, Ban, Check, ChevronDown
} from "lucide-react";
import { apiRequest } from "../services/api";
import "../styles/landlord-tenancies.css";

const filters = ["all", "active", "ended", "terminated"];

const money = (value) => new Intl.NumberFormat("en-KE", {
  style: "currency", currency: "KES", maximumFractionDigits: 0,
}).format(Number(value || 0));

const dateLabel = (value) => {
  if (!value) return "Not specified";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Not specified"
    : new Intl.DateTimeFormat("en-KE", {
        day: "numeric", month: "short", year: "numeric",
      }).format(date);
};

function Status({ value }) {
  const status = (value || "active").toLowerCase();
  const Icon = status === "active" ? CheckCircle2 : status === "ended" ? Clock3 : XCircle;
  return <span className={`landlord-tenancy-status is-${status}`}>
    <Icon size={14} /> {status.charAt(0).toUpperCase() + status.slice(1)}
  </span>;
}

function Field({ label, children }) {
  return <label className="landlord-tenancy-field">
    <span>{label}</span>{children}
  </label>;
}

export default function LandlordTenanciesPage() {
  const [tenancies, setTenancies] = useState([]);
  const [stats, setStats] = useState({ total: 0, active: 0, ended: 0, terminated: 0 });
  const [applications, setApplications] = useState([]);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [selected, setSelected] = useState(null);
  const [modal, setModal] = useState("");
  const [form, setForm] = useState({ application_id: "", start_date: "", end_date: "", monthly_rent: "" });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadTenancies = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (filter !== "all") params.set("status", filter);
      if (search.trim()) params.set("search", search.trim());
      const query = params.toString();
      const data = await apiRequest(`/landlord/tenancies${query ? `?${query}` : ""}`);
      setTenancies(data.tenancies || []);
      setStats(data.stats || { total: data.total || 0, active: 0, ended: 0, terminated: 0 });
    } catch (err) {
      setError(err.message || "Unable to load tenancies.");
    } finally {
      setLoading(false);
    }
  }, [filter, search]);

  useEffect(() => {
    const timer = window.setTimeout(loadTenancies, 250);
    return () => window.clearTimeout(timer);
  }, [loadTenancies]);

  const loadApprovedApplications = useCallback(async () => {
    try {
      const data = await apiRequest("/landlord/applications?status=approved");
      setApplications((data.applications || []).filter((item) => !item.tenancy));
    } catch (err) {
      setError(err.message || "Unable to load approved applications.");
    }
  }, []);

  function updateForm(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function openCreate() {
    setForm({ application_id: "", start_date: "", end_date: "", monthly_rent: "" });
    setModal("create");
    setError("");
    setNotice("");
    loadApprovedApplications();
  }

  function chooseApplication(id) {
    const application = applications.find((item) => String(item.application_id) === String(id));
    setForm((current) => ({
      ...current,
      application_id: id,
      monthly_rent: application?.property?.monthly_rent ?? "",
    }));
  }

  async function openDetails(item) {
    setError("");
    setModal("details");
    setSelected(item);
    try {
      const data = await apiRequest(`/landlord/tenancies/${item.tenancy_id}`);
      setSelected(data.tenancy || data);
    } catch (err) {
      setError(err.message || "Unable to load tenancy details.");
    }
  }

  function openEdit() {
    if (!selected) return;
    setForm({
      application_id: selected.application_id,
      start_date: selected.start_date || "",
      end_date: selected.end_date || "",
      monthly_rent: selected.monthly_rent || "",
    });
    setModal("edit");
    setError("");
  }

  async function submitTenancy(event) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      const isEdit = modal === "edit";
      const payload = {
        start_date: form.start_date,
        end_date: form.end_date || null,
        monthly_rent: Number(form.monthly_rent),
      };
      if (!isEdit) payload.application_id = Number(form.application_id);

      await apiRequest(
        isEdit ? `/landlord/tenancies/${selected.tenancy_id}` : "/landlord/tenancies",
        { method: isEdit ? "PATCH" : "POST", body: JSON.stringify(payload) },
      );
      setModal("");
      setSelected(null);
      setNotice(isEdit ? "Tenancy updated successfully." : "Tenancy created successfully. The tenant has been notified.");
      await loadTenancies();
    } catch (err) {
      setError(err.message || "Unable to save tenancy.");
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(status) {
    if (!selected || saving) return;
    const action = status === "ended" ? "end" : "terminate";
    if (!window.confirm(`Are you sure you want to ${action} this tenancy?`)) return;

    setSaving(true);
    setError("");
    try {
      await apiRequest(`/landlord/tenancies/${selected.tenancy_id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ tenancy_status: status }),
      });
      setModal("");
      setSelected(null);
      setNotice(`Tenancy ${status} successfully. The tenant has been notified.`);
      await loadTenancies();
    } catch (err) {
      setError(err.message || "Unable to update tenancy status.");
    } finally {
      setSaving(false);
    }
  }

  const availableApplications = useMemo(() => applications, [applications]);

  return (
    <section className="landlord-tenancies-page">
      <div className="landlord-tenancies-intro">
        <div>
          <span className="landlord-tenancies-eyebrow">PROPERTY MANAGEMENT</span>
          <h2>Tenancies</h2>
          <p>Manage leases, rental terms and tenant occupancy across your properties.</p>
        </div>
        <div className="landlord-tenancies-actions">
          <button className="landlord-tenancy-refresh" onClick={loadTenancies} disabled={loading}>
            <RefreshCw size={16} className={loading ? "is-spinning" : ""} /> Refresh
          </button>
          <button className="landlord-tenancy-primary" onClick={openCreate}>
            <Plus size={17} /> Create tenancy
          </button>
        </div>
      </div>

      {notice && <div className="landlord-tenancy-alert success">
        <CheckCircle2 size={17} /> {notice}
        <button onClick={() => setNotice("")} aria-label="Dismiss"><X size={16} /></button>
      </div>}
      {error && <div className="landlord-tenancy-alert error">
        <AlertCircle size={17} /> {error}
        <button onClick={() => setError("")} aria-label="Dismiss"><X size={16} /></button>
      </div>}

      <div className="landlord-tenancy-metrics">
        <article><span className="metric-icon"><FileText size={19} /></span><div><small>Total tenancies</small><strong>{stats.total ?? 0}</strong></div></article>
        <article><span className="metric-icon active"><CheckCircle2 size={19} /></span><div><small>Active</small><strong>{stats.active ?? 0}</strong></div></article>
        <article><span className="metric-icon ended"><Clock3 size={19} /></span><div><small>Ended</small><strong>{stats.ended ?? 0}</strong></div></article>
        <article><span className="metric-icon terminated"><XCircle size={19} /></span><div><small>Terminated</small><strong>{stats.terminated ?? 0}</strong></div></article>
      </div>

      <div className="landlord-tenancy-toolbar">
        <div className="landlord-tenancy-search">
          <Search size={18} />
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search tenant or property..." />
          {search && <button onClick={() => setSearch("")} aria-label="Clear search"><X size={15} /></button>}
        </div>
        <div className="landlord-tenancy-filters">
          {filters.map((item) => <button key={item} onClick={() => setFilter(item)} className={filter === item ? "active" : ""}>
            {item.charAt(0).toUpperCase() + item.slice(1)}
          </button>)}
        </div>
      </div>

      <div className="landlord-tenancy-table-wrap">
        <div className="landlord-tenancy-table-heading">
          <div><h3>Tenancy records</h3><p>{tenancies.length} {tenancies.length === 1 ? "record" : "records"} found</p></div>
        </div>
        {loading ? <div className="landlord-tenancy-state"><RefreshCw className="is-spinning" size={22} /><span>Loading tenancy records...</span></div>
        : tenancies.length === 0 ? <div className="landlord-tenancy-state">
            <CalendarDays size={30} />
            <strong>No tenancies found</strong>
            <span>{filter !== "all" || search ? "Try changing your search or filter." : "Create a tenancy from an approved application to get started."}</span>
            {!search && filter === "all" && <button className="landlord-tenancy-primary" onClick={openCreate}><Plus size={16} /> Create tenancy</button>}
          </div>
        : <div className="landlord-tenancy-table-scroll">
            <table className="landlord-tenancy-table">
              <thead><tr><th>TENANT</th><th>PROPERTY</th><th>LEASE PERIOD</th><th>MONTHLY RENT</th><th>STATUS</th><th>PAYMENTS</th><th></th></tr></thead>
              <tbody>{tenancies.map((item) => <tr key={item.tenancy_id}>
                <td><div className="tenancy-person"><span className="tenancy-avatar">{(item.tenant?.full_name || "T").split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase()}</span><div><strong>{item.tenant?.full_name || "Tenant"}</strong><small>{item.tenant?.email || "—"}</small></div></div></td>
                <td><div className="tenancy-property"><strong>{item.property?.property_name || "Property"}</strong><small><MapPin size={12} />{item.property?.location || "Location unavailable"}</small></div></td>
                <td><div className="tenancy-dates"><strong>{dateLabel(item.start_date)}</strong><small>to {dateLabel(item.end_date)}</small></div></td>
                <td className="tenancy-rent">{money(item.monthly_rent)}</td>
                <td><Status value={item.tenancy_status} /></td>
                <td><span className="tenancy-payment-count">{item.payment_count ?? 0}</span></td>
                <td><button className="tenancy-view-button" onClick={() => openDetails(item)} aria-label="View tenancy"><Eye size={17} /></button></td>
              </tr>)}</tbody>
            </table>
          </div>}
      </div>

      {modal && <div className="landlord-tenancy-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) setModal(""); }}>
        <div className="landlord-tenancy-modal">
          <div className="landlord-tenancy-modal-head">
            <div><span>RENTWISE / TENANCIES</span><h3>{modal === "create" ? "Create tenancy" : modal === "edit" ? "Edit tenancy terms" : "Tenancy details"}</h3></div>
            <button onClick={() => setModal("")} disabled={saving} aria-label="Close"><X size={20} /></button>
          </div>

          {error && <div className="landlord-tenancy-alert error"><AlertCircle size={16} />{error}</div>}

          {modal === "create" && <form onSubmit={submitTenancy} className="landlord-tenancy-form">
            <p className="landlord-tenancy-form-intro">Create a lease using an approved rental application.</p>
            <Field label="Approved application">
              <select required value={form.application_id} onChange={(event) => chooseApplication(event.target.value)}>
                <option value="">Select an approved application</option>
                {availableApplications.map((item) => <option key={item.application_id} value={item.application_id}>
                  {item.applicant?.full_name || "Applicant"} — {item.property?.property_name || "Property"}
                </option>)}
              </select>
            </Field>
            {availableApplications.length === 0 && <p className="landlord-tenancy-hint">No eligible approved applications are available. Approve an application first.</p>}
            <div className="landlord-tenancy-form-grid">
              <Field label="Lease start date"><input type="date" required value={form.start_date} onChange={(event) => updateForm("start_date", event.target.value)} /></Field>
              <Field label="Lease end date (optional)"><input type="date" value={form.end_date} onChange={(event) => updateForm("end_date", event.target.value)} /></Field>
            </div>
            <Field label="Monthly rent (KES)"><input type="number" min="1" step="0.01" required value={form.monthly_rent} onChange={(event) => updateForm("monthly_rent", event.target.value)} placeholder="e.g. 45000" /></Field>
            <div className="landlord-tenancy-modal-actions">
              <button type="button" className="landlord-tenancy-secondary" onClick={() => setModal("")}>Cancel</button>
              <button type="submit" className="landlord-tenancy-primary" disabled={saving || !availableApplications.length}>{saving ? "Creating..." : "Create tenancy"}</button>
            </div>
          </form>}

          {modal === "edit" && <form onSubmit={submitTenancy} className="landlord-tenancy-form">
            <p className="landlord-tenancy-form-intro">Update the rental terms for this active tenancy.</p>
            <div className="landlord-tenancy-form-grid">
              <Field label="Lease start date"><input type="date" required value={form.start_date} onChange={(event) => updateForm("start_date", event.target.value)} /></Field>
              <Field label="Lease end date (optional)"><input type="date" value={form.end_date} onChange={(event) => updateForm("end_date", event.target.value)} /></Field>
            </div>
            <Field label="Monthly rent (KES)"><input type="number" min="1" step="0.01" required value={form.monthly_rent} onChange={(event) => updateForm("monthly_rent", event.target.value)} /></Field>
            <div className="landlord-tenancy-modal-actions">
              <button type="button" className="landlord-tenancy-secondary" onClick={() => setModal("details")}>Cancel</button>
              <button type="submit" className="landlord-tenancy-primary" disabled={saving}>{saving ? "Saving..." : "Save changes"}</button>
            </div>
          </form>}

          {modal === "details" && selected && <div className="landlord-tenancy-details">
            <div className="landlord-tenancy-detail-banner">
              <div className="tenancy-detail-icon"><Building2 size={22} /></div>
              <div><strong>{selected.property?.property_name || "Property"}</strong><span>{selected.property?.location || "Location unavailable"}</span></div>
              <Status value={selected.tenancy_status} />
            </div>
            <div className="landlord-tenancy-detail-grid">
              <div><small>TENANT</small><strong><UserRound size={15} />{selected.tenant?.full_name || "Tenant"}</strong><span>{selected.tenant?.email || "—"}</span>{selected.tenant?.phone_number && <span>{selected.tenant.phone_number}</span>}</div>
              <div><small>MONTHLY RENT</small><strong><Wallet size={15} />{money(selected.monthly_rent)}</strong></div>
              <div><small>LEASE START</small><strong><CalendarDays size={15} />{dateLabel(selected.start_date)}</strong></div>
              <div><small>LEASE END</small><strong><CalendarDays size={15} />{dateLabel(selected.end_date)}</strong></div>
              <div><small>PAYMENT RECORDS</small><strong><FileText size={15} />{selected.payment_count ?? 0}</strong></div>
              <div><small>TENANCY REFERENCE</small><strong>#{selected.tenancy_id}</strong></div>
            </div>
            {selected.tenancy_status === "active" && <div className="landlord-tenancy-detail-actions">
              <button className="landlord-tenancy-secondary" onClick={openEdit}><Pencil size={15} /> Edit terms</button>
              <button className="landlord-tenancy-end" onClick={() => changeStatus("ended")} disabled={saving}><Check size={15} /> End tenancy</button>
              <button className="landlord-tenancy-terminate" onClick={() => changeStatus("terminated")} disabled={saving}><Ban size={15} /> Terminate</button>
            </div>}
          </div>}
        </div>
      </div>}
    </section>
  );
}
