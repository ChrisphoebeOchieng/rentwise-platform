import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Search,
  FileText,
  Clock3,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Eye,
  MapPin,
  BedDouble,
  Mail,
  Phone,
  CalendarDays,
  UserRound,
  X,
  Check,
  AlertCircle,
  ChevronDown,
  MessageSquare,
  Building2,
} from "lucide-react";
import { apiRequest } from "../../services/api";

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat("en-KE", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

function formatMoney(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "—";

  return new Intl.NumberFormat("en-KE", {
    style: "currency",
    currency: "KES",
    maximumFractionDigits: 0,
  }).format(amount);
}

function StatusBadge({ status }) {
  const normalized = (status || "pending").toLowerCase();

  return (
    <span className={`admin-application-status admin-application-status--${normalized}`}>
      <span />
      {normalized.charAt(0).toUpperCase() + normalized.slice(1)}
    </span>
  );
}

function ApplicationMetric({ label, value, icon: Icon, tone }) {
  return (
    <article className="admin-application-metric">
      <div className={`admin-application-metric__icon ${tone || ""}`}>
        <Icon size={19} strokeWidth={1.7} />
      </div>
      <div>
        <span>{label}</span>
        <strong>{value ?? 0}</strong>
      </div>
    </article>
  );
}

function AdminApplicationsPage() {
  const [applications, setApplications] = useState([]);
  const [stats, setStats] = useState(null);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [selectedApplication, setSelectedApplication] = useState(null);
  const [reviewComments, setReviewComments] = useState("");
  const [reviewDecision, setReviewDecision] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");

  const loadApplications = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true);
    else setLoading(true);

    setError("");

    try {
      const [applicationData, dashboardData] = await Promise.all([
        apiRequest("/admin/applications"),
        apiRequest("/admin/dashboard"),
      ]);

      setApplications(applicationData.applications || []);
      setStats(dashboardData.stats || null);
    } catch (err) {
      setError(err.message || "Unable to load rental applications.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadApplications();
  }, [loadApplications]);

  const filteredApplications = useMemo(() => {
    const term = search.trim().toLowerCase();

    return applications.filter((application) => {
      const matchesStatus =
        !status || application.application_status === status;

      const matchesSearch =
        !term ||
        application.applicant?.full_name?.toLowerCase().includes(term) ||
        application.applicant?.email?.toLowerCase().includes(term) ||
        application.property?.property_name?.toLowerCase().includes(term) ||
        application.property?.location?.toLowerCase().includes(term) ||
        String(application.application_id).includes(term);

      return matchesStatus && matchesSearch;
    });
  }, [applications, search, status]);

  const pendingCount = applications.filter(
    (item) => item.application_status === "pending"
  ).length;

  const approvedCount = applications.filter(
    (item) => item.application_status === "approved"
  ).length;

  const rejectedCount = applications.filter(
    (item) => item.application_status === "rejected"
  ).length;

  async function openApplication(application) {
    setSelectedApplication(null);
    setReviewComments("");
    setReviewDecision("");
    setActionError("");
    setDetailLoading(true);

    try {
      const data = await apiRequest(
        `/admin/applications/${application.application_id}`
      );
      setSelectedApplication(data.application);
      setReviewComments(data.application.review_comments || "");
    } catch (err) {
      setActionError(err.message || "Unable to load application details.");
      setSelectedApplication(application);
    } finally {
      setDetailLoading(false);
    }
  }

  async function submitReview() {
    if (!selectedApplication || !reviewDecision || reviewing) return;

    setReviewing(true);
    setActionError("");

    try {
      const data = await apiRequest(
        `/admin/applications/${selectedApplication.application_id}/review`,
        {
          method: "PATCH",
          body: JSON.stringify({
            application_status: reviewDecision,
            review_comments: reviewComments,
          }),
        }
      );

      setNotice(
        `Application #${selectedApplication.application_id} has been ${reviewDecision}. The applicant has been notified.`
      );
      setSelectedApplication(data.application);
      setReviewDecision("");
      await loadApplications(true);
    } catch (err) {
      setActionError(err.message || "Unable to review this application.");
    } finally {
      setReviewing(false);
    }
  }

  return (
    <div className="admin-applications-page">
      <section className="admin-page-intro">
        <div>
          <span className="admin-section-eyebrow">RENTAL MANAGEMENT</span>
          <h2>Rental applications</h2>
          <p>
            Monitor tenant applications, review applicant information and
            oversee rental decisions across RentWise.
          </p>
        </div>

        <button
          type="button"
          className="admin-refresh-button"
          onClick={() => loadApplications(true)}
          disabled={loading || refreshing}
        >
          <RefreshCw
            size={15}
            className={refreshing ? "admin-spinning" : ""}
          />
          {refreshing ? "Refreshing..." : "Refresh"}
        </button>
      </section>

      {notice && (
        <div className="admin-user-notice" role="status">
          <CheckCircle2 size={17} />
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice("")}
            aria-label="Dismiss notification"
          >
            <X size={16} />
          </button>
        </div>
      )}

      <section className="admin-application-metrics">
        <ApplicationMetric
          label="Total applications"
          value={stats?.total_applications ?? applications.length}
          icon={FileText}
        />
        <ApplicationMetric
          label="Awaiting review"
          value={pendingCount}
          icon={Clock3}
          tone="pending"
        />
        <ApplicationMetric
          label="Approved"
          value={approvedCount}
          icon={CheckCircle2}
          tone="approved"
        />
        <ApplicationMetric
          label="Rejected"
          value={rejectedCount}
          icon={XCircle}
          tone="rejected"
        />
      </section>

      <section className="admin-users-panel">
        <div className="admin-users-panel__heading">
          <div>
            <h3>Application records</h3>
            <p>Review and track applications submitted by tenants.</p>
          </div>
          <span className="admin-users-total">
            {loading
              ? "Loading..."
              : `${filteredApplications.length} result${filteredApplications.length === 1 ? "" : "s"}`}
          </span>
        </div>

        <div className="admin-users-filters admin-application-filters">
          <label className="admin-users-search">
            <Search size={17} />
            <input
              type="search"
              placeholder="Search applicant, email, property or ID..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>

          <label className="admin-users-select">
            <span className="sr-only">Filter by application status</span>
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value)}
            >
              <option value="">All statuses</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </select>
            <ChevronDown size={15} />
          </label>
        </div>

        {error && (
          <div className="admin-alert admin-alert--error" role="alert">
            <AlertCircle size={19} />
            <div>
              <strong>Unable to load applications</strong>
              <p>{error}</p>
              <button type="button" onClick={() => loadApplications()}>
                Try again
              </button>
            </div>
          </div>
        )}

        {loading ? (
          <div className="admin-loading" role="status">
            <span className="admin-loading__spinner" />
            <p>Loading rental applications...</p>
          </div>
        ) : !error && filteredApplications.length === 0 ? (
          <div className="admin-empty-state">
            <FileText size={25} />
            <h3>No applications found</h3>
            <p>Try changing your search or status filter.</p>
            <button
              type="button"
              className="admin-users-clear"
              onClick={() => {
                setSearch("");
                setStatus("");
              }}
            >
              Clear filters
            </button>
          </div>
        ) : !error ? (
          <div className="admin-users-table-wrap">
            <table className="admin-users-table admin-application-table">
              <thead>
                <tr>
                  <th>Application</th>
                  <th>Applicant</th>
                  <th>Property</th>
                  <th>Monthly rent</th>
                  <th>Submitted</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredApplications.map((application) => (
                  <tr key={application.application_id}>
                    <td>
                      <span className="admin-application-reference">
                        #{application.application_id}
                      </span>
                    </td>
                    <td>
                      <div className="admin-application-person">
                        <div className="admin-application-avatar">
                          {(application.applicant?.full_name || "T")
                            .trim()
                            .charAt(0)
                            .toUpperCase()}
                        </div>
                        <div>
                          <strong>{application.applicant?.full_name || "—"}</strong>
                          <span>{application.applicant?.email || "—"}</span>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div className="admin-application-property">
                        <strong>{application.property?.property_name || "—"}</strong>
                        <span>
                          <MapPin size={12} />
                          {application.property?.location || "—"}
                        </span>
                      </div>
                    </td>
                    <td className="admin-application-rent">
                      {formatMoney(application.property?.monthly_rent)}
                    </td>
                    <td>{formatDate(application.application_date)}</td>
                    <td>
                      <StatusBadge status={application.application_status} />
                    </td>
                    <td>
                      <button
                        type="button"
                        className="admin-application-review-button"
                        onClick={() => openApplication(application)}
                      >
                        <Eye size={15} />
                        Review
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>

      {(selectedApplication || detailLoading) && (
        <div
          className="admin-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !reviewing) {
              setSelectedApplication(null);
              setActionError("");
            }
          }}
        >
          <section
            className="admin-modal admin-application-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-application-modal-title"
          >
            <div className="admin-modal-heading">
              <div>
                <span className="admin-section-eyebrow">APPLICATION REVIEW</span>
                <h3 id="admin-application-modal-title">
                  {detailLoading
                    ? "Loading application..."
                    : `Application #${selectedApplication?.application_id}`}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedApplication(null);
                  setActionError("");
                }}
                aria-label="Close application details"
                disabled={reviewing}
              >
                <X size={19} />
              </button>
            </div>

            {detailLoading ? (
              <div className="admin-loading">
                <span className="admin-loading__spinner" />
                <p>Loading application details...</p>
              </div>
            ) : selectedApplication ? (
              <div className="admin-application-modal__body">
                {actionError && (
                  <div className="admin-alert admin-alert--error" role="alert">
                    <AlertCircle size={18} />
                    <p>{actionError}</p>
                  </div>
                )}

                <div className="admin-application-detail-status">
                  <span>Current application status</span>
                  <StatusBadge status={selectedApplication.application_status} />
                </div>

                <div className="admin-application-detail-section">
                  <h4><UserRound size={16} /> Applicant information</h4>
                  <div className="admin-application-detail-grid">
                    <div>
                      <span>Full name</span>
                      <strong>{selectedApplication.applicant?.full_name || "—"}</strong>
                    </div>
                    <div>
                      <span>Email address</span>
                      <strong>
                        <Mail size={14} />
                        {selectedApplication.applicant?.email || "—"}
                      </strong>
                    </div>
                    <div>
                      <span>Phone number</span>
                      <strong>
                        <Phone size={14} />
                        {selectedApplication.applicant?.phone_number || "Not provided"}
                      </strong>
                    </div>
                    <div>
                      <span>Application date</span>
                      <strong>
                        <CalendarDays size={14} />
                        {formatDate(selectedApplication.application_date)}
                      </strong>
                    </div>
                  </div>
                </div>

                <div className="admin-application-detail-section">
                  <h4><Building2 size={16} /> Property information</h4>
                  <div className="admin-application-property-card">
                    <div>
                      <strong>
                        {selectedApplication.property?.property_name || "—"}
                      </strong>
                      <span>
                        <MapPin size={13} />
                        {selectedApplication.property?.location || "—"}
                      </span>
                      <span>
                        {selectedApplication.property?.property_type || "Property"}
                      </span>
                    </div>
                    <strong className="admin-application-property-card__rent">
                      {formatMoney(selectedApplication.property?.monthly_rent)}
                      <small>/ month</small>
                    </strong>
                  </div>
                </div>

                <div className="admin-application-detail-section">
                  <h4><MessageSquare size={16} /> Review comments</h4>
                  {selectedApplication.application_status === "pending" ? (
                    <textarea
                      className="admin-application-comments"
                      rows={4}
                      placeholder="Add notes or feedback for the applicant (optional)..."
                      value={reviewComments}
                      onChange={(event) => setReviewComments(event.target.value)}
                    />
                  ) : (
                    <p className="admin-application-existing-comments">
                      {selectedApplication.review_comments || "No review comments were recorded."}
                    </p>
                  )}
                </div>

                {selectedApplication.tenancy && (
                  <div className="admin-application-detail-section">
                    <h4><CheckCircle2 size={16} /> Tenancy record</h4>
                    <p className="admin-application-existing-comments">
                      Tenancy #{selectedApplication.tenancy.tenancy_id} ·{" "}
                      {selectedApplication.tenancy.tenancy_status}
                    </p>
                  </div>
                )}

                {selectedApplication.application_status === "pending" ? (
                  <div className="admin-application-review-actions">
                    <p>Choose a decision for this application.</p>
                    <div>
                      <button
                        type="button"
                        className="admin-application-reject-button"
                        onClick={() => {
                          setReviewDecision("rejected");
                          setActionError("");
                        }}
                        disabled={reviewing}
                      >
                        <XCircle size={16} />
                        Reject application
                      </button>
                      <button
                        type="button"
                        className="admin-application-approve-button"
                        onClick={() => {
                          setReviewDecision("approved");
                          setActionError("");
                        }}
                        disabled={reviewing}
                      >
                        <CheckCircle2 size={16} />
                        Approve application
                      </button>
                    </div>

                    {reviewDecision && (
                      <div className="admin-application-confirm">
                        <p>
                          Confirm that you want to {reviewDecision} this application?
                          The applicant will receive a notification.
                        </p>
                        <div>
                          <button
                            type="button"
                            className="admin-application-cancel-button"
                            onClick={() => setReviewDecision("")}
                            disabled={reviewing}
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            className="admin-application-confirm-button"
                            onClick={submitReview}
                            disabled={reviewing}
                          >
                            {reviewing
                              ? "Processing..."
                              : `Confirm ${reviewDecision}`}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="admin-application-closed-note">
                    <Check size={16} />
                    This application has already been reviewed.
                  </div>
                )}
              </div>
            ) : null}
          </section>
        </div>
      )}
    </div>
  );
}

export default AdminApplicationsPage;
