import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Users,
  House,
  ClipboardList,
  Clock3,
  CheckCircle2,
  XCircle,
  ArrowUpRight,
  RefreshCw,
  AlertCircle,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { apiRequest } from "../../services/api";

function MetricCard({ label, value, description, icon: Icon }) {
  return (
    <article className="admin-metric-card">
      <div className="admin-metric-card__top">
        <span>{label}</span>
        <span className="admin-metric-card__icon">
          <Icon size={19} strokeWidth={1.7} />
        </span>
      </div>
      <strong>{value ?? 0}</strong>
      <p>{description}</p>
    </article>
  );
}

function AdminDashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const loadDashboard = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    setError("");

    try {
      const data = await apiRequest("/admin/dashboard");
      setStats(data.stats);
    } catch (err) {
      setError(err.message || "Unable to load dashboard information.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const firstName = user?.full_name?.trim().split(/\s+/)[0] || "Administrator";

  return (
    <div className="admin-dashboard">
      <section className="admin-welcome-panel">
        <div>
          <span className="admin-section-eyebrow">
            PLATFORM MANAGEMENT
          </span>
          <h2>Welcome back, {firstName}.</h2>
          <p>
            Here's what's happening across your RentWise platform.
            Review activity and keep everything running smoothly.
          </p>
        </div>

        <button
          type="button"
          className="admin-refresh-button"
          onClick={() => loadDashboard(true)}
          disabled={loading || refreshing}
        >
          <RefreshCw
            size={15}
            className={refreshing ? "admin-spinning" : ""}
          />
          {refreshing ? "Refreshing..." : "Refresh overview"}
        </button>
      </section>

      {error && (
        <div className="admin-alert admin-alert--error" role="alert">
          <AlertCircle size={19} />
          <div>
            <strong>Dashboard information unavailable</strong>
            <p>{error}</p>
            <button type="button" onClick={() => loadDashboard()}>
              Try again
            </button>
          </div>
        </div>
      )}

      {loading && !stats ? (
        <div className="admin-loading" role="status">
          <span className="admin-loading__spinner" />
          <p>Loading your platform overview...</p>
        </div>
      ) : stats ? (
        <>
          <section className="admin-dashboard-section">
            <div className="admin-section-title">
              <div>
                <span className="admin-section-eyebrow">
                  AT A GLANCE
                </span>
                <h3>Platform overview</h3>
              </div>
              <span className="admin-section-caption">
                Current platform totals
              </span>
            </div>

            <div className="admin-metrics-grid">
              <MetricCard
                label="Total users"
                value={stats.total_users}
                description={`${stats.total_tenants ?? 0} tenants and ${stats.total_landlords ?? 0} landlords`}
                icon={Users}
              />
              <MetricCard
                label="Total properties"
                value={stats.total_properties}
                description={`${stats.approved_properties ?? 0} approved listings`}
                icon={House}
              />
              <MetricCard
                label="Applications"
                value={stats.total_applications}
                description={`${stats.pending_applications ?? 0} awaiting review`}
                icon={ClipboardList}
              />
              <MetricCard
                label="Pending reviews"
                value={stats.pending_properties}
                description="Properties awaiting moderation"
                icon={Clock3}
              />
            </div>
          </section>

          <section className="admin-dashboard-section">
            <div className="admin-section-title">
              <div>
                <span className="admin-section-eyebrow">
                  ADMINISTRATIVE TASKS
                </span>
                <h3>Platform management</h3>
              </div>
            </div>

            <div className="admin-management-list">
              <Link
                to="/portal/administrator/properties"
                className="admin-management-item"
              >
                <span className="admin-management-item__icon">
                  <House size={20} />
                </span>
                <span className="admin-management-item__content">
                  <strong>Property moderation</strong>
                  <small>
                    Review submitted properties and manage listing approvals.
                  </small>
                </span>
                <span className="admin-management-item__count">
                  {stats.pending_properties ?? 0} pending
                </span>
                <ArrowUpRight size={18} />
              </Link>

              <Link
                to="/portal/administrator/users"
                className="admin-management-item"
              >
                <span className="admin-management-item__icon">
                  <Users size={20} />
                </span>
                <span className="admin-management-item__content">
                  <strong>User management</strong>
                  <small>
                    View registered users and manage account access.
                  </small>
                </span>
                <span className="admin-management-item__count">
                  {stats.total_users ?? 0} users
                </span>
                <ArrowUpRight size={18} />
              </Link>

              <Link
                to="/portal/administrator/applications"
                className="admin-management-item"
              >
                <span className="admin-management-item__icon">
                  <ClipboardList size={20} />
                </span>
                <span className="admin-management-item__content">
                  <strong>Rental applications</strong>
                  <small>
                    Monitor applications submitted through RentWise.
                  </small>
                </span>
                <span className="admin-management-item__count">
                  {stats.pending_applications ?? 0} pending
                </span>
                <ArrowUpRight size={18} />
              </Link>
            </div>
          </section>

          <section className="admin-dashboard-section">
            <div className="admin-section-title">
              <div>
                <span className="admin-section-eyebrow">
                  LISTING STATUS
                </span>
                <h3>Property overview</h3>
              </div>
              <Link
                to="/portal/administrator/properties"
                className="admin-text-link"
              >
                View properties <ArrowUpRight size={15} />
              </Link>
            </div>

            <div className="admin-status-grid">
              <div className="admin-status-card">
                <CheckCircle2 size={19} />
                <span>Approved</span>
                <strong>{stats.approved_properties ?? 0}</strong>
              </div>

              <div className="admin-status-card admin-status-card--pending">
                <Clock3 size={19} />
                <span>Pending</span>
                <strong>{stats.pending_properties ?? 0}</strong>
              </div>

              <div className="admin-status-card admin-status-card--rejected">
                <XCircle size={19} />
                <span>Rejected</span>
                <strong>{stats.rejected_properties ?? 0}</strong>
              </div>
            </div>
          </section>
        </>
      ) : (
        !error && (
          <div className="admin-empty-state">
            <AlertCircle size={22} />
            <h3>No dashboard information available</h3>
            <p>Refresh the page to try loading the platform statistics again.</p>
          </div>
        )
      )}
    </div>
  );
}

export default AdminDashboard;
