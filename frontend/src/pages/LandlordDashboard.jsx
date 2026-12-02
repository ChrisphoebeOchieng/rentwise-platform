import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  House,
  Building2,
  ClipboardList,
  Users,
  ArrowUpRight,
  LogOut,
  RefreshCw,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { apiRequest } from "../services/api";
import "../styles/landlord-dashboard.css";

function LandlordDashboard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadDashboard() {
    setLoading(true);
    setError("");

    try {
      const response = await apiRequest("/landlord/dashboard");
      setDashboard(response.dashboard);
    } catch (err) {
      setError(err.message || "Unable to load your dashboard.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDashboard();
  }, []);

  function handleLogout() {
    logout();
    navigate("/login", { replace: true });
  }

  const summary = dashboard?.summary || {};
  const metrics = [
    {
      label: "Total properties",
      value: summary.total_properties ?? 0,
      icon: Building2,
      note: "Your listed properties",
    },
    {
      label: "Available properties",
      value: summary.available_properties ?? 0,
      icon: House,
      note: "Ready for tenants",
    },
    {
      label: "Pending applications",
      value: summary.pending_applications ?? 0,
      icon: ClipboardList,
      note: "Awaiting your review",
    },
    {
      label: "Active tenancies",
      value: summary.active_tenancies ?? 0,
      icon: Users,
      note: "Currently occupied",
    },
  ];

  return (
    <main className="landlord-dashboard">
      <header className="landlord-header">
        <a href="/" className="landlord-brand">
          <span className="landlord-brand__mark"><House size={18} /></span>
          <span>rentwise<span className="landlord-brand__dot">.</span></span>
        </a>

        <div className="landlord-header__right">
          <span className="landlord-user">
            <span className="landlord-user__avatar">
              {user?.full_name?.charAt(0)?.toUpperCase() || "L"}
            </span>
            <span>{user?.full_name || "Landlord"}</span>
          </span>
          <button className="landlord-signout" onClick={handleLogout}>
            <LogOut size={15} /> Sign out
          </button>
        </div>
      </header>

      <section className="landlord-main">
        <div className="landlord-heading">
          <div>
            <span className="landlord-eyebrow">LANDLORD PORTAL</span>
            <h1>Your properties,<br /><em>beautifully managed.</em></h1>
            <p>Here’s what’s happening with your rental properties.</p>
          </div>
          <div className="landlord-heading__accent">RW</div>
        </div>

        {error && (
          <div className="landlord-error">
            <span>{error}</span>
            <button onClick={loadDashboard}>Try again</button>
          </div>
        )}

        <div className="landlord-metrics">
          {metrics.map(({ label, value, icon: Icon, note }) => (
            <article className="landlord-metric" key={label}>
              <div className="landlord-metric__top">
                <span>{label}</span>
                <span className="landlord-metric__icon"><Icon size={18} /></span>
              </div>
              <strong>{loading ? "—" : value}</strong>
              <p>{note}</p>
            </article>
          ))}
        </div>

        <section className="landlord-applications">
          <div className="landlord-section-heading">
            <div>
              <span className="landlord-eyebrow">YOUR RENTALS</span>
              <h2>Recent applications</h2>
            </div>
            <button className="landlord-refresh" onClick={() => navigate("/portal/landlord/properties")}>
              <Building2 size={15} /> Manage properties
            </button>
            <button className="landlord-refresh" onClick={loadDashboard} disabled={loading}>
              <RefreshCw size={15} /> Refresh
            </button>
          </div>

          {loading ? (
            <div className="landlord-empty">Loading your applications…</div>
          ) : (dashboard?.recent_applications || []).length === 0 ? (
            <div className="landlord-empty">
              <span className="landlord-empty__icon"><ClipboardList size={22} /></span>
              <h3>No applications yet</h3>
              <p>When someone applies for one of your properties, their application will appear here.</p>
            </div>
          ) : (
            <div className="landlord-table-wrap">
              <table className="landlord-table">
                <thead>
                  <tr>
                    <th>Applicant</th>
                    <th>Property</th>
                    <th>Monthly rent</th>
                    <th>Status</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {dashboard.recent_applications.map((application) => (
                    <tr key={application.application_id}>
                      <td>
                        <strong>{application.applicant?.full_name || "Applicant"}</strong>
                        <span>{application.applicant?.email || ""}</span>
                      </td>
                      <td>
                        <strong>{application.property?.property_name || "Property"}</strong>
                        <span>{application.property?.location || ""}</span>
                      </td>
                      <td>
                        KSh {Number(application.property?.monthly_rent || 0).toLocaleString("en-KE")}
                      </td>
                      <td>
                        <span className={`landlord-status landlord-status--${(application.application_status || "pending").toLowerCase()}`}>
                          {application.application_status || "Pending"}
                        </span>
                      </td>
                      <td><ArrowUpRight size={16} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <footer className="landlord-footer">
          <span>RentWise</span>
          <span>Property management, made simpler.</span>
        </footer>
      </section>
    </main>
  );
}

export default LandlordDashboard;
