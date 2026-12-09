import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Search,
  Building2,
  Clock3,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Eye,
  MapPin,
  BedDouble,
  Bath,
  Ruler,
  Image as ImageIcon,
  X,
  Check,
  AlertCircle,
  History,
  CalendarDays,
  UserRound,
  ChevronDown,
} from "lucide-react";
import { apiRequest } from "../../services/api";

function formatMoney(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "—";

  return new Intl.NumberFormat("en-KE", {
    style: "currency",
    currency: "KES",
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat("en-KE", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function StatusBadge({ status }) {
  return (
    <span className={`admin-property-status admin-property-status--${status}`}>
      <span />
      {status || "Unknown"}
    </span>
  );
}

function PropertyMetric({ label, value, icon: Icon, tone }) {
  return (
    <article className="admin-property-metric">
      <div className={`admin-property-metric__icon ${tone || ""}`}>
        <Icon size={19} strokeWidth={1.7} />
      </div>
      <div>
        <span>{label}</span>
        <strong>{value ?? 0}</strong>
      </div>
    </article>
  );
}

function AdminPropertiesPage() {
  const [properties, setProperties] = useState([]);
  const [stats, setStats] = useState(null);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("pending");
  const [selectedProperty, setSelectedProperty] = useState(null);
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");
  const [showReject, setShowReject] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");

  const loadProperties = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true);
    else setLoading(true);

    setError("");

    try {
      const query = status ? `?status=${encodeURIComponent(status)}` : "";

      const [propertyData, dashboardData] = await Promise.all([
        apiRequest(`/admin/properties${query}`),
        apiRequest("/admin/dashboard"),
      ]);

      setProperties(propertyData.properties || []);
      setStats(dashboardData.stats || null);
    } catch (err) {
      setError(err.message || "Unable to load properties.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [status]);

  useEffect(() => {
    loadProperties();
  }, [loadProperties]);

  const visibleProperties = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return properties;

    return properties.filter((item) =>
      [
        item.property_name,
        item.property_type,
        item.location,
        item.owner?.full_name,
        item.owner?.email,
      ].some((value) => (value || "").toLowerCase().includes(term))
    );
  }, [properties, search]);

  async function openProperty(item) {
    setSelectedProperty(item);
    setShowHistory(false);
    setHistory([]);
    setActionError("");

    try {
      const result = await apiRequest(
        `/admin/properties/${item.property_id}`
      );
      setSelectedProperty(result.property);
    } catch (err) {
      setActionError(err.message || "Unable to load property details.");
    }
  }

  async function loadHistory() {
    if (!selectedProperty) return;

    setHistoryLoading(true);
    setActionError("");

    try {
      const result = await apiRequest(
        `/admin/properties/${selectedProperty.property_id}/moderation-history`
      );
      setHistory(result.history || []);
      setShowHistory(true);
    } catch (err) {
      setActionError(err.message || "Unable to load review history.");
    } finally {
      setHistoryLoading(false);
    }
  }

  async function moderateProperty(decision) {
    if (!selectedProperty || saving) return;

    if (decision === "rejected" && !rejectionReason.trim()) {
      setActionError("Please provide a reason for rejecting this property.");
      return;
    }

    setSaving(true);
    setActionError("");

    try {
      await apiRequest(
        `/admin/properties/${selectedProperty.property_id}/moderation`,
        {
          method: "PATCH",
          body: JSON.stringify({
            approval_status: decision,
            rejection_reason:
              decision === "rejected" ? rejectionReason.trim() : null,
          }),
        }
      );

      setNotice(
        `${selectedProperty.property_name} has been ${decision}.`
      );
      setSelectedProperty(null);
      setShowReject(false);
      setRejectionReason("");
      setHistory([]);
      await loadProperties(true);
    } catch (err) {
      setActionError(err.message || "Unable to update property status.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="admin-properties-page">
      <section className="admin-page-intro">
        <div>
          <span className="admin-section-eyebrow">LISTING MANAGEMENT</span>
          <h2>Property moderation</h2>
          <p>
            Review submitted properties, verify listing information and
            manage publication approvals.
          </p>
        </div>

        <button
          type="button"
          className="admin-refresh-button"
          onClick={() => loadProperties(true)}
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

      <section className="admin-property-metrics">
        <PropertyMetric
          label="Total properties"
          value={stats?.total_properties}
          icon={Building2}
        />
        <PropertyMetric
          label="Awaiting review"
          value={stats?.pending_properties}
          icon={Clock3}
          tone="pending"
        />
        <PropertyMetric
          label="Approved listings"
          value={stats?.approved_properties}
          icon={CheckCircle2}
          tone="approved"
        />
        <PropertyMetric
          label="Rejected listings"
          value={stats?.rejected_properties}
          icon={XCircle}
          tone="rejected"
        />
      </section>

      <section className="admin-properties-panel">
        <div className="admin-users-panel__heading">
          <div>
            <h3>Property listings</h3>
            <p>
              Review property submissions and inspect their supporting details.
            </p>
          </div>
          <span className="admin-users-total">
            {loading
              ? "Loading..."
              : `${visibleProperties.length} result${visibleProperties.length === 1 ? "" : "s"}`}
          </span>
        </div>

        <div className="admin-users-filters">
          <label className="admin-users-search">
            <Search size={17} />
            <input
              type="search"
              placeholder="Search property, location or landlord..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>

          <label className="admin-users-select">
            <span className="sr-only">Filter by approval status</span>
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value)}
            >
              <option value="">All properties</option>
              <option value="pending">Pending review</option>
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
              <strong>Unable to load properties</strong>
              <p>{error}</p>
              <button type="button" onClick={() => loadProperties()}>
                Try again
              </button>
            </div>
          </div>
        )}

        {loading ? (
          <div className="admin-loading" role="status">
            <span className="admin-loading__spinner" />
            <p>Loading property listings...</p>
          </div>
        ) : !error && visibleProperties.length === 0 ? (
          <div className="admin-empty-state">
            <Building2 size={25} />
            <h3>No properties found</h3>
            <p>
              {search
                ? "Try a different search term."
                : "There are no properties in this status."}
            </p>
            <button
              type="button"
              className="admin-users-clear"
              onClick={() => {
                setSearch("");
                setStatus("");
              }}
            >
              View all properties
            </button>
          </div>
        ) : !error ? (
          <div className="admin-users-table-wrap">
            <table className="admin-users-table admin-properties-table">
              <thead>
                <tr>
                  <th>Property</th>
                  <th>Landlord</th>
                  <th>Monthly rent</th>
                  <th>Submitted</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {visibleProperties.map((item) => (
                  <tr key={item.property_id}>
                    <td>
                      <div className="admin-property-identity">
                        <div className="admin-property-thumb">
                          {item.primary_image ? (
                            <img
                              src={item.primary_image}
                              alt={item.property_name}
                            />
                          ) : (
                            <ImageIcon size={19} />
                          )}
                        </div>
                        <span>
                          <strong>{item.property_name}</strong>
                          <small>{item.property_type}</small>
                          <small className="admin-property-location">
                            <MapPin size={11} />
                            {item.location}
                          </small>
                        </span>
                      </div>
                    </td>
                    <td>
                      <div className="admin-property-owner">
                        <strong>{item.owner?.full_name || "—"}</strong>
                        <small>{item.owner?.email || "—"}</small>
                      </div>
                    </td>
                    <td className="admin-property-rent">
                      {formatMoney(item.monthly_rent)}
                    </td>
                    <td>{formatDate(item.created_at)}</td>
                    <td>
                      <StatusBadge status={item.approval_status} />
                    </td>
                    <td>
                      <button
                        type="button"
                        className="admin-user-view"
                        onClick={() => openProperty(item)}
                      >
                        <Eye size={14} />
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

      {selectedProperty && (
        <div
          className="admin-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !saving) {
              setSelectedProperty(null);
              setShowReject(false);
            }
          }}
        >
          <section
            className="admin-property-detail-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-property-modal-title"
          >
            <div className="admin-modal-heading">
              <div>
                <span className="admin-section-eyebrow">
                  PROPERTY REVIEW
                </span>
                <h3 id="admin-property-modal-title">
                  {selectedProperty.property_name}
                </h3>
                <StatusBadge status={selectedProperty.approval_status} />
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedProperty(null);
                  setShowReject(false);
                }}
                disabled={saving}
                aria-label="Close property details"
              >
                <X size={17} />
              </button>
            </div>

            <div className="admin-property-detail-content">
              {selectedProperty.images?.length > 0 ? (
                <div className="admin-property-gallery">
                  {selectedProperty.images.map((image) => (
                    <img
                      key={image.image_id}
                      src={image.image_url}
                      alt={selectedProperty.property_name}
                    />
                  ))}
                </div>
              ) : (
                <div className="admin-property-no-image">
                  <ImageIcon size={28} />
                  <span>No property images supplied</span>
                </div>
              )}

              <div className="admin-property-detail-section">
                <span className="admin-section-eyebrow">
                  LISTING INFORMATION
                </span>
                <h4>{selectedProperty.property_name}</h4>
                <p className="admin-property-detail-location">
                  <MapPin size={14} />
                  {selectedProperty.location}
                </p>
                <strong className="admin-property-detail-rent">
                  {formatMoney(selectedProperty.monthly_rent)}
                  <small> / month</small>
                </strong>

                <div className="admin-property-specs">
                  <span>
                    <BedDouble size={16} />
                    {selectedProperty.bedrooms} bedrooms
                  </span>
                  <span>
                    <Bath size={16} />
                    {selectedProperty.bathrooms} bathrooms
                  </span>
                  {selectedProperty.floor_area && (
                    <span>
                      <Ruler size={16} />
                      {selectedProperty.floor_area} m²
                    </span>
                  )}
                </div>

                <p className="admin-property-description">
                  {selectedProperty.description || "No description provided."}
                </p>

                <div className="admin-property-attributes">
                  <span>
                    Furnished: <strong>{selectedProperty.furnished ? "Yes" : "No"}</strong>
                  </span>
                  <span>
                    Availability: <strong>{selectedProperty.availability_status}</strong>
                  </span>
                </div>

                {selectedProperty.amenities?.length > 0 && (
                  <div className="admin-property-amenities">
                    <strong>Amenities</strong>
                    <div>
                      {selectedProperty.amenities.map((amenity) => (
                        <span key={amenity}>{amenity}</span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="admin-property-landlord">
                <div className="admin-property-landlord__icon">
                  <UserRound size={19} />
                </div>
                <div>
                  <small>LISTED BY</small>
                  <strong>{selectedProperty.owner?.full_name}</strong>
                  <span>{selectedProperty.owner?.email}</span>
                  <span>{selectedProperty.owner?.phone_number || "No phone number"}</span>
                </div>
              </div>

              {selectedProperty.latest_review && (
                <div className="admin-property-latest-review">
                  <strong>Latest review</strong>
                  <StatusBadge status={selectedProperty.latest_review.decision} />
                  <p>
                    {selectedProperty.latest_review.rejection_reason ||
                      "No rejection reason recorded."}
                  </p>
                  <small>
                    By {selectedProperty.latest_review.administrator} ·{" "}
                    {formatDate(selectedProperty.latest_review.reviewed_at)}
                  </small>
                </div>
              )}

              <button
                type="button"
                className="admin-property-history-button"
                onClick={loadHistory}
                disabled={historyLoading}
              >
                <History size={15} />
                {historyLoading ? "Loading history..." : "View moderation history"}
              </button>

              {showHistory && (
                <div className="admin-property-history">
                  <h4>Review history</h4>
                  {history.length === 0 ? (
                    <p>No previous reviews recorded.</p>
                  ) : (
                    history.map((record) => (
                      <article key={record.moderation_id}>
                        <div>
                          <StatusBadge status={record.decision} />
                          <small>{formatDate(record.reviewed_at)}</small>
                        </div>
                        <strong>{record.administrator.full_name}</strong>
                        {record.rejection_reason && (
                          <p>{record.rejection_reason}</p>
                        )}
                      </article>
                    ))
                  )}
                </div>
              )}

              {actionError && (
                <div className="admin-alert admin-alert--error" role="alert">
                  <AlertCircle size={17} />
                  <p>{actionError}</p>
                </div>
              )}

              {showReject && (
                <div className="admin-property-rejection">
                  <label htmlFor="admin-rejection-reason">
                    Reason for rejection <span>*</span>
                  </label>
                  <textarea
                    id="admin-rejection-reason"
                    rows={4}
                    maxLength={2000}
                    placeholder="Explain what needs to be corrected before this property can be approved..."
                    value={rejectionReason}
                    onChange={(event) => setRejectionReason(event.target.value)}
                  />
                  <small>{rejectionReason.length}/2000 characters</small>
                </div>
              )}
            </div>

            {selectedProperty.approval_status === "pending" && (
              <div className="admin-property-modal-actions">
                {showReject ? (
                  <>
                    <button
                      type="button"
                      className="admin-property-cancel"
                      onClick={() => {
                        setShowReject(false);
                        setRejectionReason("");
                        setActionError("");
                      }}
                      disabled={saving}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="admin-property-reject"
                      onClick={() => moderateProperty("rejected")}
                      disabled={saving || !rejectionReason.trim()}
                    >
                      <XCircle size={15} />
                      {saving ? "Submitting..." : "Confirm rejection"}
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      className="admin-property-reject"
                      onClick={() => {
                        setShowReject(true);
                        setActionError("");
                      }}
                    >
                      <XCircle size={15} />
                      Reject listing
                    </button>
                    <button
                      type="button"
                      className="admin-property-approve"
                      onClick={() => moderateProperty("approved")}
                      disabled={saving}
                    >
                      <Check size={15} />
                      {saving ? "Approving..." : "Approve listing"}
                    </button>
                  </>
                )}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

export default AdminPropertiesPage;
