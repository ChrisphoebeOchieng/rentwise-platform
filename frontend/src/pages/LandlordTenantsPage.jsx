import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../services/api";
import "../styles/landlord-tenants.css";

const money = (value) =>
  new Intl.NumberFormat("en-KE", {
    style: "currency",
    currency: "KES",
    maximumFractionDigits: 0,
  }).format(Number(value || 0));

const date = (value) =>
  value
    ? new Date(value).toLocaleDateString("en-KE", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "—";

export default function LandlordTenantsPage() {
  const [tenants, setTenants] = useState([]);
  const [stats, setStats] = useState({});
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState("");

  const loadTenants = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (status) params.set("status", status);
      const query = params.toString();
      const data = await apiRequest(
        `/landlord/tenants${query ? `?${query}` : ""}`
      );
      setTenants(data.tenants || []);
      setStats(data.stats || {});
    } catch (err) {
      setError(err.message || "Unable to load tenants.");
    } finally {
      setLoading(false);
    }
  }, [search, status]);

  useEffect(() => {
    const timer = setTimeout(loadTenants, 250);
    return () => clearTimeout(timer);
  }, [loadTenants]);

  const openTenant = async (tenantId) => {
    setDetailLoading(true);
    setSelected(null);
    try {
      const data = await apiRequest(`/landlord/tenants/${tenantId}`);
      setSelected(data.tenant || data);
    } catch (err) {
      setError(err.message || "Unable to load tenant details.");
    } finally {
      setDetailLoading(false);
    }
  };

  const closeModal = () => setSelected(null);

  return (
    <main className="landlord-tenants">
      <header className="tenants-heading">
        <div>
          <span className="tenants-eyebrow">PROPERTY MANAGEMENT</span>
          <h1>Tenants</h1>
          <p>View the people renting your properties and their tenancy history.</p>
        </div>
      </header>

      <section className="tenant-stat-grid">
        <article className="tenant-stat-card">
          <span>Total tenants</span>
          <strong>{stats.total ?? 0}</strong>
          <small>Across your properties</small>
        </article>
        <article className="tenant-stat-card">
          <span>Active tenancies</span>
          <strong>{stats.active ?? 0}</strong>
          <small>Currently renting</small>
        </article>
        <article className="tenant-stat-card">
          <span>Ended tenancies</span>
          <strong>{stats.ended ?? 0}</strong>
          <small>Completed agreements</small>
        </article>
        <article className="tenant-stat-card">
          <span>Terminated</span>
          <strong>{stats.terminated ?? 0}</strong>
          <small>Terminated agreements</small>
        </article>
      </section>

      <section className="tenant-directory">
        <div className="tenant-directory-heading">
          <div>
            <h2>Tenant directory</h2>
            <p>{tenants.length} {tenants.length === 1 ? "tenant" : "tenants"} shown</p>
          </div>
          <div className="tenant-controls">
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search name, email or phone"
              aria-label="Search tenants"
            />
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value)}
              aria-label="Filter by tenancy status"
            >
              <option value="">All statuses</option>
              <option value="active">Active</option>
              <option value="ended">Ended</option>
              <option value="terminated">Terminated</option>
            </select>
          </div>
        </div>

        {error && <div className="tenant-alert">{error}</div>}

        {loading ? (
          <div className="tenant-empty">Loading tenants…</div>
        ) : tenants.length === 0 ? (
          <div className="tenant-empty">
            <span className="tenant-empty-icon">♙</span>
            <h3>No tenants found</h3>
            <p>
              Tenants appear here once an approved application becomes a
              tenancy. Try changing your search or filter.
            </p>
          </div>
        ) : (
          <div className="tenant-table-wrap">
            <table className="tenant-table">
              <thead>
                <tr>
                  <th>Tenant</th>
                  <th>Contact</th>
                  <th>Properties</th>
                  <th>Active tenancies</th>
                  <th>Account</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {tenants.map((tenant) => (
                  <tr key={tenant.user_id}>
                    <td>
                      <div className="tenant-person">
                        <span className="tenant-avatar">
                          {(tenant.full_name || "T").charAt(0).toUpperCase()}
                        </span>
                        <div>
                          <strong>{tenant.full_name}</strong>
                          <small>Tenant</small>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div className="tenant-contact">
                        <span>{tenant.email || "No email"}</span>
                        <small>{tenant.phone_number || "No phone number"}</small>
                      </div>
                    </td>
                    <td>{tenant.tenancy_count ?? 0}</td>
                    <td>{tenant.active_tenancies ?? 0}</td>
                    <td>
                      <span className={`tenant-account ${tenant.is_active ? "is-active" : "is-inactive"}`}>
                        {tenant.is_active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td>
                      <button
                        className="tenant-view-button"
                        onClick={() => openTenant(tenant.user_id)}
                      >
                        View details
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
        <div className="tenant-modal-backdrop">
          <div className="tenant-modal tenant-loading-modal">Loading tenant details…</div>
        </div>
      )}

      {selected && (
        <div className="tenant-modal-backdrop" onMouseDown={closeModal}>
          <section
            className="tenant-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="tenant-modal-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <header className="tenant-modal-header">
              <div>
                <span className="tenants-eyebrow">TENANT PROFILE</span>
                <h2 id="tenant-modal-title">{selected.full_name}</h2>
                <p>{selected.email || "No email provided"}</p>
              </div>
              <button className="tenant-close-button" onClick={closeModal} aria-label="Close">
                ×
              </button>
            </header>

            <div className="tenant-profile-grid">
              <div><small>Phone number</small><strong>{selected.phone_number || "—"}</strong></div>
              <div><small>Account status</small><strong>{selected.is_active ? "Active" : "Inactive"}</strong></div>
              <div><small>Total tenancies</small><strong>{selected.tenancy_count ?? selected.tenancies?.length ?? 0}</strong></div>
              <div><small>Active tenancies</small><strong>{selected.active_tenancies ?? 0}</strong></div>
            </div>

            <div className="tenant-history-heading">
              <h3>Tenancy history</h3>
            </div>
            {selected.tenancies?.length ? (
              <div className="tenant-history-list">
                {selected.tenancies.map((tenancy) => (
                  <article className="tenant-history-card" key={tenancy.tenancy_id}>
                    <div className="tenant-history-top">
                      <strong>{tenancy.property?.property_name || "Property"}</strong>
                      <span className={`tenant-status status-${tenancy.tenancy_status}`}>
                        {tenancy.tenancy_status}
                      </span>
                    </div>
                    <p>{tenancy.property?.location || "Location unavailable"}</p>
                    <div className="tenant-history-meta">
                      <span>Rent <strong>{money(tenancy.monthly_rent)}</strong></span>
                      <span>Start <strong>{date(tenancy.start_date)}</strong></span>
                      <span>End <strong>{date(tenancy.end_date)}</strong></span>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <p className="tenant-history-empty">No tenancy history available.</p>
            )}
            <footer className="tenant-modal-footer">
              <button onClick={closeModal}>Close</button>
            </footer>
          </section>
        </div>
      )}
    </main>
  );
}
