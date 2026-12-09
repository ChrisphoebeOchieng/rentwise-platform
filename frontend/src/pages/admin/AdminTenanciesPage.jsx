import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Search, RefreshCw, FileText, CheckCircle2, Clock3,
  XCircle, Eye, X, CalendarDays, UserRound, Building2,
  MapPin, Phone, Mail, Plus, AlertCircle
} from "lucide-react";
import { apiRequest } from "../../services/api";

const money = value => new Intl.NumberFormat("en-KE", {
  style: "currency", currency: "KES", maximumFractionDigits: 0
}).format(Number(value || 0));

const date = value => value
  ? new Intl.DateTimeFormat("en-KE", {
      day: "numeric", month: "short", year: "numeric"
    }).format(new Date(value))
  : "—";

function Status({ value }) {
  return <span className={`rw-tenancy-status rw-tenancy-status--${value}`}>
    <span />{value?.charAt(0).toUpperCase() + value?.slice(1)}
  </span>;
}

export default function AdminTenanciesPage() {
  const [items, setItems] = useState([]);
  const [stats, setStats] = useState({});
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selected, setSelected] = useState(null);
  const [applications, setApplications] = useState([]);
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [applicationId, setApplicationId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [rent, setRent] = useState("");
  const [actionLoading, setActionLoading] = useState(false);

  const load = useCallback(async (refresh = false) => {
    refresh ? setRefreshing(true) : setLoading(true);
    setError("");
    try {
      const data = await apiRequest(
        `/admin/tenancies${status ? `?status=${status}` : ""}`
      );
      setItems(data.tenancies || []);
      setStats(data.stats || {});
    } catch (err) {
      setError(err.message || "Unable to load tenancies.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [status]);

  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return items.filter(item =>
      !term ||
      item.tenant?.full_name?.toLowerCase().includes(term) ||
      item.tenant?.email?.toLowerCase().includes(term) ||
      item.landlord?.full_name?.toLowerCase().includes(term) ||
      item.property?.property_name?.toLowerCase().includes(term) ||
      item.property?.location?.toLowerCase().includes(term)
    );
  }, [items, search]);

  async function openCreate() {
    setError("");
    try {
      const data = await apiRequest("/admin/applications?status=approved");
      setApplications((data.applications || []).filter(item => !item.tenancy));
      setApplicationId("");
      setStartDate("");
      setEndDate("");
      setRent("");
      setShowCreate(true);
    } catch (err) {
      setError(err.message || "Unable to load approved applications.");
    }
  }

  async function createTenancy(event) {
    event.preventDefault();
    if (!applicationId || !startDate) return;
    setCreating(true);
    setError("");
    try {
      const data = await apiRequest("/admin/tenancies", {
        method: "POST",
        body: JSON.stringify({
          application_id: Number(applicationId),
          start_date: startDate,
          end_date: endDate || null,
          ...(rent ? { monthly_rent: rent } : {})
        })
      });
      setNotice(data.message || "Tenancy created.");
      setShowCreate(false);
      await load(true);
    } catch (err) {
      setError(err.message || "Unable to create tenancy.");
    } finally {
      setCreating(false);
    }
  }

  async function changeStatus(nextStatus) {
    if (!selected || !window.confirm(`Are you sure you want to mark this tenancy as ${nextStatus}?`)) return;
    setActionLoading(true);
    setError("");
    try {
      await apiRequest(`/admin/tenancies/${selected.tenancy_id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ tenancy_status: nextStatus })
      });
      setSelected(null);
      setNotice(`Tenancy ${nextStatus} successfully.`);
      await load(true);
    } catch (err) {
      setError(err.message || "Unable to update tenancy.");
    } finally {
      setActionLoading(false);
    }
  }

  return <div className="rw-tenancies">
    <div className="rw-tenancies-heading">
      <div>
        <span className="rw-tenancies-eyebrow">RENTAL OPERATIONS</span>
        <h2>Tenancy management</h2>
        <p>Monitor rental agreements and manage active tenancies.</p>
      </div>
      <div className="rw-tenancies-actions">
        <button className="rw-tenancy-button rw-tenancy-button--light" onClick={() => load(true)} disabled={refreshing}>
          <RefreshCw size={16} /> {refreshing ? "Refreshing" : "Refresh"}
        </button>
        <button className="rw-tenancy-button" onClick={openCreate}>
          <Plus size={17} /> Create tenancy
        </button>
      </div>
    </div>

    {notice && <div className="rw-tenancy-notice"><CheckCircle2 size={17}/>{notice}<button onClick={() => setNotice("")}><X size={16}/></button></div>}
    {error && <div className="rw-tenancy-error"><AlertCircle size={17}/>{error}<button onClick={() => setError("")}><X size={16}/></button></div>}

    <div className="rw-tenancy-metrics">
      {[
        ["Total tenancies", stats.total, FileText],
        ["Active", stats.active, CheckCircle2],
        ["Ended", stats.ended, Clock3],
        ["Terminated", stats.terminated, XCircle]
      ].map(([label, value, Icon]) => <article key={label}>
        <span><Icon size={19}/></span><div><small>{label}</small><strong>{value ?? 0}</strong></div>
      </article>)}
    </div>

    <section className="rw-tenancy-panel">
      <div className="rw-tenancy-toolbar">
        <div><h3>Rental agreements</h3><p>{filtered.length} records</p></div>
        <div className="rw-tenancy-filters">
          <label><Search size={17}/><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search tenant, landlord or property"/></label>
          <select value={status} onChange={e => setStatus(e.target.value)}>
            <option value="">All statuses</option><option value="active">Active</option>
            <option value="ended">Ended</option><option value="terminated">Terminated</option>
          </select>
        </div>
      </div>

      {loading ? <div className="rw-tenancy-empty">Loading tenancies…</div> :
       filtered.length === 0 ? <div className="rw-tenancy-empty"><FileText size={28}/><strong>No tenancies found</strong><span>Approved applications can be converted into tenancy records.</span></div> :
       <div className="rw-tenancy-table-wrap"><table className="rw-tenancy-table">
        <thead><tr><th>Tenant</th><th>Property</th><th>Landlord</th><th>Monthly rent</th><th>Start date</th><th>Status</th><th></th></tr></thead>
        <tbody>{filtered.map(item => <tr key={item.tenancy_id}>
          <td><strong>{item.tenant?.full_name}</strong><small>{item.tenant?.email}</small></td>
          <td><strong>{item.property?.property_name}</strong><small>{item.property?.location}</small></td>
          <td>{item.landlord?.full_name}</td>
          <td className="rw-tenancy-money">{money(item.monthly_rent)}</td>
          <td>{date(item.start_date)}</td>
          <td><Status value={item.tenancy_status}/></td>
          <td><button className="rw-tenancy-view" onClick={() => setSelected(item)} aria-label="View tenancy"><Eye size={17}/></button></td>
        </tr>)}</tbody>
       </table></div>}
    </section>

    {selected && <div className="rw-tenancy-overlay" onClick={() => setSelected(null)}>
      <section className="rw-tenancy-modal" onClick={e => e.stopPropagation()}>
        <header><div><span>AGREEMENT DETAILS</span><h3>Tenancy #{selected.tenancy_id}</h3></div><button onClick={() => setSelected(null)}><X/></button></header>
        <Status value={selected.tenancy_status}/>
        <div className="rw-tenancy-detail-grid">
          <div><UserRound/><small>Tenant</small><strong>{selected.tenant?.full_name}</strong><span>{selected.tenant?.email}</span><span>{selected.tenant?.phone_number || "No phone provided"}</span></div>
          <div><Building2/><small>Property</small><strong>{selected.property?.property_name}</strong><span>{selected.property?.location}</span></div>
          <div><UserRound/><small>Landlord</small><strong>{selected.landlord?.full_name}</strong><span>{selected.landlord?.email}</span></div>
          <div><CalendarDays/><small>Agreement dates</small><strong>{date(selected.start_date)} – {date(selected.end_date)}</strong><span>Created {date(selected.created_at)}</span></div>
        </div>
        <div className="rw-tenancy-rent"><span>Monthly rent</span><strong>{money(selected.monthly_rent)}</strong></div>
        <p className="rw-tenancy-payment-note">{selected.payment_count} recorded payment(s) linked to this tenancy.</p>
        {selected.tenancy_status === "active" && <div className="rw-tenancy-modal-actions">
          <button disabled={actionLoading} onClick={() => changeStatus("ended")}>End tenancy</button>
          <button disabled={actionLoading} onClick={() => changeStatus("terminated")}>Terminate tenancy</button>
        </div>}
      </section>
    </div>}

    {showCreate && <div className="rw-tenancy-overlay" onClick={() => !creating && setShowCreate(false)}>
      <form className="rw-tenancy-modal rw-tenancy-create" onSubmit={createTenancy} onClick={e => e.stopPropagation()}>
        <header><div><span>NEW RENTAL AGREEMENT</span><h3>Create tenancy</h3></div><button type="button" onClick={() => setShowCreate(false)}><X/></button></header>
        <label>Approved application<select required value={applicationId} onChange={e => {
          setApplicationId(e.target.value);
          const chosen = applications.find(item => String(item.application_id) === e.target.value);
          setRent(chosen?.property?.monthly_rent || "");
        }}><option value="">Select an application</option>{applications.map(item => <option key={item.application_id} value={item.application_id}>#{item.application_id} · {item.applicant?.full_name} · {item.property?.property_name}</option>)}</select></label>
        {applications.length === 0 && <p className="rw-tenancy-payment-note">There are no approved applications available without an existing tenancy.</p>}
        <label>Start date<input type="date" required value={startDate} onChange={e => setStartDate(e.target.value)}/></label>
        <label>End date (optional)<input type="date" min={startDate || undefined} value={endDate} onChange={e => setEndDate(e.target.value)}/></label>
        <label>Monthly rent (KES)<input type="number" min="1" step="0.01" required value={rent} onChange={e => setRent(e.target.value)}/></label>
        <button className="rw-tenancy-button" disabled={creating || !applications.length}>{creating ? "Creating…" : "Create tenancy"}</button>
      </form>
    </div>}
  </div>;
}
