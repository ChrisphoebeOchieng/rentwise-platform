import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Clock3, Plus, RefreshCw, Send, Wrench, X } from "lucide-react";
import { apiRequest } from "../services/api";
import "../styles/tenant-maintenance.css";

function formatDate(value) {
  if (!value) return "Not available";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not available";
  return new Intl.DateTimeFormat("en-KE", {
    day: "numeric", month: "short", year: "numeric",
  }).format(date);
}

function MaintenanceStatus({ status }) {
  const value = String(status || "pending").toLowerCase().replaceAll("_", "-");
  return <span className={`tm-status tm-status--${value}`}>{value.replaceAll("-", " ")}</span>;
}

export default function TenantMaintenancePanel() {
  const [requests, setRequests] = useState([]);
  const [properties, setProperties] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [expandedId, setExpandedId] = useState(null);
  const [form, setForm] = useState({
    property_id: "", description: "", priority: "medium",
  });

  async function loadRequests() {
    try {
      setLoading(true);
      setError("");
      const data = await apiRequest("/tenant/maintenance");
      setRequests(data.requests || []);
      setProperties(data.properties || []);
      setForm((current) => ({
        ...current,
        property_id: current.property_id || (
          data.properties?.length === 1
            ? String(data.properties[0].property_id)
            : ""
        ),
      }));
    } catch (err) {
      setError(err.message || "Unable to load maintenance requests.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadRequests();
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!form.description.trim()) {
      setError("Please describe the maintenance issue.");
      return;
    }
    if (!properties.length) {
      setError("An active tenancy is required before you can submit a request.");
      return;
    }
    if (properties.length > 1 && !form.property_id) {
      setError("Please select the property for this request.");
      return;
    }

    try {
      setSubmitting(true);
      const payload = {
        description: form.description.trim(),
        priority: form.priority,
        ...(form.property_id ? { property_id: Number(form.property_id) } : {}),
      };
      const data = await apiRequest("/tenant/maintenance", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setRequests((current) => [data.request, ...current]);
      setForm((current) => ({ ...current, description: "", priority: "medium" }));
      setShowForm(false);
      setSuccess(data.message || "Your maintenance request has been submitted.");
    } catch (err) {
      setError(err.message || "Your request could not be submitted.");
    } finally {
      setSubmitting(false);
    }
  }

  const pendingCount = requests.filter((item) => item.request_status === "pending").length;
  const activeCount = requests.filter((item) => item.request_status === "in_progress").length;
  const resolvedCount = requests.filter((item) => item.request_status === "resolved").length;

  return (
    <section className="tenant-panel tm-panel" id="maintenance">
      <div className="tenant-panel__heading tm-heading">
        <div>
          <span className="tenant-eyebrow">PROPERTY CARE</span>
          <h2>Maintenance requests</h2>
          <p className="tm-intro">Report an issue and follow its progress with your landlord.</p>
        </div>
        <button
          className="tm-new-button"
          onClick={() => { setShowForm((value) => !value); setError(""); setSuccess(""); }}
          disabled={!properties.length && !loading}
        >
          {showForm ? <X size={16} /> : <Plus size={16} />}
          {showForm ? "Close form" : "New request"}
        </button>
      </div>

      <div className="tm-summary">
        <div><span>Total requests</span><strong>{requests.length}</strong></div>
        <div><span>Awaiting action</span><strong>{pendingCount}</strong></div>
        <div><span>In progress</span><strong>{activeCount}</strong></div>
        <div><span>Resolved</span><strong>{resolvedCount}</strong></div>
      </div>

      {error && <div className="tm-alert tm-alert--error"><AlertCircle size={17} />{error}</div>}
      {success && <div className="tm-alert tm-alert--success"><CheckCircle2 size={17} />{success}</div>}

      {showForm && (
        <form className="tm-form" onSubmit={handleSubmit}>
          <div className="tm-form-heading">
            <div><span className="tenant-eyebrow">NEW REQUEST</span><h3>What needs attention?</h3></div>
          </div>

          {properties.length > 1 && (
            <label className="tm-field">
              <span>Rental property</span>
              <select
                value={form.property_id}
                onChange={(event) => setForm({ ...form, property_id: event.target.value })}
                required
              >
                <option value="">Select your property</option>
                {properties.map((property) => (
                  <option key={property.property_id} value={property.property_id}>
                    {property.property_name} — {property.location}
                  </option>
                ))}
              </select>
            </label>
          )}

          {properties.length === 1 && (
            <div className="tm-selected-property">
              <span>Your rental property</span>
              <strong>{properties[0].property_name}</strong>
              <small>{properties[0].location}</small>
            </div>
          )}

          <label className="tm-field">
            <span>Describe the issue</span>
            <textarea
              rows="4"
              maxLength="5000"
              placeholder="Tell us what needs repair or attention..."
              value={form.description}
              onChange={(event) => setForm({ ...form, description: event.target.value })}
              required
            />
            <small>{form.description.length}/5000 characters</small>
          </label>

          <label className="tm-field">
            <span>Priority</span>
            <select
              value={form.priority}
              onChange={(event) => setForm({ ...form, priority: event.target.value })}
            >
              <option value="low">Low — Can wait</option>
              <option value="medium">Medium — Needs attention</option>
              <option value="high">High — Needs prompt attention</option>
              <option value="urgent">Urgent — Requires immediate attention</option>
            </select>
          </label>

          <div className="tm-form-actions">
            <button type="button" className="tm-cancel-button" onClick={() => setShowForm(false)}>Cancel</button>
            <button type="submit" className="tm-submit-button" disabled={submitting}>
              {submitting ? <RefreshCw size={16} className="tm-spin" /> : <Send size={15} />}
              {submitting ? "Submitting..." : "Submit request"}
            </button>
          </div>
        </form>
      )}

      {!loading && !properties.length && (
        <div className="tm-empty">
          <Wrench size={23} />
          <strong>No active rental property</strong>
          <p>You need an active tenancy to submit a maintenance request.</p>
        </div>
      )}

      <div className="tm-history-heading">
        <div><span className="tenant-eyebrow">YOUR RECORDS</span><h3>Request history</h3></div>
        <button className="tm-refresh" onClick={loadRequests} disabled={loading} aria-label="Refresh requests">
          <RefreshCw size={16} className={loading ? "tm-spin" : ""} />
        </button>
      </div>

      {loading ? (
        <div className="tm-loading"><RefreshCw size={18} className="tm-spin" /> Loading your requests...</div>
      ) : requests.length ? (
        <div className="tm-request-list">
          {requests.map((item) => (
            <article className="tm-request" key={item.request_id}>
              <div className="tm-request-top">
                <div className="tm-request-icon"><Wrench size={18} /></div>
                <div className="tm-request-main">
                  <strong>{item.property?.property_name || "Rental property"}</strong>
                  <span>{formatDate(item.request_date)} · Request #{item.request_id}</span>
                </div>
                <MaintenanceStatus status={item.request_status} />
              </div>
              <p className="tm-request-description">{item.description}</p>
              <div className="tm-request-meta">
                <span className={`tm-priority tm-priority--${item.priority}`}>{item.priority} priority</span>
                <button
                  className="tm-details-button"
                  onClick={() => setExpandedId(expandedId === item.request_id ? null : item.request_id)}
                >
                  {expandedId === item.request_id ? "Hide details" : "View details"}
                </button>
              </div>
              {expandedId === item.request_id && (
                <div className="tm-resolution">
                  <span>LANDLORD UPDATE</span>
                  {item.resolution_details
                    ? <p>{item.resolution_details}</p>
                    : <p className="tm-no-update"><Clock3 size={15} /> No resolution update has been provided yet.</p>}
                </div>
              )}
            </article>
          ))}
        </div>
      ) : (
        <div className="tm-empty">
          <Wrench size={23} />
          <strong>No maintenance requests yet</strong>
          <p>When something needs attention, submit a request and track its progress here.</p>
        </div>
      )}
    </section>
  );
}
