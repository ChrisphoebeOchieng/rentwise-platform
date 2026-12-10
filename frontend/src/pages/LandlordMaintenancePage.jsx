import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../services/api";
import "../styles/landlord-maintenance.css";

const moneyDate = (value) =>
  value
    ? new Date(value).toLocaleString("en-KE", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";

const statuses = ["pending", "in_progress", "resolved", "rejected"];
const priorities = ["low", "medium", "high", "urgent"];

const label = (value) =>
  (value || "").replaceAll("_", " ").replace(/\b\w/g, (char) => char.toUpperCase());

export default function LandlordMaintenancePage() {
  const [requests, setRequests] = useState([]);
  const [stats, setStats] = useState({});
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [priority, setPriority] = useState("");
  const [selected, setSelected] = useState(null);
  const [editStatus, setEditStatus] = useState("");
  const [resolution, setResolution] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (status) params.set("status", status);
      if (priority) params.set("priority", priority);

      const query = params.toString();
      const data = await apiRequest(
        `/landlord/maintenance${query ? `?${query}` : ""}`
      );
      setRequests(data.requests || []);
      setStats(data.stats || {});
    } catch (err) {
      setError(err.message || "Unable to load maintenance requests.");
    } finally {
      setLoading(false);
    }
  }, [search, status, priority]);

  useEffect(() => {
    const timer = setTimeout(loadRequests, 250);
    return () => clearTimeout(timer);
  }, [loadRequests]);

  const openRequest = async (requestId) => {
    setDetailLoading(true);
    setSelected(null);
    setError("");
    try {
      const data = await apiRequest(`/landlord/maintenance/${requestId}`);
      const item = data.request || data;
      setSelected(item);
      setEditStatus(item.request_status);
      setResolution(item.resolution_details || "");
    } catch (err) {
      setError(err.message || "Unable to load request details.");
    } finally {
      setDetailLoading(false);
    }
  };

  const saveUpdate = async (event) => {
    event.preventDefault();
    if (!selected) return;

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const data = await apiRequest(
        `/landlord/maintenance/${selected.request_id}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            request_status: editStatus,
            resolution_details: resolution,
          }),
        }
      );

      const updated = data.request || {
        ...selected,
        request_status: editStatus,
        resolution_details: resolution,
      };

      setSelected(updated);
      setSuccess("Maintenance request updated successfully.");
      await loadRequests();
    } catch (err) {
      setError(err.message || "Unable to update this request.");
    } finally {
      setSaving(false);
    }
  };

  const closeModal = () => {
    setSelected(null);
    setSuccess("");
  };

  return (
    <main className="landlord-maintenance">
      <header className="maintenance-heading">
        <div>
          <span className="maintenance-eyebrow">PROPERTY MANAGEMENT</span>
          <h1>Maintenance</h1>
          <p>Manage repair requests and keep your properties in good condition.</p>
        </div>
      </header>

      <section className="maintenance-stat-grid">
        <article className="maintenance-stat-card">
          <span>Total requests</span>
          <strong>{stats.total ?? 0}</strong>
          <small>All maintenance requests</small>
        </article>
        <article className="maintenance-stat-card">
          <span>Pending</span>
          <strong>{stats.pending ?? 0}</strong>
          <small>Awaiting attention</small>
        </article>
        <article className="maintenance-stat-card">
          <span>In progress</span>
          <strong>{stats.in_progress ?? 0}</strong>
          <small>Currently being handled</small>
        </article>
        <article className="maintenance-stat-card">
          <span>Resolved</span>
          <strong>{stats.resolved ?? 0}</strong>
          <small>Successfully completed</small>
        </article>
      </section>

      <section className="maintenance-directory">
        <div className="maintenance-directory-heading">
          <div>
            <h2>Maintenance requests</h2>
            <p>Review and manage tenant-reported issues.</p>
          </div>
          <div className="maintenance-filters">
            <input
              type="search"
              placeholder="Search tenant, property or issue"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Search maintenance requests"
            />
            <select value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="">All statuses</option>
              {statuses.map((item) => (
                <option key={item} value={item}>{label(item)}</option>
              ))}
            </select>
            <select value={priority} onChange={(event) => setPriority(event.target.value)}>
              <option value="">All priorities</option>
              {priorities.map((item) => (
                <option key={item} value={item}>{label(item)}</option>
              ))}
            </select>
          </div>
        </div>

        {error && !selected && <div className="maintenance-alert">{error}</div>}

        {loading ? (
          <div className="maintenance-empty">Loading maintenance requests…</div>
        ) : requests.length === 0 ? (
          <div className="maintenance-empty">
            <span className="maintenance-empty-icon">⌂</span>
            <h3>No maintenance requests found</h3>
            <p>Tenant-reported maintenance issues will appear here.</p>
          </div>
        ) : (
          <div className="maintenance-table-wrap">
            <table className="maintenance-table">
              <thead>
                <tr>
                  <th>Issue</th>
                  <th>Property</th>
                  <th>Tenant</th>
                  <th>Priority</th>
                  <th>Status</th>
                  <th>Date reported</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {requests.map((item) => (
                  <tr key={item.request_id}>
                    <td className="maintenance-issue-cell">
                      <strong>{item.description}</strong>
                      <small>Request #{item.request_id}</small>
                    </td>
                    <td>
                      <strong>{item.property?.property_name || "—"}</strong>
                      <small>{item.property?.location || ""}</small>
                    </td>
                    <td>
                      <strong>{item.tenant?.full_name || "—"}</strong>
                      <small>{item.tenant?.phone_number || item.tenant?.email || ""}</small>
                    </td>
                    <td>
                      <span className={`maintenance-priority priority-${item.priority}`}>
                        {label(item.priority)}
                      </span>
                    </td>
                    <td>
                      <span className={`maintenance-status status-${item.request_status}`}>
                        {label(item.request_status)}
                      </span>
                    </td>
                    <td>{moneyDate(item.request_date)}</td>
                    <td>
                      <button
                        className="maintenance-view-button"
                        onClick={() => openRequest(item.request_id)}
                      >
                        Review
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {detailLoading && (
        <div className="maintenance-modal-backdrop">
          <div className="maintenance-modal loading">Loading request…</div>
        </div>
      )}

      {selected && (
        <div className="maintenance-modal-backdrop" onMouseDown={closeModal}>
          <section
            className="maintenance-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="maintenance-modal-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <header className="maintenance-modal-header">
              <div>
                <span className="maintenance-eyebrow">REQUEST #{selected.request_id}</span>
                <h2 id="maintenance-modal-title">Maintenance request</h2>
                <p>Reported {moneyDate(selected.request_date)}</p>
              </div>
              <button className="maintenance-close" onClick={closeModal} aria-label="Close">×</button>
            </header>

            <div className="maintenance-detail-grid">
              <div>
                <small>Property</small>
                <strong>{selected.property?.property_name || "—"}</strong>
                <span>{selected.property?.location || ""}</span>
              </div>
              <div>
                <small>Reported by</small>
                <strong>{selected.tenant?.full_name || "—"}</strong>
                <span>{selected.tenant?.phone_number || selected.tenant?.email || ""}</span>
              </div>
            </div>

            <div className="maintenance-description">
              <small>Issue description</small>
              <p>{selected.description}</p>
            </div>

            <div className="maintenance-detail-tags">
              <span className={`maintenance-priority priority-${selected.priority}`}>
                {label(selected.priority)} priority
              </span>
              <span className={`maintenance-status status-${selected.request_status}`}>
                {label(selected.request_status)}
              </span>
            </div>

            {selected.resolution_details && (
              <div className="maintenance-existing-resolution">
                <small>Previous resolution notes</small>
                <p>{selected.resolution_details}</p>
              </div>
            )}

            <form className="maintenance-update-form" onSubmit={saveUpdate}>
              <h3>Update request</h3>
              <label htmlFor="maintenance-status">Request status</label>
              <select
                id="maintenance-status"
                value={editStatus}
                onChange={(event) => setEditStatus(event.target.value)}
                required
              >
                {statuses.map((item) => (
                  <option key={item} value={item}>{label(item)}</option>
                ))}
              </select>

              <label htmlFor="maintenance-resolution">Resolution notes</label>
              <textarea
                id="maintenance-resolution"
                value={resolution}
                onChange={(event) => setResolution(event.target.value)}
                maxLength={5000}
                rows={4}
                placeholder="Record actions taken, repairs completed or next steps…"
              />
              <small className="maintenance-character-count">
                {resolution.length}/5000 characters
              </small>

              {error && <div className="maintenance-alert">{error}</div>}
              {success && <div className="maintenance-success">{success}</div>}

              <footer className="maintenance-modal-actions">
                <button type="button" className="maintenance-cancel" onClick={closeModal}>
                  Close
                </button>
                <button type="submit" className="maintenance-save" disabled={saving}>
                  {saving ? "Saving…" : "Save update"}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}
    </main>
  );
}
