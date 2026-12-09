import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Search, RefreshCw, ClipboardList, Clock3, CheckCircle2,
  XCircle, MapPin, Mail, Phone, CalendarDays, X,
  Eye, Check, Ban, AlertCircle, Building2
} from "lucide-react";
import { apiRequest } from "../services/api";
import "../styles/landlord-applications.css";

const filters = ["all", "pending", "approved", "rejected"];

function formatMoney(value) {
  return new Intl.NumberFormat("en-KE", {
    style: "currency",
    currency: "KES",
    maximumFractionDigits: 0,
  }).format(Number(value || 0));
}

function formatDate(value) {
  if (!value) return "Date unavailable";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";
  return new Intl.DateTimeFormat("en-KE", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

function StatusBadge({ status }) {
  const value = (status || "pending").toLowerCase();
  const Icon = value === "approved"
    ? CheckCircle2
    : value === "rejected"
      ? XCircle
      : Clock3;

  return (
    <span className={`landlord-app-status is-${value}`}>
      <Icon size={14} />
      {value.charAt(0).toUpperCase() + value.slice(1)}
    </span>
  );
}

function getInitials(name) {
  return (name || "Applicant")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

export default function LandlordApplicationsPage() {
  const [applications, setApplications] = useState([]);
  const [stats, setStats] = useState({ total: 0, pending: 0, approved: 0, rejected: 0 });
  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState("all");
  const [selected, setSelected] = useState(null);
  const [reviewComments, setReviewComments] = useState("");
  const [loading, setLoading] = useState(true);
  const [reviewing, setReviewing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadApplications = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams();
      if (activeFilter !== "all") params.set("status", activeFilter);
      if (search.trim()) params.set("search", search.trim());

      const query = params.toString();
      const data = await apiRequest(`/landlord/applications${query ? `?${query}` : ""}`);

      setApplications(data.applications || []);
      setStats(data.stats || { total: 0, pending: 0, approved: 0, rejected: 0 });
    } catch (err) {
      setError(err.message || "We couldn't load applications. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [activeFilter, search]);

  useEffect(() => {
    const timer = window.setTimeout(loadApplications, 250);
    return () => window.clearTimeout(timer);
  }, [loadApplications]);

  const visibleApplications = useMemo(() => applications, [applications]);

  async function reviewApplication(status) {
    if (!selected || reviewing) return;

    const action = status === "approved" ? "approve" : "reject";
    const confirmed = window.confirm(
      `Are you sure you want to ${action} this application?`
    );
    if (!confirmed) return;

    setReviewing(true);
    setNotice("");
    setError("");

    try {
      await apiRequest(`/landlord/applications/${selected.application_id}/review`, {
        method: "PATCH",
        body: JSON.stringify({
          application_status: status,
          review_comments: reviewComments.trim(),
        }),
      });

      setSelected(null);
      setReviewComments("");
      setNotice(`Application ${status} successfully. The applicant has been notified.`);
      await loadApplications();
    } catch (err) {
      setError(err.message || "Unable to review this application.");
    } finally {
      setReviewing(false);
    }
  }

  function openApplication(application) {
    setSelected(application);
    setReviewComments(application.review_comments || "");
    setNotice("");
    setError("");
  }

  return (
    <section className="landlord-applications-page">
      <div className="landlord-applications-intro">
        <div>
          <span className="landlord-applications-eyebrow">PROPERTY MANAGEMENT</span>
          <h2>Applications</h2>
          <p>Review prospective tenants and manage applications for your properties.</p>
        </div>
        <button className="landlord-app-refresh" type="button" onClick={loadApplications} disabled={loading}>
          <RefreshCw size={16} className={loading ? "is-spinning" : ""} />
          Refresh
        </button>
      </div>

      {notice && (
        <div className="landlord-app-notice success">
          <CheckCircle2 size={17} /> {notice}
          <button type="button" onClick={() => setNotice("")} aria-label="Dismiss message"><X size={16} /></button>
        </div>
      )}

      {error && (
        <div className="landlord-app-notice error">
          <AlertCircle size={17} /> {error}
          <button type="button" onClick={() => setError("")} aria-label="Dismiss error"><X size={16} /></button>
        </div>
      )}

      <div className="landlord-app-metrics">
        <article className="landlord-app-metric">
          <span className="landlord-app-metric-icon"><ClipboardList size={19} /></span>
          <div><small>Total applications</small><strong>{stats.total}</strong></div>
        </article>
        <article className="landlord-app-metric">
          <span className="landlord-app-metric-icon pending"><Clock3 size={19} /></span>
          <div><small>Awaiting review</small><strong>{stats.pending}</strong></div>
        </article>
        <article className="landlord-app-metric">
          <span className="landlord-app-metric-icon approved"><CheckCircle2 size={19} /></span>
          <div><small>Approved</small><strong>{stats.approved}</strong></div>
        </article>
        <article className="landlord-app-metric">
          <span className="landlord-app-metric-icon rejected"><XCircle size={19} /></span>
          <div><small>Rejected</small><strong>{stats.rejected}</strong></div>
        </article>
      </div>

      <div className="landlord-app-panel">
        <div className="landlord-app-toolbar">
          <div>
            <h3>All applications</h3>
            <p>Applications submitted for your rental properties</p>
          </div>
          <label className="landlord-app-search">
            <Search size={17} />
            <input
              type="search"
              placeholder="Search applicants or properties"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
        </div>

        <div className="landlord-app-filters" role="group" aria-label="Filter applications">
          {filters.map((filter) => (
            <button
              type="button"
              key={filter}
              className={activeFilter === filter ? "active" : ""}
              onClick={() => setActiveFilter(filter)}
            >
              {filter.charAt(0).toUpperCase() + filter.slice(1)}
              {filter === "all" && <span>{stats.total}</span>}
              {filter === "pending" && <span>{stats.pending}</span>}
              {filter === "approved" && <span>{stats.approved}</span>}
              {filter === "rejected" && <span>{stats.rejected}</span>}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="landlord-app-state">
            <RefreshCw size={23} className="is-spinning" />
            <strong>Loading applications</strong>
            <p>Fetching your latest submissions.</p>
          </div>
        ) : visibleApplications.length === 0 ? (
          <div className="landlord-app-state">
            <span className="landlord-app-empty-icon"><ClipboardList size={25} /></span>
            <strong>{search || activeFilter !== "all" ? "No matching applications" : "No applications yet"}</strong>
            <p>
              {search || activeFilter !== "all"
                ? "Try changing your search or status filter."
                : "When someone applies for one of your properties, their application will appear here."}
            </p>
            {(search || activeFilter !== "all") && (
              <button type="button" onClick={() => { setSearch(""); setActiveFilter("all"); }}>
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <div className="landlord-app-table-wrap">
            <table className="landlord-app-table">
              <thead>
                <tr>
                  <th>Applicant</th>
                  <th>Property</th>
                  <th>Monthly rent</th>
                  <th>Date applied</th>
                  <th>Status</th>
                  <th aria-label="Actions"></th>
                </tr>
              </thead>
              <tbody>
                {visibleApplications.map((application) => (
                  <tr key={application.application_id}>
                    <td>
                      <div className="landlord-app-person">
                        <span className="landlord-app-avatar">{getInitials(application.applicant?.full_name)}</span>
                        <div>
                          <strong>{application.applicant?.full_name || "Unknown applicant"}</strong>
                          <small>{application.applicant?.email || "No email provided"}</small>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div className="landlord-app-property">
                        <strong>{application.property?.property_name || "Property"}</strong>
                        <small><MapPin size={12} /> {application.property?.location || "Location unavailable"}</small>
                      </div>
                    </td>
                    <td className="landlord-app-rent">{formatMoney(application.property?.monthly_rent)}</td>
                    <td>{formatDate(application.application_date)}</td>
                    <td><StatusBadge status={application.application_status} /></td>
                    <td>
                      <button
                        type="button"
                        className="landlord-app-view"
                        onClick={() => openApplication(application)}
                      >
                        <Eye size={15} /> View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!loading && visibleApplications.length > 0 && (
          <div className="landlord-app-table-footer">
            Showing {visibleApplications.length} application{visibleApplications.length === 1 ? "" : "s"}
          </div>
        )}
      </div>

      {selected && (
        <div className="landlord-app-modal-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget && !reviewing) setSelected(null);
        }}>
          <section className="landlord-app-modal" role="dialog" aria-modal="true" aria-labelledby="landlord-app-modal-title">
            <header className="landlord-app-modal-header">
              <div>
                <span>APPLICATION DETAILS</span>
                <h3 id="landlord-app-modal-title">Application #{selected.application_id}</h3>
              </div>
              <button type="button" onClick={() => setSelected(null)} disabled={reviewing} aria-label="Close details"><X size={20} /></button>
            </header>

            <div className="landlord-app-modal-content">
              <div className="landlord-app-detail-person">
                <span className="landlord-app-avatar large">{getInitials(selected.applicant?.full_name)}</span>
                <div>
                  <h4>{selected.applicant?.full_name}</h4>
                  <StatusBadge status={selected.application_status} />
                </div>
              </div>

              <div className="landlord-app-detail-grid">
                <div><Mail size={16} /><span><small>Email address</small><strong>{selected.applicant?.email || "Not provided"}</strong></span></div>
                <div><Phone size={16} /><span><small>Phone number</small><strong>{selected.applicant?.phone_number || "Not provided"}</strong></span></div>
                <div><CalendarDays size={16} /><span><small>Date submitted</small><strong>{formatDate(selected.application_date)}</strong></span></div>
              </div>

              <div className="landlord-app-property-detail">
                <span className="landlord-app-property-icon"><Building2 size={20} /></span>
                <div>
                  <small>PROPERTY APPLIED FOR</small>
                  <strong>{selected.property?.property_name}</strong>
                  <span>{selected.property?.property_type} · {selected.property?.location}</span>
                  <b>{formatMoney(selected.property?.monthly_rent)} <small>/ month</small></b>
                </div>
              </div>

              <label className="landlord-app-comments">
                <span>Review comments <small>Optional</small></span>
                <textarea
                  rows={3}
                  value={reviewComments}
                  onChange={(event) => setReviewComments(event.target.value)}
                  placeholder="Add a note for the applicant..."
                  disabled={selected.application_status !== "pending" || reviewing}
                />
              </label>

              {selected.application_status !== "pending" && (
                <p className="landlord-app-readonly-note">
                  This application has already been reviewed. Its decision cannot be changed.
                </p>
              )}
            </div>

            <footer className="landlord-app-modal-actions">
              <button type="button" className="landlord-app-cancel" onClick={() => setSelected(null)} disabled={reviewing}>
                Close
              </button>
              {selected.application_status === "pending" && (
                <>
                  <button type="button" className="landlord-app-reject" onClick={() => reviewApplication("rejected")} disabled={reviewing}>
                    <Ban size={15} /> Reject
                  </button>
                  <button type="button" className="landlord-app-approve" onClick={() => reviewApplication("approved")} disabled={reviewing}>
                    <Check size={16} /> {reviewing ? "Saving..." : "Approve"}
                  </button>
                </>
              )}
            </footer>
          </section>
        </div>
      )}
    </section>
  );
}
