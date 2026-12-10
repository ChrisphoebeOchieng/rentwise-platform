import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  House, FileText, Wallet, CreditCard, Bell,
  ArrowRight, RefreshCw, MapPin
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { apiRequest } from "../services/api";

const money = (value) => new Intl.NumberFormat("en-KE", {
  style: "currency", currency: "KES", maximumFractionDigits: 0,
}).format(Number(value || 0));

const date = (value) => {
  if (!value) return "Not available";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? "Not available" :
    parsed.toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" });
};

export default function TenantDashboard() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadDashboard() {
    try {
      setLoading(true);
      setError("");
      setData(await apiRequest("/tenant/dashboard"));
    } catch (err) {
      setError(err.message || "Unable to load your dashboard.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadDashboard(); }, []);

  if (loading) return <div className="tenant-page-state"><RefreshCw className="tenant-spin" /> Loading your dashboard...</div>;
  if (error) return <div className="tenant-page-state"><p>{error}</p><button onClick={loadDashboard}>Try again</button></div>;

  const summary = data?.summary || {};
  const applications = data?.applications || [];
  const notifications = data?.notifications || [];
  const tenancy = data?.tenancy;
  const property = tenancy?.property;

  return (
    <div className="tenant-page">
      <section className="tenant-page-welcome">
        <div>
          <span className="tenant-page-eyebrow">YOUR RENTWISE ACCOUNT</span>
          <h2>Welcome back, <em>{(user?.full_name || "Tenant").split(" ")[0]}.</em></h2>
          <p>Here's what's happening with your rental account.</p>
        </div>
        <span className="tenant-page-date">{date(new Date().toISOString())}</span>
      </section>

      <section className="tenant-overview-stats">
        <article><span><House size={18} /></span><small>Active tenancy</small><strong>{summary.has_active_tenancy ? "Active" : "None"}</strong></article>
        <article><span><FileText size={18} /></span><small>Applications</small><strong>{summary.total_applications ?? applications.length}</strong></article>
        <article><span><Wallet size={18} /></span><small>Total paid</small><strong>{money(summary.total_paid)}</strong></article>
        <article><span><CreditCard size={18} /></span><small>Outstanding balance</small><strong>{money(summary.outstanding_balance)}</strong></article>
      </section>

      <div className="tenant-overview-grid">
        <section className="tenant-overview-card">
          <div className="tenant-card-heading">
            <div><span className="tenant-page-eyebrow">RENTAL INFORMATION</span><h3>Current tenancy</h3></div>
            <Link to="/portal/tenant/tenancy">View details <ArrowRight size={15} /></Link>
          </div>
          {tenancy && property ? (
            <div className="tenant-overview-property">
              {property.image_url ? <img src={property.image_url} alt={property.property_name} /> : <span className="tenant-property-placeholder"><House size={28} /></span>}
              <div>
                <h4>{property.property_name}</h4>
                <p><MapPin size={14} /> {property.location}</p>
                <strong>{money(property.monthly_rent)} <small>/ month</small></strong>
                <span>Agreement: {date(tenancy.start_date)} – {date(tenancy.end_date)}</span>
              </div>
            </div>
          ) : (
            <div className="tenant-overview-empty"><House size={24} /><strong>No active tenancy</strong><p>Your rental details will appear here when a tenancy is created.</p><Link to="/properties">Browse properties <ArrowRight size={14} /></Link></div>
          )}
        </section>

        <section className="tenant-overview-card">
          <div className="tenant-card-heading">
            <div><span className="tenant-page-eyebrow">LATEST UPDATES</span><h3>Notifications</h3></div>
            <Link to="/portal/tenant/notifications">View all <ArrowRight size={15} /></Link>
          </div>
          {notifications.length ? (
            <div className="tenant-recent-list">
              {notifications.slice(0, 4).map((item) => (
                <div className="tenant-recent-item" key={item.notification_id}>
                  <span><Bell size={16} /></span>
                  <div><p>{item.message}</p><small>{date(item.created_at)}</small></div>
                  {!item.read_status && <i />}
                </div>
              ))}
            </div>
          ) : <div className="tenant-overview-empty"><Bell size={23} /><strong>You're all caught up</strong><p>New account updates will appear here.</p></div>}
        </section>
      </div>

      <section className="tenant-overview-card tenant-recent-applications">
        <div className="tenant-card-heading">
          <div><span className="tenant-page-eyebrow">RENTAL ACTIVITY</span><h3>Recent applications</h3></div>
          <Link to="/portal/tenant/applications">All applications <ArrowRight size={15} /></Link>
        </div>
        {applications.length ? applications.slice(0, 5).map((item) => (
          <div className="tenant-application-row" key={item.application_id}>
            <div><strong>{item.property?.property_name || "Property application"}</strong><small>{item.property?.location || "Location unavailable"} · {date(item.application_date)}</small></div>
            <span className={`tenant-app-status tenant-app-status--${String(item.application_status || "pending").toLowerCase().replaceAll("_", "-")}`}>{String(item.application_status || "pending").replaceAll("_", " ")}</span>
          </div>
        )) : <div className="tenant-overview-empty"><FileText size={23} /><strong>No applications yet</strong><p>Your submitted applications will appear here.</p><Link to="/properties">Explore properties <ArrowRight size={14} /></Link></div>}
      </section>
    </div>
  );
}
